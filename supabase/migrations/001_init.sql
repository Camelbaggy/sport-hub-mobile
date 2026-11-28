-- ============================================================================
-- SPORT HUB MOBILE - PHASE 1 SUPABASE MIGRATION
-- Migration: 001_init.sql
-- Description: Core schema, profiles, auth hooks, invite codes, favorites,
--              notification rules, push tokens, deduplication/sent events,
--              triggers, RPC functions, strict RLS policies, and Realtime.
-- ============================================================================

-- 1. EXTENSIONS
create extension if not exists "pgcrypto";

-- 2. TABLES

-- 2.1. Profiles Table
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    display_name text not null default '',
    avatar_color text not null default '#3B82F6',
    spoiler_free boolean not null default false,
    spoiler_free_sports text[] not null default '{}',
    dnd_enabled boolean not null default false,
    dnd_start time not null default '23:00',
    dnd_end time not null default '07:00',
    dnd_allow_live_exceptions boolean not null default true,
    enabled_portals text[] not null default array['football','cycling','chess'],
    invited_by_code text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2.2. Invite Codes Table
create table if not exists public.invite_codes (
    code text primary key, -- uppercase normalized
    label text,
    created_by uuid references public.profiles(id) on delete set null,
    max_uses integer not null default 1,
    uses_count integer not null default 0,
    expires_at timestamptz,
    active boolean not null default true,
    created_at timestamptz not null default now()
);

-- 2.3. Favorites Table
create table if not exists public.favorites (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    sport text not null, -- 'football', 'cycling', 'chess', extensible
    entity_type text not null, -- 'team', 'competition', 'rider', 'race', 'player', 'tournament', etc.
    entity_id text not null,
    entity_name text not null,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    constraint favorites_user_sport_entity_key unique (user_id, sport, entity_type, entity_id)
);

