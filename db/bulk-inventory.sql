-- Staff only. Use normal products RLS, no elevated write path.
begin;
create function public.save_inventory(changes jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare
  entry jsonb;
  count_saved integer:=0;
  changed_id integer;
begin
  if auth.uid() is null or not exists
    (select 1 from public.admin_members where user_id=auth.uid()) then
    raise exception 'Admin access required.';
  end if;
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) not between 1 and 1000 then
    raise exception 'Select 1 to 1,000 products.';
  end if;
  if (select count(distinct (value->>'id')::integer) from jsonb_array_elements(changes)) <> jsonb_array_length(changes) then
    raise exception 'Each product must appear exactly once.';
  end if;
  -- Same lock order as checkout and cancellation. Any mismatch aborts the batch.
  for entry in select value from jsonb_array_elements(changes) order by (value->>'id')::integer loop
    if jsonb_typeof(entry->'stock') is distinct from 'number' or
       (entry->>'stock') !~ '^[0-9]+$' or not (entry ? 'variant_stock') then
      raise exception 'Provide a stock count for each changed product.';
    end if;
    update public.products
       set stock=(entry->>'stock')::integer,
           variant_stock=nullif(entry->'variant_stock','null'::jsonb)
     where id=(entry->>'id')::integer and stock_revision=(entry->>'revision')::bigint
     returning id into changed_id;
    if not found then
      raise exception 'Stock changed for product #%. No changes saved. Refresh before editing again.',entry->>'id';
    end if;
    count_saved:=count_saved+1;
  end loop;
  return count_saved;
end $$;
revoke all on function public.save_inventory(jsonb) from public, anon;
grant execute on function public.save_inventory(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
