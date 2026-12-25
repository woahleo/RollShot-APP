-- Report and block. Anyone signed in can report a person, a message, a shoot post or a request, and
-- can block a person. Reports go to the admins' bell and phone and show on the Admin page.
-- A blocked pair can't message, book or send offers to each other, and the person who blocked stops
-- seeing the other one in lists. Needs every earlier file first. Safe to run more than once.

-- 1) A short list of words nobody gets to post ------------------------------------------------------
create or replace function public.has_banned_words(p_text text)
returns boolean language sql immutable as $$
  select coalesce(p_text, '') ~* '\m(nigg(er|a)s?|fagg?(ot)?s?|retards?|trann(y|ies)|kikes?|spics?|chinks?|cunts?|whores?|sluts?|rapists?|kill yourself|kys)\M';
$$;

-- 2) Blocks -----------------------------------------------------------------------------------------
create table if not exists public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
alter table public.blocks enable row level security;
drop policy if exists "see own blocks" on public.blocks;
create policy "see own blocks" on public.blocks for select to authenticated using (blocker_id = auth.uid());
drop policy if exists "block someone" on public.blocks;
create policy "block someone" on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists "unblock someone" on public.blocks;
create policy "unblock someone" on public.blocks for delete to authenticated using (blocker_id = auth.uid());
grant select, insert, delete on public.blocks to authenticated;
grant all on public.blocks to service_role;

-- True when either one blocked the other. Only used inside the checks below, so nobody can ask
-- "did this person block me".
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  );
$$;
revoke execute on function public.is_blocked_pair(uuid, uuid) from public, anon, authenticated;

-- Messages: same rules as before, plus the block and the word list.
create or replace function public.check_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t threads%rowtype;
  sent integer;
begin
  select * into t from threads where id = new.thread_id;
  if new.kind = 'system' then
    new.sender_id := null;
  else
    new.sender_id := auth.uid();
  end if;
  if new.kind <> 'system' then
    if is_blocked_pair(t.pro_id, t.client_id) then
      raise exception 'You can''t message this person';
    end if;
    if has_banned_words(new.body) then
      raise exception 'That message has words we don''t allow here';
    end if;
  end if;
  if new.kind = 'offer' and (new.sender_id is distinct from t.pro_id or current_setting('rollshot.offer', true) is distinct from 'on') then
    raise exception 'Only the photographer can send an offer';
  end if;
  if new.kind = 'text' then
    new.offer_name := null; new.offer_price := null; new.offer_dates := null; new.booking_id := null;
  end if;
  if new.kind <> 'system' and not has_confirmed_booking(t.pro_id, t.client_id) then
    if new.body ~* '(\d[\s.()-]*){10}|@[a-z0-9_.]{2,}|instagram|whatsapp|cash ?app|venmo|zelle|paypal' then
      raise exception 'Contact details are shared after the shoot is confirmed';
    end if;
    if new.sender_id = t.client_id and not t.unlimited and not has_open_booking(t.pro_id, t.client_id) then
      select count(*) into sent from messages
        where thread_id = new.thread_id and sender_id = t.client_id and kind = 'text';
      if sent >= 3 then
        raise exception 'Request a booking to keep chatting';
      end if;
    end if;
  end if;
  update threads set updated_at = now() where id = new.thread_id;
  return new;
end;
$$;

-- New bookings, offers on a request and replies to a crew job: not between a blocked pair.
create or replace function public.check_block_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_blocked_pair(new.pro_id, new.client_id) then raise exception 'You can''t book this person'; end if;
  return new;
end;
$$;
drop trigger if exists bookings_block_check on public.bookings;
create trigger bookings_block_check before insert on public.bookings
  for each row execute function public.check_block_booking();

create or replace function public.check_block_offer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_blocked_pair(new.pro_id, (select client_id from requests where id = new.request_id)) then
    raise exception 'You can''t send an offer on this request';
  end if;
  if has_banned_words(new.note) then raise exception 'That note has words we don''t allow here'; end if;
  return new;
end;
$$;
drop trigger if exists request_replies_block_check on public.request_replies;
create trigger request_replies_block_check before insert or update of note on public.request_replies
  for each row execute function public.check_block_offer();

create or replace function public.check_block_gig_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_blocked_pair(new.pro_id, (select poster_id from gigs where id = new.gig_id)) then
    raise exception 'You can''t reply to this job';
  end if;
  if has_banned_words(new.note) then raise exception 'That note has words we don''t allow here'; end if;
  return new;
end;
$$;
drop trigger if exists gig_replies_block_check on public.gig_replies;
create trigger gig_replies_block_check before insert on public.gig_replies
  for each row execute function public.check_block_gig_reply();

-- The word list on the other things people write for everyone to read.
create or replace function public.check_words() returns trigger
language plpgsql as $$
begin
  if public.has_banned_words(to_jsonb(new) ->> tg_argv[0]) or (tg_nargs > 1 and public.has_banned_words(to_jsonb(new) ->> tg_argv[1])) then
    raise exception 'That has words we don''t allow here';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_words on public.profiles;
