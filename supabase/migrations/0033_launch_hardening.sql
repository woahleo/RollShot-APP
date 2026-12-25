-- Smaller pre-launch fixes. Needs every earlier file first. Safe to run more than once.
--   1) A post the car owner hid was still readable through the API.
--   2) The photo bucket had no file type or size limit.
--   3) Nothing stopped one account from flooding people with requests, jobs, bookings or messages.
--   4) People could write values the app treats as its own (list order, message time, who a request belongs to).
--   5) A shoot's video link could be bent to point at any site.
--   6) A saved push address could be any web address.

-- 1) Hidden posts: only the car owner and the creator can read them -----------------------------------
drop policy if exists "shoot posts are public" on public.shoot_posts;
create policy "shoot posts are public" on public.shoot_posts for select
  using (not hidden_by_owner or auth.uid() = owner_id or auth.uid() = pro_id);

-- 2) Uploads: photos and videos only, 50 MB at most ---------------------------------------------------
update storage.buckets
  set file_size_limit = 52428800,
      allowed_mime_types = array['image/jpeg', 'image/webp', 'image/png', 'video/*']
  where id = 'portfolio';

-- 3) Flood limits -------------------------------------------------------------------------------------
create or replace function public.check_request_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from requests where client_id = auth.uid() and status = 'open' and date_to >= current_date) >= 5 then
    raise exception 'You already have 5 open requests. Close one before posting another.';
  end if;
  if (select count(*) from requests where client_id = auth.uid() and created_at > now() - interval '1 day') >= 8 then
    raise exception 'That''s a lot of requests for one day. Try again tomorrow.';
  end if;
  return new;
end;
$$;
drop trigger if exists requests_limits on public.requests;
create trigger requests_limits before insert on public.requests
  for each row execute function public.check_request_limits();

create or replace function public.check_booking_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from bookings where client_id = new.client_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'That''s a lot of booking requests for one day. Try again tomorrow.';
  end if;
  return new;
end;
$$;
drop trigger if exists bookings_limits on public.bookings;
create trigger bookings_limits before insert on public.bookings
  for each row execute function public.check_booking_limits();

create or replace function public.check_gig_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from gigs where poster_id = new.poster_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'That''s a lot of jobs for one day. Try again tomorrow.';
  end if;
  return new;
end;
$$;
drop trigger if exists gigs_limits on public.gigs;
create trigger gigs_limits before insert on public.gigs
  for each row execute function public.check_gig_limits();

create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);
create or replace function public.check_message_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind <> 'system' and auth.uid() is not null
     and (select count(*) from messages where sender_id = auth.uid() and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Slow down a little, then try again.';
  end if;
  return new;
end;
$$;
drop trigger if exists messages_limits on public.messages;
create trigger messages_limits before insert on public.messages
  for each row execute function public.check_message_limits();

revoke execute on function public.check_request_limits(), public.check_booking_limits(), public.check_gig_limits(),
  public.check_message_limits() from public, anon, authenticated;

-- 4) Values the app owns ------------------------------------------------------------------------------
-- Creators are listed newest-updated first. A date in the future would pin someone to the top.
create or replace function public.guard_pro_times() returns trigger
language plpgsql as $$
begin
  new.created_at := old.created_at;
  if new.updated_at is null or new.updated_at > now() then new.updated_at := now(); end if;
  return new;
end;
$$;
drop trigger if exists pros_guard_times on public.pros;
create trigger pros_guard_times before update on public.pros
  for each row execute function public.guard_pro_times();
revoke execute on function public.guard_pro_times() from public, anon, authenticated;

-- A chat message from the app is only ever a chat and its words. Offers and system notes come from
-- functions, which are not held back by this.
revoke insert on public.messages from authenticated;
grant insert (thread_id, body) on public.messages to authenticated;

-- Editing a request can change what it says and close it, nothing else.
revoke update on public.requests from authenticated;
grant update (car, city, kind, shoot_type, date_from, date_to, budget, note, free, status) on public.requests to authenticated;

-- 5) Video links on a shoot post ----------------------------------------------------------------------
create or replace function public.check_shoot_video() returns trigger
language plpgsql as $$
begin
  new.video_url := nullif(trim(new.video_url), '');
  if new.video_url is null then return new; end if;
  if new.video_url ~* '^http://' then new.video_url := regexp_replace(new.video_url, '^http://', 'https://', 'i'); end if;
  if new.video_url !~* '^https://' then new.video_url := 'https://' || new.video_url; end if;
  if new.video_url !~* '^https://(www\.|m\.)?(instagram\.com|tiktok\.com|vm\.tiktok\.com|youtube\.com|youtu\.be|vimeo\.com)(/|$)' then
    raise exception 'Video links can be Instagram, TikTok, YouTube or Vimeo';
  end if;
  return new;
end;
$$;
drop trigger if exists shoot_posts_video on public.shoot_posts;
create trigger shoot_posts_video before insert or update of video_url on public.shoot_posts
  for each row execute function public.check_shoot_video();
revoke execute on function public.check_shoot_video() from public, anon, authenticated;

-- 6) Push addresses: only the browsers' own push services and the iPhone app --------------------------
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Sign in first'; end if;
  if not (
    (char_length(p_endpoint) <= 1000 and p_endpoint ~* '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/')
    or p_endpoint ~ '^apns:[0-9a-f]{32,200}$'
  ) then raise exception 'Not a push address'; end if;
  -- A shared phone moves to whoever turned alerts on last.
  insert into push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  -- Ten devices is plenty; the oldest ones drop off.
  delete from push_subscriptions
    where user_id = auth.uid()
      and endpoint not in (select endpoint from push_subscriptions where user_id = auth.uid() order by created_at desc limit 10);
end;
$$;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
