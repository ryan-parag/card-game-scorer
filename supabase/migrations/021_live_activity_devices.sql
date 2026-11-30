-- Links an iPhone to the account signed in on it, for Live Activities.
--
-- The iOS app generates a random device key once and keeps it on the device.
-- While signed in, the app records (device_key → user) here. When iOS wakes
-- the app in the background to hand over a server-started Live Activity's
-- update token, native code (no Supabase session available) posts the token
-- with this key to api/live-activity/register.ts, which looks the account up
-- here. The key never leaves that device and this table, so it identifies the
-- device without needing the user's session.

create table public.live_activity_devices (
  device_key text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create index live_activity_devices_user_id_idx on public.live_activity_devices (user_id);

alter table public.live_activity_devices enable row level security;

create policy "Users can view their devices"
  on public.live_activity_devices for select to authenticated
  using (user_id = auth.uid());

create policy "Users can add their devices"
  on public.live_activity_devices for insert to authenticated
  with check (user_id = auth.uid());

-- A device that changes hands (sign out, sign in as someone else) is re-linked
-- by the new account.
create policy "Users can claim their devices"
  on public.live_activity_devices for update to authenticated
  using (true)
  with check (user_id = auth.uid());

create policy "Users can remove their devices"
  on public.live_activity_devices for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.live_activity_devices to authenticated;
