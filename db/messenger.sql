begin;
create table public.ladyana_messenger_events (
 event_hash text primary key check(length(event_hash)=64),
 created_at timestamptz not null default now()
);
create table public.ladyana_messenger_context (
 sender_hash text primary key check(length(sender_hash)=64),
 product_id integer,
 size text,
 colour text,
 paused boolean not null default false,
 updated_at timestamptz not null default now()
);
create table public.ladyana_messenger_photos (
 product_id integer not null references public.products(id) on delete cascade,
 source_hash text not null check(length(source_hash)=64),
 content_hash text not null check(length(content_hash)=64),
 pixels jsonb not null check(jsonb_typeof(pixels)='array' and jsonb_array_length(pixels)=768),
 created_at timestamptz not null default now(),
 primary key(product_id,source_hash)
);
alter table public.ladyana_messenger_events enable row level security;
alter table public.ladyana_messenger_context enable row level security;
alter table public.ladyana_messenger_photos enable row level security;
revoke all on public.ladyana_messenger_events,public.ladyana_messenger_context,public.ladyana_messenger_photos from public,anon,authenticated;
grant select,insert,update,delete on public.ladyana_messenger_events,public.ladyana_messenger_context,public.ladyana_messenger_photos to service_role;
create index ladyana_messenger_events_age on public.ladyana_messenger_events(created_at);
create index ladyana_messenger_context_age on public.ladyana_messenger_context(updated_at);
commit;
