-- ──────────────────────────────────────────────────────────────────────────
-- Release 011 — complete admin dashboard ops
--
-- Apply AFTER 010_coverage_check.sql. Gives the admin console read access to
-- the service-request funnel (requests + per-request offer tallies) and
-- read/write access to the platform settings that used to be SQL-only.
-- All ops are admin-gated inside carekin.extra_api.
-- ──────────────────────────────────────────────────────────────────────────
begin;

do $$
declare
 definition text:=pg_get_functiondef('carekin.extra_api(text,jsonb)'::regprocedure);
 patches text[][]:=array[
  -- Declarations for the new ops.
  array[
   $o$ bid uuid; b carekin.bookings; result jsonb; commission int;$o$,
   $n$ bid uuid; b carekin.bookings; result jsonb; commission int; target text; sv text;$n$
  ],
  -- New ops appended before the terminal raise.
  array[
   $o$ raise exception 'This feature is not enabled yet: %',operation using errcode='P0001';$o$,
   $n$ elsif operation='admin.listServiceRequests' then
  -- Funnel health: every request with offer tallies and the confirmed
  -- booking link. Household precision stays behind request_area.
  perform carekin.require(carekin.is_admin(),'Admin access required.');
  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc),'[]') into result from (
   select sr.id, sr.service, sr.status, carekin.request_area(sr.address) as area,
          coalesce(f.name,'Family') as family_name,
          sr.scheduled_at, sr.duration_hours, sr.amount_paise, sr.booking_id,
          sr.expires_at, sr.created_at,
          (select count(*)::int from carekin.service_offers o where o.request_id=sr.id and o.status='open') as offers_open,
          (select count(*)::int from carekin.service_offers o where o.request_id=sr.id and o.status='accepted') as offers_accepted,
          (select count(*)::int from carekin.service_offers o where o.request_id=sr.id and o.status='declined') as offers_declined,
          (select count(*)::int from carekin.service_offers o where o.request_id=sr.id and o.status='closed') as offers_closed
    from carekin.service_requests sr left join carekin.families f on f.id=sr.family_id) t;
  return result;
 elsif operation='admin.listSettings' then
  perform carekin.require(carekin.is_admin(),'Admin access required.');
  select coalesce(jsonb_agg(jsonb_build_object('key',s.key,'value',s.value) order by s.key),'[]') into result from carekin.settings s;
  return result;
 elsif operation='admin.updateSetting' then
  -- Editable platform knobs. Allowlist + per-key validation so the console
  -- can never write an arbitrary or malformed settings row.
  perform carekin.require(carekin.is_admin(),'Admin access required.');
  target:=args->>0; sv:=args->>1;
  perform carekin.require(target in ('hourly_rate_paise','commission_percent','offer_window_seconds','coverage_open_everywhere','coverage_areas_json'),'Setting cannot be changed from here.');
  perform carekin.require(sv is not null,'Enter a value.');
  if target in ('hourly_rate_paise','commission_percent','offer_window_seconds') then
   perform carekin.require(sv ~ '^[0-9]+$','Enter a whole number.');
   perform carekin.require(sv::numeric between 0 and 10000000,'Value out of range.');
  elsif target='coverage_open_everywhere' then
   perform carekin.require(sv in ('true','false'),'Choose true or false.');
  elsif target='coverage_areas_json' then
   perform carekin.require(jsonb_typeof(coalesce(nullif(sv,''),'[]')::jsonb)='array','Enter a JSON array of coverage areas.');
   perform carekin.require(not exists(
    select 1 from jsonb_array_elements(sv::jsonb) e
    where e->>'name' is null or e->>'latitude' is null or e->>'longitude' is null),'Each area needs name, latitude and longitude.');
  end if;
  insert into carekin.settings(key,value) values(target,sv)
   on conflict(key) do update set value=excluded.value;
  select jsonb_build_object('key',s.key,'value',s.value) into result from carekin.settings s where s.key=target;
  return result;
 end if;
 raise exception 'This feature is not enabled yet: %',operation using errcode='P0001';$n$
  ]
 ];
 i int;
begin
 for i in 1..array_length(patches,1) loop
  if position(patches[i][2] in definition)>0 then continue; end if;
  if position(patches[i][1] in definition)=0 then raise exception 'Unexpected extra_api definition — patch % not applied',i; end if;
  definition:=replace(definition,patches[i][1],patches[i][2]);
 end loop;
 execute definition;
end $$;

-- Router allowlist.
do $$
declare
 definition text:=pg_get_functiondef('public.carekin_api(text,jsonb)'::regprocedure);
 patches text[][]:=array[
  array[
   $o$'payouts.ensurePayoutForCompletedBooking','payouts.backfillPayoutsFromCompletedBookings','payouts.simulatePayoutRun')$o$,
   $n$'payouts.ensurePayoutForCompletedBooking','payouts.backfillPayoutsFromCompletedBookings','payouts.simulatePayoutRun','admin.listServiceRequests','admin.listSettings','admin.updateSetting')$n$
  ]
 ];
 i int;
begin
 for i in 1..array_length(patches,1) loop
  if position(patches[i][2] in definition)>0 then continue; end if;
  if position(patches[i][1] in definition)=0 then raise exception 'Unexpected carekin_api definition — patch % not applied',i; end if;
  definition:=replace(definition,patches[i][1],patches[i][2]);
 end loop;
 execute definition;
end $$;

commit;
