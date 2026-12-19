-- CareKin service-request dispatch (booking matching) release.
-- Families request a SERVICE + slot; the backend offers it to eligible
-- caretakers (approved, correct service, free for the whole visit, within
-- 10 km). The first valid acceptance assigns and confirms the booking;
-- only then may the family read the caretaker's profile.
--
-- Legacy `requested` bookings keep the old provider-accept path — they are
-- mapped forward as pending requests and never expose a caretaker early.
-- Apply after 008. New ops route through carekin.matching_api.
begin;

-- ── Tables ──────────────────────────────────────────────────────────────
create table carekin.service_requests (
 id uuid primary key default gen_random_uuid(),
 family_id uuid not null references carekin.families(id),
 care_recipient_id uuid not null references carekin.recipients(id),
 service text not null check(service in ('caregiver','babysitter')),
 address text not null check(length(trim(address)) between 1 and 1000),
 latitude double precision not null check(latitude between -90 and 90),
 longitude double precision not null check(longitude between -180 and 180),
 scheduled_at timestamptz not null,
 ends_at timestamptz not null,
 duration_hours numeric not null check(duration_hours between 1 and 12 and mod(duration_hours,0.5)=0),
 amount_paise integer not null check(amount_paise>0),
 commission_paise integer not null check(commission_paise>=0 and commission_paise<=amount_paise),
 status text not null default 'open' check(status in ('open','matched','unavailable','expired','withdrawn')),
 expires_at timestamptz not null,
 booking_id uuid references carekin.bookings(id),
 request_key text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(family_id,request_key), check(ends_at>scheduled_at)
);
create index on carekin.service_requests(family_id,created_at);
create index on carekin.service_requests(status,expires_at);

create table carekin.service_offers (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references carekin.service_requests(id) on delete cascade,
 provider_id uuid not null references carekin.providers(id),
 status text not null default 'open' check(status in ('open','accepted','declined','closed')),
 created_at timestamptz not null default now(), responded_at timestamptz,
 unique(request_id,provider_id)
);
create index on carekin.service_offers(provider_id,status);

-- A pending time change proposed by the family; the committed booking is
-- preserved untouched until the assigned caretaker agrees.
alter table carekin.bookings add column if not exists pending_scheduled_at timestamptz;

-- Provisional development value for the offer response window; the
-- production duration is an owner decision (documented in status docs).
insert into carekin.settings(key,value) values('offer_window_seconds','1800')
on conflict(key) do nothing;

do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='carekin' and tablename in ('service_requests','service_offers') loop
  execute format('alter table carekin.%I enable row level security',t.tablename);
  execute format('revoke all on carekin.%I from public, anon, authenticated',t.tablename);
 end loop;
end $$;

-- ── Helpers ─────────────────────────────────────────────────────────────
create or replace function carekin.km_between(lat1 float, lng1 float, lat2 float, lng2 float) returns float
language sql immutable set search_path='' as $$
 select 6371*2*asin(sqrt(least(1.0,power(sin(radians(lat2-lat1)/2),2)+cos(radians(lat2))*cos(radians(lat1))*power(sin(radians(lng2-lng1)/2),2))));
$$;

-- Broad visit area for offer cards — strips the leading house/flat segment
-- so precise household details never reach an uncommitted caretaker.
create or replace function carekin.request_area(address text) returns text
language sql immutable set search_path='' as $$
 select case when position(',' in address)>0 then trim(substring(address from position(',' in address)+1)) else address end;
$$;

-- Lazy expiry: any op touching a request resolves it first, so deadlines
-- are enforced even when the family's original tab is closed.
create or replace function carekin.resolve_service_request(req carekin.service_requests) returns carekin.service_requests
language plpgsql set search_path='' as $$
begin
 if req.status='open' and req.expires_at<=now() then
  update carekin.service_requests set status='expired',updated_at=now() where id=req.id returning * into req;
  update carekin.service_offers set status='closed' where request_id=req.id and status='open';
  perform carekin.notify((select user_id from carekin.families where id=req.family_id),'match_update','No caretaker responded in time — adjust the time or address and try again.');
 end if;
 return req;
end;
$$;

