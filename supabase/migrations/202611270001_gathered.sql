create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.denominations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists denominations_name_unique
  on public.denominations (lower(name));
create unique index if not exists denominations_slug_unique
  on public.denominations (lower(slug));

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  status text not null default 'active'
    check (status in ('pending-verification', 'active', 'suspended', 'deleted')),
  account_tier text not null default 'free'
    check (account_tier in ('free', 'premium', 'church-premium')),
  interests text[] not null default '{}',
  preferred_locale text not null default 'en',
  saved_area_label text,
  saved_area_longitude double precision,
  saved_area_latitude double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.churches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  denomination_id uuid references public.denominations(id) on delete set null,
  name text not null,
  slug text not null,
  status text not null default 'pending'
    check (status in ('pending', 'needs-information', 'approved', 'rejected', 'suspended')),
  public_page_enabled boolean not null default false,
  description text,
  website text,
  longitude double precision not null check (longitude between -180 and 180),
  latitude double precision not null check (latitude between -90 and 90),
  address_line1 text not null,
  address_line2 text,
  locality text not null,
  region text,
  postal_code text,
  country text not null,
  country_code text not null check (char_length(country_code) = 2),
  timezone text not null,
  primary_language text not null default 'en',
  member_count integer not null default 0 check (member_count >= 0),
  member_limit integer check (member_limit > 0),
  storage_add_on_gb integer not null default 0 check (storage_add_on_gb >= 0),
  default_post_visibility text not null default 'members'
    check (default_post_visibility in ('members', 'public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists churches_slug_unique on public.churches (lower(slug));
create index if not exists churches_directory_idx
  on public.churches (status, public_page_enabled desc, name);
create index if not exists churches_country_idx on public.churches (country_code);
create index if not exists churches_locality_idx on public.churches (lower(locality));
create index if not exists churches_coordinates_idx on public.churches (latitude, longitude);

alter table public.profiles
  add column if not exists active_church_id uuid references public.churches(id) on delete set null;

create table if not exists public.church_services (
  id text primary key,
  church_id uuid not null references public.churches(id) on delete cascade,
  label text not null,
  day_of_week text not null
    check (day_of_week in ('sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday')),
  time text not null,
  created_at timestamptz not null default now()
);

create index if not exists church_services_church_idx
  on public.church_services (church_id);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  status text not null default 'requested'
    check (status in ('invited', 'requested', 'joined', 'declined', 'left', 'removed')),
  permission_role text not null default 'member'
    check (permission_role in ('admin', 'moderator', 'member')),
  joined_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists memberships_user_idx on public.memberships (user_id);
create index if not exists memberships_church_idx on public.memberships (church_id);
create unique index if not exists memberships_one_joined_church_per_user
  on public.memberships (user_id)
  where status = 'joined';

create table if not exists public.membership_titles (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships(id) on delete cascade,
  label text not null,
  is_primary boolean not null default false,
  verified boolean not null default false
);

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  type text not null
    check (type in ('testimony', 'forum', 'prayer', 'sermon', 'announcement', 'video', 'link')),
  title text not null,
  body text not null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  church_id uuid references public.churches(id) on delete cascade,
  visibility text not null default 'public'
    check (visibility in ('public', 'members', 'private')),
  status text not null default 'published'
    check (status in ('draft', 'scheduled', 'published', 'hidden', 'removed')),
  verse_reference text,
  attachment_bucket text,
  attachment_path text,
  external_url text,
  comments_enabled boolean not null default true,
  scheduled_for timestamptz,
  language text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_posts_public_idx
  on public.community_posts (status, visibility, created_at desc);
create index if not exists community_posts_church_idx
  on public.community_posts (church_id, created_at desc);
create index if not exists community_posts_author_idx
  on public.community_posts (author_id, created_at desc);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('individual', 'church')),
  user_id uuid references public.profiles(id) on delete cascade,
  church_id uuid references public.churches(id) on delete cascade,
  status text not null
    check (status in ('trialing', 'active', 'paused', 'past-due', 'cancel-at-period-end', 'cancelled')),
  interval text not null check (interval in ('monthly', 'annual')),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'USD',
  renews_at timestamptz,
  access_ends_at timestamptz,
  pause_ends_at timestamptz,
  grace_period_ends_at timestamptz,
  provider_customer_id text unique,
  provider_subscription_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'individual' and user_id is not null and church_id is null)
    or (kind = 'church' and church_id is not null)
  )
);

