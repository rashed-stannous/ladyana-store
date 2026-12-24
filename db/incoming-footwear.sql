-- Receiving records are independent of the storefront and checkout.
begin;
set local lock_timeout='5s';
create table public.incoming_styles (
 id bigint generated always as identity primary key,
 batch text not null,
 order_date date not null,
 prefix text not null,
 model text not null,
 colour text not null,
 photo text check (photo like 'data:image/jpeg;base64,%' and length(photo)<100000),
 unique(batch,prefix)
);
create table public.incoming_pairs (
 id bigint generated always as identity primary key,
 style_id bigint not null references public.incoming_styles(id),
 eu smallint not null check(eu>0),
 ordered integer not null check(ordered>0),
 received integer not null default 0 check(received between 0 and ordered),
 unique(style_id,eu)
);
alter table public.incoming_styles enable row level security;
alter table public.incoming_pairs enable row level security;
revoke all on public.incoming_styles,public.incoming_pairs from public,anon,authenticated;
grant select on public.incoming_styles,public.incoming_pairs to authenticated;
grant update(received) on public.incoming_pairs to authenticated;
create policy read_incoming_styles on public.incoming_styles for select to authenticated
 using (exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy read_incoming_pairs on public.incoming_pairs for select to authenticated
 using (exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy receive_pairs on public.incoming_pairs for update to authenticated
 using (exists(select 1 from public.admin_members where user_id=(select auth.uid())))
 with check (exists(select 1 from public.admin_members where user_id=(select auth.uid())));

-- Absolute received totals allow partial deliveries and corrections. Fail the entire
-- batch on a stale count, even if another admin saved while the review was open.
create function public.record_incoming_pairs(changes jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare
 entry jsonb;
 saved integer:=0;
begin
 if not exists(select 1 from public.admin_members where user_id=auth.uid()) then
   raise exception 'Admin access required.';
 end if;
 if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) not between 1 and 1000
   or (select count(distinct (value->>'id')::bigint) from jsonb_array_elements(changes)) <> jsonb_array_length(changes)
 then raise exception 'Supply each changed line exactly once.'; end if;
 for entry in select value from jsonb_array_elements(changes) order by (value->>'id')::bigint loop
   update public.incoming_pairs set received=(entry->>'received')::integer
    where id=(entry->>'id')::bigint and received=(entry->>'previous')::integer
      and (entry->>'received')::integer between 0 and ordered;
   if not found then raise exception 'Count changed or out of range. Nothing saved. Reload the shipment.'; end if;
   saved:=saved+1;
 end loop;
 return saved;
end $$;
revoke all on function public.record_incoming_pairs(jsonb) from public,anon;
grant execute on function public.record_incoming_pairs(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