-- Family-facing request projection: request fields + open offer count.
-- Never includes caretaker identities.
create or replace function carekin.request_view(req carekin.service_requests) returns jsonb
language sql set search_path='' as $$
 select to_jsonb(req)||jsonb_build_object('open_offers',(select count(*) from carekin.service_offers where request_id=req.id and status='open'));
$$;

-- Provider-facing offer projection: offer + the booking details needed to
-- decide, with only a broad area and first names.
create or replace function carekin.offer_view(o carekin.service_offers) returns jsonb
language sql set search_path='' as $$
 select to_jsonb(o)||(select jsonb_build_object(
   'service',sr.service,'area',carekin.request_area(sr.address),'scheduled_at',sr.scheduled_at,'ends_at',sr.ends_at,
   'duration_hours',sr.duration_hours,'earnings_paise',sr.amount_paise-sr.commission_paise,
   'recipient_name',split_part(split_part(r.name,',',1),' ',1),'recipient_type',r.type,'expires_at',sr.expires_at,
   'booking_id',sr.booking_id,'request_status',sr.status)
  from carekin.service_requests sr join carekin.recipients r on r.id=sr.care_recipient_id where sr.id=o.request_id);
$$;

-- Eligibility + offer fan-out shared by create and update. A caretaker
-- qualifies only when approved, offering the requested service, free for
-- the ENTIRE slot (availability + no overlapping visit) and within 10 km
-- inclusive — always 10 km regardless of the development discovery switch.
create or replace function carekin.open_offers(req carekin.service_requests) returns void
language plpgsql set search_path='' as $$
declare o record; n int:=0;
begin
 for o in
  select pp.id as provider_id, pp.user_id from carekin.providers pp
  where pp.verification_status='approved' and pp.type=req.service
   and pp.latitude between -90 and 90 and pp.longitude between -180 and 180
   and (req.scheduled_at at time zone 'Asia/Kolkata')::date=(req.ends_at at time zone 'Asia/Kolkata')::date
   and exists(select 1 from carekin.availability av where av.provider_id=pp.id and av.day=extract(dow from req.scheduled_at at time zone 'Asia/Kolkata') and av.enabled and av.start<=(req.scheduled_at at time zone 'Asia/Kolkata')::time and av."end">=(req.ends_at at time zone 'Asia/Kolkata')::time)
   and not exists(select 1 from carekin.bookings bb where bb.provider_id=pp.id and bb.status in ('requested','confirmed','in_progress') and tstzrange(bb.scheduled_at,bb.ends_at,'[)') && tstzrange(req.scheduled_at,req.ends_at,'[)'))
   and carekin.km_between(pp.latitude,pp.longitude,req.latitude,req.longitude)*1000<=10000
  order by carekin.km_between(pp.latitude,pp.longitude,req.latitude,req.longitude)
  limit 50
 loop
  insert into carekin.service_offers(request_id,provider_id) values(req.id,o.provider_id)
   on conflict(request_id,provider_id) do nothing;
  if found then
   perform carekin.notify(o.user_id,'service_offer','A care request near you is waiting for your response.');
   n:=n+1;
  end if;
 end loop;
 if n=0 then
  update carekin.service_requests set status='unavailable',updated_at=now() where id=req.id;
 end if;
end;
$$;

-- ── Matching gateway ────────────────────────────────────────────────────
create or replace function carekin.matching_api(operation text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); role_name text:=carekin.role();
 a jsonb:=args->0; x jsonb; result jsonb; target text;
 fid uuid; pid uuid; rid uuid; oid uuid;
 r carekin.recipients; p carekin.providers; b carekin.bookings;
 req carekin.service_requests; o carekin.service_offers;
 window interval:=interval '30 minutes'; rate numeric; pct numeric; amount int;
 start_at timestamptz; hours numeric; addr text; lat float; lng float;