create index if not exists subscriptions_user_idx on public.subscriptions (user_id);
create index if not exists subscriptions_church_idx on public.subscriptions (church_id);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  church_id uuid references public.churches(id) on delete cascade,
  bucket text not null,
  object_path text not null,
  alt_text text,
  mime_type text,
  byte_size bigint check (byte_size >= 0),
  visibility text not null default 'private'
    check (visibility in ('public', 'members', 'private')),
  created_at timestamptz not null default now(),
  unique (bucket, object_path)
);

create or replace function public.is_church_admin(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.churches c
    where c.id = target_church_id
      and c.owner_id = auth.uid()
  ) or exists (
    select 1
    from public.memberships m
    where m.church_id = target_church_id
      and m.user_id = auth.uid()
      and m.status = 'joined'
      and m.permission_role = 'admin'
  );
$$;

create or replace function public.is_church_member(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.church_id = target_church_id
      and m.user_id = auth.uid()
      and m.status = 'joined'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists denominations_set_updated_at on public.denominations;
create trigger denominations_set_updated_at
  before update on public.denominations
  for each row execute function public.set_updated_at();
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists churches_set_updated_at on public.churches;
create trigger churches_set_updated_at
  before update on public.churches
  for each row execute function public.set_updated_at();
drop trigger if exists memberships_set_updated_at on public.memberships;
create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();
drop trigger if exists community_posts_set_updated_at on public.community_posts;
create trigger community_posts_set_updated_at
  before update on public.community_posts
  for each row execute function public.set_updated_at();
drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

alter table public.denominations enable row level security;
alter table public.profiles enable row level security;
alter table public.churches enable row level security;
alter table public.church_services enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_titles enable row level security;
alter table public.community_posts enable row level security;
alter table public.subscriptions enable row level security;
alter table public.media_assets enable row level security;

drop policy if exists denominations_public_read on public.denominations;
create policy denominations_public_read on public.denominations
  for select using (true);

drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles
  for select using (id = auth.uid());
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists churches_public_read on public.churches;
create policy churches_public_read on public.churches
  for select using (status = 'approved');
drop policy if exists churches_authenticated_create on public.churches;
create policy churches_authenticated_create on public.churches
  for insert to authenticated with check (owner_id = auth.uid() and status = 'pending');
drop policy if exists churches_admin_update on public.churches;
create policy churches_admin_update on public.churches
  for update to authenticated
  using (public.is_church_admin(id))
  with check (public.is_church_admin(id));

drop policy if exists church_services_public_read on public.church_services;
create policy church_services_public_read on public.church_services
  for select using (
    exists (
      select 1 from public.churches c
      where c.id = church_id and c.status = 'approved'
    )
  );
drop policy if exists church_services_admin_manage on public.church_services;
create policy church_services_admin_manage on public.church_services
  for all to authenticated
  using (public.is_church_admin(church_id))
  with check (public.is_church_admin(church_id));

drop policy if exists memberships_participant_read on public.memberships;
create policy memberships_participant_read on public.memberships
  for select to authenticated
  using (user_id = auth.uid() or public.is_church_admin(church_id));
drop policy if exists memberships_self_request on public.memberships;
create policy memberships_self_request on public.memberships
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'requested'
    and permission_role = 'member'
  );
drop policy if exists memberships_admin_update on public.memberships;
create policy memberships_admin_update on public.memberships
  for update to authenticated
  using (public.is_church_admin(church_id))
  with check (public.is_church_admin(church_id));

drop policy if exists membership_titles_participant_read on public.membership_titles;
create policy membership_titles_participant_read on public.membership_titles
  for select to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.id = membership_id
        and (m.user_id = auth.uid() or public.is_church_admin(m.church_id))
    )
  );
drop policy if exists membership_titles_admin_manage on public.membership_titles;
create policy membership_titles_admin_manage on public.membership_titles
  for all to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.id = membership_id and public.is_church_admin(m.church_id)
    )
  )
  with check (
    exists (
      select 1 from public.memberships m
      where m.id = membership_id and public.is_church_admin(m.church_id)
    )
  );

drop policy if exists community_posts_visibility_read on public.community_posts;
create policy community_posts_visibility_read on public.community_posts
  for select using (
    status = 'published'
    and (
      visibility = 'public'
      or author_id = auth.uid()
      or (visibility = 'members' and church_id is not null and public.is_church_member(church_id))
    )
  );
drop policy if exists community_posts_author_create on public.community_posts;
create policy community_posts_author_create on public.community_posts
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and (visibility <> 'members' or public.is_church_member(church_id))
  );
