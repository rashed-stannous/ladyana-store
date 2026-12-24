-- Apply once after the commerce upgrade. No catalogue or order backfill.
-- NULL preserves shared stock. Otherwise the only valid shape is colour -> size -> quantity.
begin;
set local lock_timeout='5s';
alter table public.products add column variant_stock jsonb,
  add column stock_revision bigint not null default 0;

create function private.validate_variant_stock() returns trigger
language plpgsql set search_path='' as $$
declare
  c text; s text; n jsonb; units bigint := 0;
begin
  if tg_op='UPDATE' then
    new.stock_revision := old.stock_revision;
    if (old.stock,old.variant_stock,old.sizes,old.colours) is distinct from
       (new.stock,new.variant_stock,new.sizes,new.colours) then
      new.stock_revision := old.stock_revision+1;
    end if;
    if old.variant_stock is not null and new.variant_stock is null then
      raise exception 'Tracked stock cannot be cleared. Update the size counts instead.';
    end if;
  else
    new.stock_revision := 0;
  end if;
  if new.variant_stock is null then return new; end if;

  if jsonb_typeof(new.variant_stock)<>'object' or
     coalesce(cardinality(new.sizes),0)=0 or coalesce(cardinality(new.colours),0)=0 or
     cardinality(new.sizes)<>(select count(distinct x) from unnest(new.sizes) x) or
     cardinality(new.colours)<>(select count(distinct x) from unnest(new.colours) x) then
    raise exception 'Provide unique sizes and colours for stock tracking.';
  end if;
  if (select count(*) from jsonb_object_keys(new.variant_stock))<>cardinality(new.colours) then
    raise exception 'Stock colours do not match the product.';
  end if;
  foreach c in array new.colours loop
    if btrim(c)='' or jsonb_typeof(new.variant_stock->c) is distinct from 'object' then
      raise exception 'Provide stock for colour %.',c;
    end if;
    if (select count(*) from jsonb_object_keys(new.variant_stock->c))<>cardinality(new.sizes) then
      raise exception 'Stock sizes do not match the product.';
    end if;
    foreach s in array new.sizes loop
      n := new.variant_stock->c->s;
      if btrim(s)='' or jsonb_typeof(n) is distinct from 'number' or n::text !~ '^[0-9]+$' then
        raise exception 'Supply a non-negative whole count for % / %.',c,s;
      end if;
      units := units+n::integer;
    end loop;
  end loop;
  if units is distinct from new.stock::bigint then
    raise exception 'The size counts must match available stock. Reload the product.';
  end if;
  if tg_op='UPDATE' then
    if old.variant_stock is null and new.stock is distinct from old.stock then
      raise exception 'Allocate exactly the existing stock before making adjustments.';
    end if;
    if old.variant_stock is not null and
       (not old.sizes <@ new.sizes or not old.colours <@ new.colours) then
      -- The editor protects existing order lines that may still be cancelled.
      raise exception 'Keep tracked options for returns. Set unavailable combinations to zero.';
    end if;
    if old.variant_stock is null and exists (
      select 1 from public.orders o cross join lateral jsonb_array_elements(o.items) item
      where o.status <> 'cancelled' and item->>'id'=new.id::text
        and (new.variant_stock->(item->>'colour')->(item->>'size')) is null
    ) then
      raise exception 'Include all sizes and colours used in prior orders before enabling tracking.';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.validate_variant_stock() from public,anon,authenticated;
create trigger validate_variant_stock before insert or update on public.products
  for each row execute function private.validate_variant_stock();

