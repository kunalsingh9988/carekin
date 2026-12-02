begin;
-- Ops the frontend calls that 002_api.sql never implemented. Rather than
-- rewriting the 260-line dispatcher, we rename it and install a thin router
-- in front. New ops live in carekin.extra_api.
alter function public.carekin_api(text,jsonb) rename to carekin_api_v1;

create or replace function carekin.extra_api(operation text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); role_name text:=carekin.role();
 bid uuid; b carekin.bookings; result jsonb; commission int;
begin
 perform carekin.require(uid is not null,'Sign in to continue.');
 if operation='payments.simulatePayment' then
  -- Dev-mode stand-in for Razorpay capture. Hard-gated on the dev flag so
  -- this can never fabricate a captured payment on a live deployment.
  bid:=(args->>0)::uuid; select * into b from carekin.bookings where id=bid for update;
  perform carekin.require(b.id is not null and carekin.family_owned(b.family_id),'Booking unavailable.');
  perform carekin.require((select value='true'::jsonb from carekin.settings where key='development_bookings'),'Payments are processed by Razorpay.');
  perform carekin.require(b.status='requested','This booking no longer needs payment.');
  insert into carekin.payments(booking_id,status,amount_paise,external_reference,captured_at)
   values(bid,'captured',b.amount_paise,'sim_'||replace(gen_random_uuid()::text,'-',''),now())
   on conflict(booking_id) do update set status='captured',captured_at=now(),updated_at=now()
   returning to_jsonb(carekin.payments.*) into result;
  return result;
 elsif operation='bookings.linkBookingToSubscription' then
  bid:=(args->>0)::uuid; select * into b from carekin.bookings where id=bid for update;
  perform carekin.require(b.id is not null and carekin.family_owned(b.family_id),'Booking unavailable.');
  update carekin.bookings set subscription_id=(args->>1)::uuid,updated_at=now() where id=bid returning to_jsonb(carekin.bookings.*) into result;
  return result;
 elsif operation='payouts.ensurePayoutForCompletedBooking' then
  bid:=coalesce((args->>0)::uuid,(args->0->>'id')::uuid); select * into b from carekin.bookings where id=bid;
  if b.id is null or b.status<>'completed' then return null; end if;
  perform carekin.require(carekin.can_visit(bid),'Booking unavailable.');
  commission:=coalesce((select (value#>>'{}')::int from carekin.settings where key='commission_percent'),15);
  insert into carekin.payouts(provider_id,booking_id,amount_paise)
   values(b.provider_id,bid,round(b.amount_paise*(100-commission)/100.0)::int)
   on conflict(booking_id) do nothing;
  return null;
 elsif operation='payouts.backfillPayoutsFromCompletedBookings' then
  perform carekin.require(carekin.is_admin(),'Admin access required.');
  commission:=coalesce((select (value#>>'{}')::int from carekin.settings where key='commission_percent'),15);
  insert into carekin.payouts(provider_id,booking_id,amount_paise)
   select bb.provider_id,bb.id,round(bb.amount_paise*(100-commission)/100.0)::int
   from carekin.bookings bb where bb.status='completed' and not exists(select 1 from carekin.payouts pp where pp.booking_id=bb.id);
  return null;
 elsif operation='payouts.simulatePayoutRun' then
  perform carekin.require(carekin.is_admin(),'Admin access required.');
  update carekin.payouts set status='paid',paid_at=now() where status='pending';
  select coalesce(jsonb_agg(to_jsonb(pp) order by created_at desc),'[]') into result from carekin.payouts pp;
  return result;
 end if;
 raise exception 'This feature is not enabled yet: %',operation using errcode='P0001';
end;
$$;

create function public.carekin_api(operation text, args jsonb default '[]') returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if operation in ('payments.simulatePayment','bookings.linkBookingToSubscription','payouts.ensurePayoutForCompletedBooking','payouts.backfillPayoutsFromCompletedBookings','payouts.simulatePayoutRun') then
  return carekin.extra_api(operation,args);
 end if;
 return public.carekin_api_v1(operation,args);
end;
$$;

revoke all on function public.carekin_api(text,jsonb) from public;
grant execute on function public.carekin_api(text,jsonb) to anon,authenticated;
commit;