drop policy if exists community_posts_author_update on public.community_posts;
create policy community_posts_author_update on public.community_posts
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());
drop policy if exists community_posts_author_delete on public.community_posts;
create policy community_posts_author_delete on public.community_posts
  for delete to authenticated
  using (author_id = auth.uid());

drop policy if exists subscriptions_owner_read on public.subscriptions;
create policy subscriptions_owner_read on public.subscriptions
  for select to authenticated
  using (
    user_id = auth.uid()
    or (church_id is not null and public.is_church_admin(church_id))
  );

drop policy if exists media_assets_visibility_read on public.media_assets;
create policy media_assets_visibility_read on public.media_assets
  for select using (
    visibility = 'public'
    or owner_id = auth.uid()
    or (visibility = 'members' and church_id is not null and public.is_church_member(church_id))
  );
drop policy if exists media_assets_owner_create on public.media_assets;
create policy media_assets_owner_create on public.media_assets
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and (church_id is null or public.is_church_member(church_id))
  );
drop policy if exists media_assets_owner_delete on public.media_assets;
create policy media_assets_owner_delete on public.media_assets
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_church_admin(church_id));

insert into public.denominations (id, name, slug, description, created_at, updated_at)
values
  ('d768dcce-284b-45da-ba11-b99889fadb2a', 'Anglican', 'anglican', 'Churches in the worldwide Anglican tradition.', '2026-11-27T13:20:16.664Z', '2026-11-27T13:20:16.664Z'),
  ('53b510ec-da86-4af2-bbc8-20b4032ad3a4', 'Baptist', 'baptist', 'Baptist churches and fellowships.', '2026-11-27T13:20:17.325Z', '2026-11-27T13:20:17.325Z'),
  ('8cc44637-7f83-436b-9423-09cf15ad877b', 'Catholic', 'catholic', 'Churches in the Roman Catholic tradition.', '2026-11-27T13:20:17.924Z', '2026-11-27T13:20:17.924Z'),
  ('22f2f2c7-d058-4975-9fad-5a4f79efba82', 'Methodist', 'methodist', 'Churches in the Methodist and Wesleyan traditions.', '2026-11-27T13:20:18.528Z', '2026-11-27T13:20:18.528Z'),
  ('df774453-8b1c-46b8-90fe-e84ff2923c96', 'Non-denominational', 'non-denominational', 'Independent Christian churches and fellowships.', '2026-11-27T13:20:19.133Z', '2026-11-27T13:20:19.133Z'),
  ('b8e3c67c-1d32-4270-9e88-d22a489e543e', 'Evangelical', 'evangelical', 'Evangelical churches and ministries.', '2026-11-27T13:20:19.749Z', '2026-11-27T13:20:19.749Z')
on conflict (id) do nothing;