create trigger profiles_words before insert or update of name on public.profiles
  for each row execute function public.check_words('name');
drop trigger if exists pros_words on public.pros;
create trigger pros_words before insert or update of about on public.pros
  for each row execute function public.check_words('about');
drop trigger if exists requests_words on public.requests;
create trigger requests_words before insert or update of note, car on public.requests
  for each row execute function public.check_words('note', 'car');
drop trigger if exists shoot_posts_words on public.shoot_posts;
create trigger shoot_posts_words before insert or update of caption on public.shoot_posts
  for each row execute function public.check_words('caption');

revoke execute on function public.check_block_booking(), public.check_block_offer(), public.check_block_gig_reply(),
  public.check_words() from public, anon, authenticated;

-- 3) Reports ----------------------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  about_id uuid references public.profiles (id) on delete set null, -- whose account or content it is
  kind text not null check (kind in ('user', 'message', 'shot', 'request')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'harassment', 'inappropriate', 'scam', 'stolen', 'other')),
  note text check (note is null or char_length(note) <= 500),
  excerpt text check (excerpt is null or char_length(excerpt) <= 300), -- what it said when it was reported
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists reports_open_idx on public.reports (created_at desc) where resolved_at is null;
alter table public.reports enable row level security;
drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports" on public.reports for select to authenticated using (public.is_admin());
grant select on public.reports to authenticated;
grant all on public.reports to service_role;

create or replace function public.report(p_kind text, p_target uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  about uuid;
  said text;
  a record;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_reason is null or p_reason not in ('spam', 'harassment', 'inappropriate', 'scam', 'stolen', 'other') then
    raise exception 'Pick a reason';
  end if;
  if (select count(*) from reports where reporter_id = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That''s a lot of reports for one day. Please email us instead.';
  end if;
  if p_kind = 'user' then
    select id, name into about, said from profiles where id = p_target;
  elsif p_kind = 'message' then -- only a message in one of your own chats
    select m.sender_id, m.body into about, said
      from messages m join threads t on t.id = m.thread_id
      where m.id = p_target and (t.pro_id = me or t.client_id = me);
  elsif p_kind = 'shot' then
    select pro_id, caption into about, said from shoot_posts where id = p_target;
  elsif p_kind = 'request' then
    select client_id, concat_ws(' · ', car, note) into about, said from requests where id = p_target;
  else
    raise exception 'Nothing to report here';
  end if;
  if about is null then raise exception 'Nothing to report here'; end if;
  if about = me then raise exception 'That one is yours'; end if;
  if p_kind = 'user' then said := null; end if; -- the name is already on the report
  if exists (select 1 from reports where reporter_id = me and kind = p_kind and target_id = p_target and resolved_at is null) then
    return; -- already reported, still open
  end if;
  insert into reports (reporter_id, about_id, kind, target_id, reason, note, excerpt)
    values (me, about, p_kind, p_target, p_reason, nullif(left(trim(coalesce(p_note, '')), 500), ''), left(said, 300));
  for a in select user_id from admins loop
    if exists (select 1 from profiles where id = a.user_id) then
      perform notify(a.user_id, 'report',
        format('New report: %s', replace(p_reason, 'stolen', 'not their work')),
        left(coalesce(nullif(trim(coalesce(p_note, '')), ''), said), 300), '/admin');
    end if;
  end loop;
end;
$$;
revoke execute on function public.report(text, uuid, text, text) from public, anon;
grant execute on function public.report(text, uuid, text, text) to authenticated;

-- Admin page: open reports, newest first.
create or replace function public.admin_reports()
returns table (id uuid, kind text, target_id uuid, reason text, note text, excerpt text, created_at timestamptz,
  reporter_id uuid, reporter_name text, about_id uuid, about_name text, about_role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not found'; end if;
  return query
    select r.id, r.kind, r.target_id, r.reason, r.note, r.excerpt, r.created_at,
           r.reporter_id, rp.name, r.about_id, ab.name, ab.role
    from reports r
    left join profiles rp on rp.id = r.reporter_id
    left join profiles ab on ab.id = r.about_id
    where r.resolved_at is null
    order by r.created_at desc
    limit 200;
end;
$$;

create or replace function public.resolve_report(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not found'; end if;
  update reports set resolved_at = now() where id = p_report and resolved_at is null;
end;
$$;

-- Admins can take down one shoot post without deleting the whole account.
create or replace function public.admin_remove_post(p_post uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not found'; end if;
  delete from shoot_posts where id = p_post;
  update reports set resolved_at = now() where kind = 'shot' and target_id = p_post and resolved_at is null;
end;
$$;

revoke execute on function public.admin_reports(), public.resolve_report(uuid), public.admin_remove_post(uuid) from public, anon;
grant execute on function public.admin_reports(), public.resolve_report(uuid), public.admin_remove_post(uuid) to authenticated;