-- Preserve the existing order API, request replay, price checks and product lock order.
CREATE OR REPLACE FUNCTION private.place_order(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); rid uuid; existing public.orders; product public.products; line jsonb; lines jsonb:='[]'; subtotal integer:=0; fee integer; quantity integer; zone text; method text; fullname text; phone text; addr text; ref text; oid uuid; total integer;
begin
 if uid is null then raise exception 'Please sign in before placing your order.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 rid:=(payload->>'request_id')::uuid;
 if rid is null then raise exception 'Missing order reference.'; end if;
 select * into existing from public.orders where request_id=rid;
 if found then
  if existing.user_id<>uid then raise exception 'Invalid order reference.'; end if;
  return jsonb_build_object('id',existing.id,'total',existing.total,'delivery_fee',existing.delivery_fee,'status',existing.status);
 end if;
 if (select count(*) from public.orders where user_id=uid and created_at>now()-interval '1 hour')>=5 then raise exception 'Too many orders. Please contact Ladyana on WhatsApp.'; end if;
 fullname:=btrim(payload->>'customer_name');phone:=regexp_replace(payload->>'phone','[ +()-]','','g');addr:=btrim(payload->>'address');zone:=payload->>'delivery_zone';method:=payload->>'payment_method';ref:=btrim(coalesce(payload->>'payment_reference',''));
 if fullname is null or length(fullname)<2 or length(fullname)>120 or phone is null or phone !~ '^(8801|01)[3-9][0-9]{8}$' or addr is null or length(addr)<10 or length(addr)>1000 then raise exception 'Enter a valid name, Bangladesh phone number and complete address.'; end if;
 if zone is null or zone not in ('dhaka','outside') or method is null or method not in ('cod','bkash') then raise exception 'Choose a valid delivery area and payment method.'; end if;
 if length(ref)>80 then raise exception 'Payment reference is too long.'; end if;
 if (zone='outside' or method='bkash') and length(ref)<5 then raise exception 'Enter your bKash transaction ID.'; end if;
 if jsonb_typeof(payload->'items') is distinct from 'array' or jsonb_array_length(payload->'items') not between 1 and 30 then raise exception 'Your bag must contain 1 to 30 items.'; end if;
 select case when zone='dhaka' then s.delivery_fee else s.outside_delivery_fee end into fee from public.store_settings s where s.id=1;
 if fee is null then raise exception 'Delivery settings are unavailable.'; end if;
 for line in select value from jsonb_array_elements(payload->'items') order by (value->>'id')::integer loop
  quantity:=(line->>'qty')::integer;
  if quantity is null or quantity not between 1 and 20 then raise exception 'Choose a quantity between 1 and 20.'; end if;
  select * into product from public.products where id=(line->>'id')::integer for update;
  if not found or not product.active or product.price<=0 then raise exception 'An item is no longer available. Please refresh your bag.'; end if;
  if product.stock<quantity then raise exception 'Not enough stock for %. Please update your bag.',product.name; end if;
  if (line->>'size') is null or not ((line->>'size')=any(product.sizes)) or (line->>'colour') is null or not ((line->>'colour')=any(product.colours)) then raise exception 'Please reselect the size and colour for %.',product.name; end if;
  if (line->>'price')::integer is distinct from product.price then raise exception 'The price of % has changed. Refresh your bag before ordering.',product.name; end if;
  if product.variant_stock is null then
    update public.products set stock=stock-quantity where id=product.id;
  else
    if coalesce((product.variant_stock->(line->>'colour')->>(line->>'size'))::integer,0)<quantity then
      raise exception 'Not enough stock for % (% / %). Please refresh your bag.', product.name,line->>'colour',line->>'size';
    end if;
    update public.products set
      variant_stock=jsonb_set(variant_stock,array[line->>'colour',line->>'size'],
        to_jsonb((variant_stock->(line->>'colour')->>(line->>'size'))::integer-quantity),false),
      stock=stock-quantity where id=product.id;
  end if;
  subtotal:=subtotal+product.price*quantity;
  lines:=lines||jsonb_build_array(jsonb_build_object('id',product.id,'name',product.name,'sku',product.sku,'price',product.price,'qty',quantity,'size',line->>'size','colour',line->>'colour'));
 end loop;
 total:=subtotal+fee;
 insert into public.orders(user_id,request_id,customer_name,phone,address,items_note,total,items,delivery_fee,delivery_zone,payment_method,payment_reference)
 values(uid,rid,fullname,phone,addr,lines::text,total,lines,fee,zone,method,ref) returning id into oid;
 return jsonb_build_object('id',oid,'total',total,'delivery_fee',fee,'status','pending');
end $function$;

CREATE OR REPLACE FUNCTION private.restore_cancelled_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare line jsonb;
begin
 if old.status='cancelled' and new.status<>'cancelled' then raise exception 'A cancelled order cannot be reopened. Create a new order.'; end if;
 if new.status='cancelled' and old.status<>'cancelled' then
  for line in select value from jsonb_array_elements(old.items) order by (value->>'id')::integer loop
   update public.products set
     variant_stock=case when variant_stock is null then null else
       jsonb_set(variant_stock,array[line->>'colour',line->>'size'],
         to_jsonb((variant_stock->(line->>'colour')->>(line->>'size'))::integer+(line->>'qty')::integer),false) end,
     stock=stock+(line->>'qty')::integer where id=(line->>'id')::integer;
  end loop;
 end if;
 return new;
end $function$;
commit;