begin
 -- Public server quote — the family reviews the real configured price
 -- before submitting; rates are non-secret development configuration.
 if operation='services.getQuote' then
  rate:=(select value::numeric from carekin.settings where key='hourly_rate_paise');
  pct:=coalesce((select value::numeric from carekin.settings where key='commission_percent'),0);
  perform carekin.require(rate is not null and (a->>'durationHours')::numeric between 1 and 12 and mod((a->>'durationHours')::numeric,0.5)=0,'Choose a visit of 1–12 hours.');
  amount:=round(rate*(a->>'durationHours')::numeric);
  return jsonb_build_object('duration_hours',(a->>'durationHours')::numeric,'amount_paise',amount,'commission_paise',round(amount*pct/100),'hourly_rate_paise',rate,'development',true);
 end if;

 perform carekin.require(uid is not null,'Sign in to continue.');
 perform carekin.require(role_name is not null,'Finish account setup first.');
 window:=coalesce((select (value::numeric||' seconds')::interval from carekin.settings where key='offer_window_seconds'),interval '30 minutes');

 if operation='requests.create' then
  x:=a;
  fid:=(x->>'familyId')::uuid;
  perform carekin.require(carekin.family_owned(fid),'Family unavailable.');
  perform carekin.require(x->>'service' in ('caregiver','babysitter'),'Choose a service.');
  select * into r from carekin.recipients where id=(x->>'careRecipientId')::uuid;
  perform carekin.require(r.family_id=fid and ((r.type='elder' and x->>'service'='caregiver') or (r.type='child' and x->>'service'='babysitter')),'Choose a matching care recipient.');
  perform carekin.require(r.type<>'child' or exists(select 1 from carekin.consents where id=r.parental_consent_id and family_id=fid and withdrawn_at is null),'Guardian consent is required.');
  perform carekin.require(length(trim(coalesce(x->>'address',''))) between 1 and 1000,'Confirm the visit address.');
  perform carekin.require((x->>'latitude')::float between -90 and 90 and (x->>'longitude')::float between -180 and 180,'We could not pin this address on the map. Fix the address and try again.');
  perform carekin.require((x->>'scheduledAt')::timestamptz>now() and (x->>'scheduledAt')::timestamptz<now()+interval '180 days' and (x->>'durationHours')::numeric between 1 and 12 and mod((x->>'durationHours')::numeric,0.5)=0,'Choose a future visit of 1–12 hours, within 180 days.');
  perform carekin.require(((x->>'scheduledAt')::timestamptz at time zone 'Asia/Kolkata')::date=(((x->>'scheduledAt')::timestamptz+(x->>'durationHours')::numeric*interval '1 hour') at time zone 'Asia/Kolkata')::date,'The visit must fit inside a single day (India time).');
  target:=coalesce(nullif(x->>'requestKey',''),md5(x->>'careRecipientId'||(x->>'scheduledAt')||(x->>'durationHours')));
  select * into req from carekin.service_requests where family_id=fid and request_key=target;
  if req.id is not null then req:=carekin.resolve_service_request(req); return carekin.request_view(req); end if;
  perform 1 from carekin.families where id=fid for update;
  perform carekin.require((select count(*) from carekin.service_requests where family_id=fid and created_at>now()-interval '1 hour')<5 and (select count(*) from carekin.service_requests where family_id=fid and status='open')<10,'Too many outstanding requests. Review your existing requests before creating another.');
  rate:=(select value::numeric from carekin.settings where key='hourly_rate_paise');
  pct:=coalesce((select value::numeric from carekin.settings where key='commission_percent'),0);
  amount:=round(rate*(x->>'durationHours')::numeric);
  insert into carekin.service_requests(family_id,care_recipient_id,service,address,latitude,longitude,scheduled_at,ends_at,duration_hours,amount_paise,commission_paise,expires_at,request_key)
   values(fid,r.id,x->>'service',trim(x->>'address'),(x->>'latitude')::float,(x->>'longitude')::float,(x->>'scheduledAt')::timestamptz,(x->>'scheduledAt')::timestamptz+(x->>'durationHours')::numeric*interval '1 hour',(x->>'durationHours')::numeric,amount,round(amount*pct/100),now()+window,target)
   returning * into req;
  perform carekin.open_offers(req);
  select * into req from carekin.service_requests where id=req.id;
  return carekin.request_view(req);

 elsif operation in ('requests.listForFamily','requests.getForFamily','requests.withdraw','requests.update') then
  if operation='requests.listForFamily' then
   fid:=(args->>0)::uuid; perform carekin.require(carekin.family_owned(fid) or carekin.is_admin(),'Family unavailable.');
   for req in select * from carekin.service_requests where family_id=fid and status='open' and expires_at<=now() loop
    req:=carekin.resolve_service_request(req);
   end loop;
   select coalesce(jsonb_agg(carekin.request_view(sr) order by sr.created_at desc),'[]') into result from carekin.service_requests sr where sr.family_id=fid; return result;
  end if;
  rid:=(args->>0)::uuid; select * into req from carekin.service_requests where id=rid for update;
  perform carekin.require(req.id is not null and carekin.family_owned(req.family_id),'Request unavailable.');
  req:=carekin.resolve_service_request(req);
  if operation='requests.getForFamily' then
   return carekin.request_view(req);
  elsif operation='requests.withdraw' then
   perform carekin.require(req.status in ('open','unavailable','expired'),'This request can no longer be withdrawn.');
   update carekin.service_requests set status='withdrawn',updated_at=now() where id=req.id returning * into req;
   update carekin.service_offers set status='closed' where request_id=req.id and status='open';
   return carekin.request_view(req);
  end if;
  -- requests.update
  x:=args->1;
  if req.status='matched' then
   -- Post-match address edit: revalidate the assigned caretaker's radius.
   perform carekin.require(length(trim(coalesce(x->>'address',''))) between 1 and 1000 and (x->>'latitude')::float between -90 and 90 and (x->>'longitude')::float between -180 and 180,'We could not pin this address on the map. Fix the address and try again.');
   select * into b from carekin.bookings where id=req.booking_id;
   perform carekin.require(b.id is not null and exists(select 1 from carekin.providers pp where pp.id=b.provider_id and carekin.km_between(pp.latitude,pp.longitude,(x->>'latitude')::float,(x->>'longitude')::float)*1000<=10000),'The assigned caretaker is outside the 10 km service area for the new address.');
   update carekin.service_requests set address=trim(x->>'address'),latitude=(x->>'latitude')::float,longitude=(x->>'longitude')::float,updated_at=now() where id=req.id returning * into req;
   return carekin.request_view(req);
  end if;
  perform carekin.require(req.status in ('open','unavailable','expired'),'This request can no longer be changed.');
  start_at:=coalesce((x->>'scheduledAt')::timestamptz,req.scheduled_at);
  hours:=coalesce((x->>'durationHours')::numeric,req.duration_hours);
  addr:=coalesce(nullif(trim(coalesce(x->>'address','')),''),req.address);
  lat:=coalesce((x->>'latitude')::float,req.latitude);
  lng:=coalesce((x->>'longitude')::float,req.longitude);
  perform carekin.require(start_at>now() and start_at<now()+interval '180 days' and hours between 1 and 12 and mod(hours,0.5)=0,'Choose a future visit of 1–12 hours, within 180 days.');
  perform carekin.require((start_at at time zone 'Asia/Kolkata')::date=((start_at+hours*interval '1 hour') at time zone 'Asia/Kolkata')::date,'The visit must fit inside a single day (India time).');
  perform carekin.require(lat between -90 and 90 and lng between -180 and 180,'We could not pin this address on the map. Fix the address and try again.');
  rate:=(select value::numeric from carekin.settings where key='hourly_rate_paise');
  pct:=coalesce((select value::numeric from carekin.settings where key='commission_percent'),0);
  amount:=round(rate*hours);
  update carekin.service_requests set scheduled_at=start_at,ends_at=start_at+hours*interval '1 hour',duration_hours=hours,address=addr,latitude=lat,longitude=lng,amount_paise=amount,commission_paise=round(amount*pct/100),status='open',expires_at=now()+window,updated_at=now() where id=req.id returning * into req;
  update carekin.service_offers set status='closed' where request_id=req.id and status='open';
  perform carekin.open_offers(req);
  select * into req from carekin.service_requests where id=req.id;
  return carekin.request_view(req);

 elsif operation in ('offers.listForProvider','offers.getForProvider') then
  if operation='offers.listForProvider' then
   pid:=(args->>0)::uuid;
  else
   select provider_id into pid from carekin.service_offers where id=(args->>0)::uuid;
  end if;
  perform carekin.require(pid is not null and (carekin.provider_owned(pid) or carekin.is_admin()),'Offer unavailable.');
  for req in select sr.* from carekin.service_requests sr join carekin.service_offers so on so.request_id=sr.id where so.provider_id=pid and sr.status='open' and sr.expires_at<=now() loop
   req:=carekin.resolve_service_request(req);
  end loop;
  if operation='offers.listForProvider' then
   select coalesce(jsonb_agg(carekin.offer_view(so) order by so.created_at desc),'[]') into result
    from carekin.service_offers so join carekin.service_requests sr on sr.id=so.request_id
    where so.provider_id=pid and so.status='open' and sr.status='open'; return result;
  end if;
  select * into o from carekin.service_offers where id=(args->>0)::uuid and provider_id=pid;
  perform carekin.require(o.id is not null,'Offer unavailable.');
  select * into req from carekin.service_requests where id=o.request_id;
  req:=carekin.resolve_service_request(req);
  return carekin.offer_view(o);

 elsif operation='offers.accept' then
  oid:=(args->>0)::uuid;
  select * into o from carekin.service_offers where id=oid;
  perform carekin.require(o.id is not null and carekin.provider_owned(o.provider_id),'Offer unavailable.');
  -- Lock the provider so one caretaker can't confirm two overlapping
  -- requests concurrently; then lock the request so only the first valid
  -- acceptance commits.
  select * into p from carekin.providers where id=o.provider_id for update;
  select * into req from carekin.service_requests where id=o.request_id for update;
  req:=carekin.resolve_service_request(req);
  perform carekin.require(req.status='open' and o.status='open','This offer has closed.');
  -- Re-verify everything at commit time: approval, service, coordinates,
  -- the 10 km boundary and the full slot still free.
  perform carekin.require(p.verification_status='approved','Provider approval required.');
  perform carekin.require(p.type=req.service and p.latitude between -90 and 90 and p.longitude between -180 and 180,'This offer is no longer valid.');
  perform carekin.require(carekin.km_between(p.latitude,p.longitude,req.latitude,req.longitude)*1000<=10000,'The visit address is outside your 10 km service area.');
  perform carekin.assert_slot(p.id,req.scheduled_at,req.duration_hours);
  begin
   insert into carekin.bookings(family_id,provider_id,care_recipient_id,scheduled_at,ends_at,duration_hours,amount_paise,commission_paise,request_key)
    values(req.family_id,p.id,req.care_recipient_id,req.scheduled_at,req.ends_at,req.duration_hours,req.amount_paise,req.commission_paise,'match:'||req.id) returning * into b;
  exception when exclusion_violation then b.id:=null; end;
  if b.id is null then
   update carekin.service_offers set status='closed' where id=o.id;
   raise exception 'That time overlaps another visit. This offer has closed.' using errcode='P0001';
  end if;
  insert into carekin.visits(booking_id) values(b.id);
  update carekin.service_requests set status='matched',booking_id=b.id,updated_at=now() where id=req.id;
  update carekin.service_offers set status='accepted',responded_at=now() where id=o.id;
  update carekin.service_offers set status='closed' where request_id=req.id and status='open';
  perform carekin.notify((select user_id from carekin.families where id=req.family_id),'booking_confirmed','A caretaker accepted your request — your booking is confirmed.');
  perform carekin.notify(p.user_id,'booking_confirmed','You accepted the visit — it is confirmed.');
  return to_jsonb(b);

 elsif operation='offers.decline' then
  oid:=(args->>0)::uuid;
  select * into o from carekin.service_offers where id=oid for update;
  perform carekin.require(o.id is not null and carekin.provider_owned(o.provider_id),'Offer unavailable.');
  select * into req from carekin.service_requests where id=o.request_id for update;
  req:=carekin.resolve_service_request(req);
  perform carekin.require(o.status='open' and req.status='open','This offer has closed.');
  update carekin.service_offers set status='declined',responded_at=now() where id=o.id returning * into o;
  if not exists(select 1 from carekin.service_offers where request_id=req.id and status='open') then
   update carekin.service_requests set status='unavailable',updated_at=now() where id=req.id returning * into req;
   perform carekin.notify((select user_id from carekin.families where id=req.family_id),'match_update','No caretaker is available within 10 km for this service at your selected time. Try a different time or address.');
  end if;
  return to_jsonb(o);

 elsif operation='bookings.getAssignedProvider' then
  bid:=(args->>0)::uuid; select * into b from carekin.bookings where id=bid;
  perform carekin.require(b.id is not null and (carekin.family_owned(b.family_id) or carekin.provider_owned(b.provider_id) or carekin.is_admin()),'Booking unavailable.');
  perform carekin.require(b.status in ('confirmed','in_progress','completed','disputed'),'A caretaker is assigned once a request is accepted.');
  select * into p from carekin.providers where id=b.provider_id;
  -- Family-facing projection only: no phone, coordinates, account id,
  -- documents or operations notes.
  return jsonb_build_object('name',p.name,'type',p.type,'bio',p.bio,'service_radius_km',p.service_radius_km,'verified',p.verification_status='approved',
   'rating',jsonb_build_object('avg',coalesce((select avg(rating) from carekin.reviews where provider_id=p.id),0),'count',(select count(*) from carekin.reviews where provider_id=p.id)));
 end if;
 raise exception 'This feature is not enabled yet: %',operation using errcode='P0001';