insert into public.churches (
  id, denomination_id, name, slug, status, public_page_enabled, description, website,
  longitude, latitude, address_line1, address_line2, locality, region, postal_code,
  country, country_code, timezone, primary_language, member_count, member_limit,
  storage_add_on_gb, default_post_visibility, created_at, updated_at
)
values
  (
    '00613ae0-5a8a-418e-a7eb-ffb66c3e842a', 'd768dcce-284b-45da-ba11-b99889fadb2a',
    'Holy Trinity Brompton', 'holy-trinity-brompton', 'approved', true,
    'An Anglican church serving communities across central London.', 'https://htb.org',
    -0.1715, 51.4994, 'Brompton Road', null, 'London', null, 'SW7 1JA',
    'United Kingdom', 'GB', 'Europe/London', 'en', 0, null, 0, 'public',
    '2026-11-27T13:21:02.922Z', '2026-11-27T13:21:02.922Z'
  ),
  (
    '9c7abc98-0b90-4c4a-9da0-9e33b5670757', 'd768dcce-284b-45da-ba11-b99889fadb2a',
    'St Andrew''s Cathedral', 'st-andrews-cathedral-sydney', 'approved', true,
    'A historic cathedral congregation in the heart of Sydney.', 'https://sydneycathedral.com',
    151.2062, -33.8732, 'George Street', null, 'Sydney', 'New South Wales', '2000',
    'Australia', 'AU', 'Australia/Sydney', 'en', 0, null, 0, 'public',
    '2026-11-27T13:21:03.685Z', '2026-11-27T13:21:03.685Z'
  ),
  (
    'eb9851d3-9b66-4703-a178-6900bd0e5b0c', 'd768dcce-284b-45da-ba11-b99889fadb2a',
    'St. Luke Community Church', 'st-luke-community-church', 'approved', true,
    'A multi-generational church seeking to love God and neighbor with our whole lives.', 'https://stlukerichmond.org',
    -77.434, 37.572, '1481 North Avenue', null, 'Richmond', 'Virginia', '23222',
    'United States', 'US', 'America/New_York', 'en', 50, null, 0, 'members',
    '2026-11-27T13:21:02.125Z', '2026-11-27T13:21:02.125Z'
  ),
  (
    '075e767f-8533-4cf0-8f41-f31b976593cc', 'd768dcce-284b-45da-ba11-b99889fadb2a',
    'St. Paul''s Bloor Street', 'st-pauls-bloor-street', 'approved', true,
    'An Anglican community in central Toronto welcoming neighbors from across the city.', 'https://stpaulsbloor.org',
    -79.3818, 43.6716, '227 Bloor Street East', null, 'Toronto', 'Ontario', 'M4W 1C8',
    'Canada', 'CA', 'America/Toronto', 'en', 0, null, 0, 'public',
    '2026-11-27T13:21:04.305Z', '2026-11-27T13:21:04.305Z'
  ),
  (
    '43275524-a4c8-410a-8fa1-4eda22d45013', 'df774453-8b1c-46b8-90fe-e84ff2923c96',
    'The House On The Rock', 'house-on-the-rock-lagos', 'approved', false,
    'A Christian ministry serving Lagos through worship, teaching and community care.', 'https://houseontherock.org.ng',
    3.455, 6.4281, 'Rock Cathedral Drive', null, 'Lekki', 'Lagos', null,
    'Nigeria', 'NG', 'Africa/Lagos', 'en', 0, null, 0, 'members',
    '2026-11-27T13:21:04.931Z', '2026-11-27T13:21:04.931Z'
  ),
  (
    '4094e325-f397-4f3e-8f78-2bdcf1f96f32', 'b8e3c67c-1d32-4270-9e88-d22a489e543e',
    'Victory Fort Bonifacio', 'victory-fort-bonifacio', 'approved', true,
    'A church community gathering in Bonifacio Global City.', 'https://victory.org.ph',
    121.047, 14.552, '32nd Street', null, 'Taguig', 'Metro Manila', null,
    'Philippines', 'PH', 'Asia/Manila', 'en', 0, null, 0, 'public',
    '2026-11-27T13:21:05.551Z', '2026-11-27T13:21:05.551Z'
  )
on conflict (id) do nothing;

insert into public.church_services (id, church_id, label, day_of_week, time)
values
  ('6b0983bed67666131426f73c', '00613ae0-5a8a-418e-a7eb-ffb66c3e842a', 'Morning service', 'sunday', '9:30 AM'),
  ('6b0983bed67666131426f73d', '00613ae0-5a8a-418e-a7eb-ffb66c3e842a', 'Evening service', 'sunday', '5:00 PM'),
  ('6b0983bfd67666131426f73e', '9c7abc98-0b90-4c4a-9da0-9e33b5670757', 'Morning church', 'sunday', '10:30 AM'),
  ('6b0983bdd67666131426f73a', 'eb9851d3-9b66-4703-a178-6900bd0e5b0c', 'Traditional worship', 'sunday', '9:00 AM'),
  ('6b0983bdd67666131426f73b', 'eb9851d3-9b66-4703-a178-6900bd0e5b0c', 'Contemporary worship', 'sunday', '11:00 AM'),
  ('6b0983c0d67666131426f73f', '075e767f-8533-4cf0-8f41-f31b976593cc', 'Sunday gathering', 'sunday', '11:00 AM'),
  ('6b0983c0d67666131426f740', '43275524-a4c8-410a-8fa1-4eda22d45013', 'Sunday service', 'sunday', '9:00 AM'),
  ('6b0983c1d67666131426f741', '4094e325-f397-4f3e-8f78-2bdcf1f96f32', 'Sunday service', 'sunday', '10:00 AM')
on conflict (id) do nothing;

grant usage on schema public to anon, authenticated;
grant select on public.denominations, public.churches, public.church_services to anon, authenticated;
grant select, insert, update on public.profiles, public.memberships, public.membership_titles,
  public.community_posts, public.media_assets to authenticated;
grant select on public.subscriptions to authenticated;
grant insert, update on public.churches, public.church_services to authenticated;