-- 2.4. Notification Rules Table
create table if not exists public.notification_rules (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    name text not null,
    sport text not null,
    enabled boolean not null default true,
    events text[] not null default '{}',
    spoiler_free boolean not null default false,
    match_criteria jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2.5. Push Tokens Table
create table if not exists public.push_tokens (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    token text not null,
    platform text not null check (platform in ('android', 'ios', 'web')),
    device_name text,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint push_tokens_user_token_key unique (user_id, token)
);

-- 2.6. Sent Events Table (Anti-duplicate per user)
create table if not exists public.sent_events (
    id uuid primary key default gen_random_uuid(),
    event_key text not null,
    user_id uuid not null references public.profiles(id) on delete cascade,
    rule_id uuid references public.notification_rules(id) on delete set null,
    sport text not null,
    title text not null,
    body text not null,
    deep_link text,
    payload jsonb not null default '{}'::jsonb,
    sent_at timestamptz not null default now(),
    constraint sent_events_event_user_key unique (event_key, user_id)
);

-- 3. INDEXES
create index if not exists idx_favorites_user_sport on public.favorites(user_id, sport);
create index if not exists idx_notification_rules_user_sport_enabled on public.notification_rules(user_id, sport, enabled);
create index if not exists idx_push_tokens_user_active on public.push_tokens(user_id, active);
create index if not exists idx_sent_events_user_sent_at on public.sent_events(user_id, sent_at desc);
create index if not exists idx_sent_events_event_key on public.sent_events(event_key);

-- 4. TRIGGERS & FUNCTIONS

-- 4.1. Updated At Timestamp Trigger Function
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security definer
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

-- Apply updated_at trigger to tables
create trigger tr_profiles_updated_at
    before update on public.profiles
    for each row
    execute function public.handle_updated_at();

create trigger tr_notification_rules_updated_at
    before update on public.notification_rules
    for each row
    execute function public.handle_updated_at();

create trigger tr_push_tokens_updated_at
    before update on public.push_tokens
    for each row
    execute function public.handle_updated_at();

-- 4.2. New User Trigger Function (auth.users -> public.profiles)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_display_name text;
    v_invited_by text;
begin
    -- Extract optional display_name and invited_by_code from raw_user_meta_data
    v_display_name := coalesce(new.raw_user_meta_data->>'display_name', '');
    v_invited_by := upper(trim(new.raw_user_meta_data->>'invited_by_code'));

    insert into public.profiles (
        id,
        display_name,
        invited_by_code
    )
    values (
        new.id,
        v_display_name,
        nullif(v_invited_by, '')
    );

    return new;
end;
$$;

-- Attach trigger to auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row
    execute function public.handle_new_user();


-- 5. RPC FUNCTIONS (SECURITY DEFINER)

-- 5.1. Validate Invite Code (callable by anon/authenticated)
create or replace function public.validate_invite_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
    v_normalized text;
    v_valid boolean := false;
begin
    if p_code is null or trim(p_code) = '' then
        return false;
    end if;

    v_normalized := upper(trim(p_code));

    select exists (
        select 1
        from public.invite_codes
        where code = v_normalized
          and active = true
          and uses_count < max_uses
          and (expires_at is null or expires_at > now())
    ) into v_valid;

    return v_valid;
end;
$$;

-- 5.2. Redeem Invite Code (callable by authenticated user)
create or replace function public.redeem_invite_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
    v_normalized text;
    v_code_rec record;
    v_user_id uuid;
begin
    v_user_id := auth.uid();
    if v_user_id is null then
        raise exception 'Not authenticated';
    end if;

    if p_code is null or trim(p_code) = '' then
        return false;
    end if;

    v_normalized := upper(trim(p_code));

    -- Lock the invite code row for update
    select * into v_code_rec
    from public.invite_codes
    where code = v_normalized
      and active = true
      and uses_count < max_uses
      and (expires_at is null or expires_at > now())
    for update;

    if not found then
        return false;
    end if;

    -- Increment uses count
    update public.invite_codes
    set uses_count = uses_count + 1,
        active = case when (uses_count + 1) >= max_uses then false else active end
    where code = v_normalized;

    -- Update user profile with invited_by_code
    update public.profiles
    set invited_by_code = v_normalized,
        updated_at = now()
    where id = v_user_id;

    return true;
end;
$$;


-- 6. ROW LEVEL SECURITY (RLS)
alter table public.profiles enable row level security;
alter table public.invite_codes enable row level security;
alter table public.favorites enable row level security;
alter table public.notification_rules enable row level security;
alter table public.push_tokens enable row level security;
alter table public.sent_events enable row level security;

-- 6.1. Profiles Policies
create policy "Users can select own profile"
    on public.profiles for select
    using (auth.uid() = id);

create policy "Users can insert own profile"
    on public.profiles for insert
    with check (auth.uid() = id);

create policy "Users can update own profile"
    on public.profiles for update
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- 6.2. Invite Codes Policies
-- No direct public select/write. Managed exclusively via service_role or RPC functions.
create policy "No direct public access to invite codes"
    on public.invite_codes for all
    using (false)
    with check (false);

-- 6.3. Favorites Policies
create policy "Users can select own favorites"
    on public.favorites for select
    using (auth.uid() = user_id);

create policy "Users can insert own favorites"
    on public.favorites for insert
    with check (auth.uid() = user_id);

create policy "Users can update own favorites"
    on public.favorites for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users can delete own favorites"
    on public.favorites for delete
    using (auth.uid() = user_id);

-- 6.4. Notification Rules Policies
create policy "Users can select own notification rules"
    on public.notification_rules for select
    using (auth.uid() = user_id);

create policy "Users can insert own notification rules"
    on public.notification_rules for insert
    with check (auth.uid() = user_id);

create policy "Users can update own notification rules"
    on public.notification_rules for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users can delete own notification rules"
    on public.notification_rules for delete
    using (auth.uid() = user_id);

-- 6.5. Push Tokens Policies
create policy "Users can select own push tokens"
    on public.push_tokens for select
    using (auth.uid() = user_id);

create policy "Users can insert own push tokens"
    on public.push_tokens for insert
    with check (auth.uid() = user_id);

create policy "Users can update own push tokens"
    on public.push_tokens for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users can delete own push tokens"
    on public.push_tokens for delete
    using (auth.uid() = user_id);

-- 6.6. Sent Events Policies
create policy "Users can select own sent events"
    on public.sent_events for select
    using (auth.uid() = user_id);

-- Inserts are restricted to service_role (Edge Functions / backend workers)
create policy "Service role can insert sent events"
    on public.sent_events for insert
    with check (auth.role() = 'service_role');


-- 7. SUPABASE REALTIME PUBLICATION
-- Enable Realtime for favorites, notification_rules, and profiles
alter publication supabase_realtime add table public.favorites;
alter publication supabase_realtime add table public.notification_rules;
alter publication supabase_realtime add table public.profiles;