end;
$$;

revoke all on function carekin.matching_api(text,jsonb) from public,anon,authenticated;
revoke all on function carekin.km_between(float,float,float,float),carekin.request_area(text),carekin.resolve_service_request(carekin.service_requests),carekin.request_view(carekin.service_requests),carekin.offer_view(carekin.service_offers),carekin.open_offers(carekin.service_requests) from public,anon,authenticated;

-- ── v1 gateway patches (same surgical technique as 007) ─────────────────
do $$
declare
 definition text:=pg_get_functiondef('public.carekin_api_v1(text,jsonb)'::regprocedure);
 patches text[][]:=array[
 -- 1. Gate provider discovery: families/guests get services, never a caretaker list.
 array[$o$if operation='providers.listApprovedProviders' then$o$,
       $n$if operation='providers.listApprovedProviders' then
  perform carekin.require(carekin.is_admin() or role_name='provider','Provider discovery has moved to service requests.');$n$],
 array[$o$elsif operation='providers.getProviderPublic' then$o$,
       $n$elsif operation='providers.getProviderPublic' then
  perform carekin.require(carekin.is_admin() or role_name='provider','Provider discovery has moved to service requests.');$n$],
 -- 2. Reviews of a specific caretaker: assigned/owner/admin only.
 array[$o$elsif operation in ('reviews.getReviewsForProvider','reviews.getRatingSummary') then
  pid:=(args->>0)::uuid;$o$,
       $n$elsif operation in ('reviews.getReviewsForProvider','reviews.getRatingSummary') then
  pid:=(args->>0)::uuid;
  perform carekin.require(carekin.is_admin() or carekin.provider_owned(pid),'Provider reviews are shared with the assigned family.');$n$],
 -- 3. Direct provider booking is replaced by service requests (admin/test tooling may still create records).
 array[$o$if operation='bookings.createBooking' then$o$,
       $n$if operation='bookings.createBooking' then
   perform carekin.require(carekin.is_admin(),'Direct provider booking has moved to service requests.');$n$],
 -- 4. Family booking list: hide caretaker identity until assignment is confirmed.
 array[$o$select coalesce(jsonb_agg(to_jsonb(bb) order by scheduled_at desc),'[]') into result from carekin.bookings bb where$o$,
       $n$select coalesce(jsonb_agg(case when operation='bookings.listBookingsForFamily' and bb.status not in ('confirmed','in_progress','completed','disputed') then to_jsonb(bb)-'provider_id' else to_jsonb(bb) end order by scheduled_at desc),'[]') into result from carekin.bookings bb where$o$],
 -- 5. Family booking detail: same projection for single-record reads.
 array[$o$select to_jsonb(bb) into result from carekin.bookings bb where id=bid; return result;$o$,
       $n$select case when role_name='family' and bb.status not in ('confirmed','in_progress','completed','disputed') then to_jsonb(bb)-'provider_id' else to_jsonb(bb) end into result from carekin.bookings bb where id=bid; return result;$n$],
 -- 6. Reschedule = proposal awaiting caretaker agreement; matched bookings
 --    revalidate the full slot AND the 10 km radius; committed visit preserved.
 array[$o$  elsif operation='workspace.rescheduleBooking' then
   bid:=(args->>1)::uuid; select * into b from carekin.bookings where id=bid for update;
   perform carekin.require(carekin.family_owned(b.family_id) and b.status in ('requested','confirmed') and b.scheduled_at>now(),'Only your upcoming visits can be rescheduled.');
   perform carekin.assert_slot(b.provider_id,(args->>2)::timestamptz,b.duration_hours);
   update carekin.bookings set scheduled_at=(args->>2)::timestamptz,ends_at=(args->>2)::timestamptz+duration_hours*interval '1 hour',status='requested',updated_at=now() where id=bid returning * into b;
   update carekin.visits set phase='scheduled',arrival_pin=null where booking_id=bid;
   perform carekin.notify((select user_id from carekin.providers where id=b.provider_id),'booking_confirmed','A visit was rescheduled. Please review the new time.'); return to_jsonb(b);$o$,
       $n$  elsif operation='workspace.rescheduleBooking' then
   bid:=(args->>1)::uuid; select * into b from carekin.bookings where id=bid for update;
   perform carekin.require(carekin.family_owned(b.family_id) and b.status in ('requested','confirmed') and b.scheduled_at>now() and b.pending_scheduled_at is null,'Only your upcoming visits can be rescheduled.');
   perform carekin.assert_slot(b.provider_id,(args->>2)::timestamptz,b.duration_hours);
   perform carekin.require(not exists(select 1 from carekin.service_requests sr join carekin.providers pp on pp.id=b.provider_id where sr.booking_id=bid and carekin.km_between(pp.latitude,pp.longitude,sr.latitude,sr.longitude)*1000>10000),'The assigned caretaker is outside the 10 km service area for this visit.');
   update carekin.bookings set pending_scheduled_at=(args->>2)::timestamptz,updated_at=now() where id=bid returning * into b;
   perform carekin.notify((select user_id from carekin.providers where id=b.provider_id),'booking_confirmed','The family proposed a new visit time. Please review it.'); return to_jsonb(b);$n$],
 -- 7. Provider actions: apply/clear pending time proposals, allow a confirmed
 --    provider to cancel, and notify the family (not the provider).
 array[$o$  elsif operation='workspace.performBookingAction' then
   bid:=(args->>1)::uuid; target:=args->>2; select * into b from carekin.bookings where id=bid for update;
   perform carekin.require(carekin.provider_owned(b.provider_id) or carekin.is_admin(),'Booking unavailable.');
   perform carekin.require(target in ('accept','decline','cancel'),'Use Active Care to start or complete the visit.');
   perform carekin.require((target in ('accept','decline') and b.status='requested') or (target='cancel' and carekin.is_admin() and b.status in ('requested','confirmed')),'This action is not available.');
   if target='accept' then
    perform carekin.require(exists(select 1 from carekin.providers where id=b.provider_id and verification_status='approved'),'Provider approval required.');
    perform carekin.require((select value='true'::jsonb from carekin.settings where key='development_bookings') or exists(select 1 from carekin.payments where booking_id=bid and status='captured'),'Payment required before confirmation.');
   end if;
   update carekin.bookings set status=case when target='accept' then 'confirmed' else 'cancelled' end,updated_at=now() where id=bid returning * into b;
   if b.status='cancelled' then update carekin.visits set phase='interrupted' where booking_id=bid; end if;
   perform carekin.notify((select user_id from carekin.providers where id=b.provider_id),case when b.status='confirmed' then 'booking_confirmed' else 'booking_cancelled' end,'Your visit request was '||b.status||'.'); return to_jsonb(b);$o$,
       $n$  elsif operation='workspace.performBookingAction' then
   bid:=(args->>1)::uuid; target:=args->>2; select * into b from carekin.bookings where id=bid for update;
   perform carekin.require(carekin.provider_owned(b.provider_id) or carekin.is_admin(),'Booking unavailable.');
   perform carekin.require(target in ('accept','decline','cancel'),'Use Active Care to start or complete the visit.');
   if b.status='confirmed' and b.pending_scheduled_at is not null and target in ('accept','decline') then
    if target='accept' then
     perform carekin.assert_slot(b.provider_id,b.pending_scheduled_at,b.duration_hours);
     update carekin.bookings set scheduled_at=b.pending_scheduled_at,ends_at=b.pending_scheduled_at+duration_hours*interval '1 hour',pending_scheduled_at=null,updated_at=now() where id=bid returning * into b;
     update carekin.visits set phase='scheduled',arrival_pin=null where booking_id=bid;
     perform carekin.notify((select user_id from carekin.families where id=b.family_id),'booking_confirmed','Your new visit time was confirmed.');
    else
     update carekin.bookings set pending_scheduled_at=null,updated_at=now() where id=bid returning * into b;
     perform carekin.notify((select user_id from carekin.families where id=b.family_id),'booking_cancelled','The caretaker declined the new time. Your original visit time stands.');
    end if;
    return to_jsonb(b);
   end if;
   perform carekin.require((target in ('accept','decline') and b.status='requested') or (target='cancel' and (carekin.is_admin() or carekin.provider_owned(b.provider_id)) and b.status in ('requested','confirmed')),'This action is not available.');
   if target='accept' then
    perform carekin.require(exists(select 1 from carekin.providers where id=b.provider_id and verification_status='approved'),'Provider approval required.');
    perform carekin.require((select value='true'::jsonb from carekin.settings where key='development_bookings') or exists(select 1 from carekin.payments where booking_id=bid and status='captured'),'Payment required before confirmation.');
   end if;
   update carekin.bookings set status=case when target='accept' then 'confirmed' else 'cancelled' end,updated_at=now() where id=bid returning * into b;
   if b.status='cancelled' then update carekin.visits set phase='interrupted' where booking_id=bid; end if;
   perform carekin.notify((select user_id from carekin.families where id=b.family_id),case when b.status='confirmed' then 'booking_confirmed' else 'booking_cancelled' end,case when target='cancel' then 'Your caretaker can no longer make this visit. Request the service again to find a new caretaker.' else 'Your visit request was '||b.status||'.' end); return to_jsonb(b);$n$]
 ];
 i int;
