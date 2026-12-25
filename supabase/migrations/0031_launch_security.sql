-- Three fixes found in the pre-launch check. Safe to run more than once.
--   1) A creator's phone number and Instagram were readable by every other creator.
--   2) rain_check and respond_booking could be called without signing in, and rain_check could turn a
--      cancelled booking back into a confirmed one.
--   3) Deleting an account failed for anyone who had booked through the request board.
-- Needs every earlier file first.

-- 1) Contact details -------------------------------------------------------------------------------
-- The chat helper (has_confirmed_booking) also says yes when both people are creators, which is right
-- for chat and wrong for phone numbers. Contact details get their own, stricter test.
create or replace function public.can_see_contact(p_pro uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from bookings
    where pro_id = p_pro and client_id = auth.uid() and status in ('confirmed', 'rescheduled')
  ) or exists (
    select 1 from gigs
    where status = 'filled'
      and ((poster_id = auth.uid() and hired_id = p_pro) or (poster_id = p_pro and hired_id = auth.uid()))
  );
$$;
revoke execute on function public.can_see_contact(uuid) from public, anon;
grant execute on function public.can_see_contact(uuid) to authenticated;

drop policy if exists "contact details after a confirmed shoot" on public.pro_contacts;
create policy "contact details after a confirmed shoot" on public.pro_contacts for select to authenticated
  using (public.can_see_contact(pro_id));

-- Only an account whose role is creator can have a creator page. (Switching role goes through
-- switch_role, which is not held back by this.)
drop policy if exists "create own pro profile" on public.pros;
create policy "create own pro profile" on public.pros for insert to authenticated
  with check (id = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and role = 'pro'));

-- 2) Answering and moving a booking ----------------------------------------------------------------
create or replace function public.respond_booking(p_booking uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from bookings where id = p_booking for update;
  if not found or b.pro_id is distinct from auth.uid() then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'This request was already answered'; end if;
  update bookings set status = case when p_accept then 'confirmed' else 'declined' end where id = p_booking;
  if p_accept then -- a confirmed date is no longer open to other clients
    update pros set open_dates = array_remove(open_dates, b.shoot_date) where id = b.pro_id;
  end if;
  perform post_system_note(b.pro_id, b.client_id,
    case when p_accept
      then format('Booking confirmed for %s. Chat is fully open now.', to_char(b.shoot_date, 'Dy, Mon FMDD'))
      else 'Booking declined.' end);
end;
$$;

create or replace function public.rain_check(p_booking uuid, p_new_date date)
returns void language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from bookings where id = p_booking for update;
  if not found or (b.pro_id is distinct from auth.uid() and b.client_id is distinct from auth.uid()) then
    raise exception 'Booking not found';
  end if;
  -- Only a live booking can move. A declined or cancelled one stays that way.
  if b.status not in ('requested', 'confirmed', 'rescheduled') then
    raise exception 'This booking is closed';
  end if;
  if exists (select 1 from shoot_posts where booking_id = p_booking) then
    raise exception 'This shoot is already done';
  end if;
  if p_new_date < current_date or p_new_date = b.shoot_date then raise exception 'Pick another future date'; end if;
  if not exists (select 1 from pros where id = b.pro_id and p_new_date = any (open_dates)) then
    raise exception 'That date is not open';
  end if;
  update bookings
    set rain_from = b.shoot_date, shoot_date = p_new_date,
        status = case when b.status = 'requested' then 'requested' else 'rescheduled' end
    where id = p_booking;
  if b.status <> 'requested' then -- free the old date, hold the new one
    update pros set open_dates = array_append(array_remove(open_dates, p_new_date), b.shoot_date)
      where id = b.pro_id;
  end if;
  perform post_system_note(b.pro_id, b.client_id,
    format('Rain check: shoot moved from %s to %s. No fee.',
      to_char(b.shoot_date, 'Dy, Mon FMDD'), to_char(p_new_date, 'Dy, Mon FMDD')));
end;
$$;

revoke execute on function public.respond_booking(uuid, boolean), public.rain_check(uuid, date) from public, anon;
grant execute on function public.respond_booking(uuid, boolean), public.rain_check(uuid, date) to authenticated;

-- 3) Requests keep their owner on every later change -----------------------------------------------
-- The old version set the owner to "whoever is signed in" on every update. Deleting an account
-- updates the requests it was chosen on, so that rule either stopped the delete or handed the
-- request to somebody else.
create or replace function public.check_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.client_id := auth.uid();
    if not exists (select 1 from profiles where id = new.client_id and role = 'client') then
      raise exception 'Only car owner accounts can post requests';
    end if;
    if new.date_to < current_date then raise exception 'Pick dates in the future'; end if;
  else
    new.client_id := old.client_id;
  end if;
  if new.date_to > new.date_from + 60 then raise exception 'Keep the window under two months'; end if;
  if concat_ws(' ', new.car, new.note) ~* '(\d[\s.()-]*){10}|@[a-z0-9_.]{2,}|instagram|whatsapp|cash ?app|venmo|zelle|paypal' then
    raise exception 'Contact details are shared after the shoot is confirmed';
  end if;
  return new;
end;
$$;