begin
 for i in 1..array_length(patches,1) loop
  if position(patches[i][2] in definition)>0 then continue; end if;
  if position(patches[i][1] in definition)=0 then raise exception 'Unexpected carekin_api_v1 definition — patch % not applied',i; end if;
  definition:=replace(definition,patches[i][1],patches[i][2]);
 end loop;
 execute definition;
end $$;

-- Care-context patch: the provider identity (and the visit address, now
-- sourced from the matched request) follow the same assignment gate.
do $$
declare
 definition text:=pg_get_functiondef('carekin.care_api(text,jsonb)'::regprocedure);
 patches text[][]:=array[
 array[$o$   'provider',jsonb_build_object('name',p.name,'type',p.type,'approved',p.verification_status='approved'),$o$,
       $n$   'provider',case when role_name='provider' or carekin.is_admin() or b.status in ('confirmed','in_progress','completed','disputed') then jsonb_build_object('name',p.name,'type',p.type,'approved',p.verification_status='approved') else jsonb_build_object('name','Awaiting caretaker assignment','type',p.type,'approved',false) end,$n$],
 array[$o$then f.address end$o$,
       $n$then coalesce((select sr.address from carekin.service_requests sr where sr.booking_id=bid),f.address) end$n$],
 array[$o$'recipientName',split_part(r.name,' ',1)$o$,
       $n$'recipientName',split_part(split_part(r.name,',',1),' ',1)$n$]
 ];
 i int;
begin
 for i in 1..array_length(patches,1) loop
  if position(patches[i][2] in definition)>0 then continue; end if;
  if position(patches[i][1] in definition)=0 then raise exception 'Unexpected care_api definition — patch % not applied',i; end if;
  definition:=replace(definition,patches[i][1],patches[i][2]);
 end loop;
 execute definition;
end $$;

-- ── Router update: dispatch matching ops before the v1 fallback ─────────
create or replace function public.carekin_api(operation text, args jsonb default '[]') returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if operation in ('payments.simulatePayment','bookings.linkBookingToSubscription','payouts.ensurePayoutForCompletedBooking','payouts.backfillPayoutsFromCompletedBookings','payouts.simulatePayoutRun') then
  return carekin.extra_api(operation,args);
 end if;
 if operation in ('services.getQuote','requests.create','requests.listForFamily','requests.getForFamily','requests.update','requests.withdraw','offers.listForProvider','offers.getForProvider','offers.accept','offers.decline','bookings.getAssignedProvider') then
  return carekin.matching_api(operation,args);
 end if;
 return public.carekin_api_v1(operation,args);
end;
$$;

revoke all on function public.carekin_api(text,jsonb) from public;
grant execute on function public.carekin_api(text,jsonb) to anon,authenticated;
commit;
