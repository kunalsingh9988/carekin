-- ──────────────────────────────────────────────────────────────────────────
-- Release 010 — location coverage probe for the request wizard
--
-- Apply AFTER 009_service_requests.sql. Adds a public `services.checkCoverage`
-- op so the request wizard can tell the family whether service reaches their
-- pinned location before they invest more steps. It returns only a coarse
-- available/area pair — never provider positions or counts.
--
-- Building phase: `coverage_open_everywhere` ships 'true', so every location
-- answers available. At deployment the owner flips it to 'false' and fills
-- `coverage_areas_json` with entries like
--   [{"name":"Bengaluru","latitude":12.9716,"longitude":77.5946,"radius_km":40}]
-- ──────────────────────────────────────────────────────────────────────────
begin;

insert into carekin.settings(key,value) values('coverage_open_everywhere','true')
on conflict(key) do nothing;
insert into carekin.settings(key,value) values('coverage_areas_json','[]')
on conflict(key) do nothing;

-- New public op inside the matching gateway, placed before the auth gate
-- alongside services.getQuote.
do $$
declare
 definition text:=pg_get_functiondef('carekin.matching_api(text,jsonb)'::regprocedure);
 patches text[][]:=array[
  array[
   $o$ perform carekin.require(uid is not null,'Sign in to continue.');$o$,
   $n$ if operation='services.checkCoverage' then
    perform carekin.require((a->>'latitude')::float between -90 and 90 and (a->>'longitude')::float between -180 and 180,'Choose a location.');
    if coalesce((select value from carekin.settings where key='coverage_open_everywhere'),'false')='true' then
     return jsonb_build_object('available',true,'area',null);
    end if;
    return coalesce((
     select jsonb_build_object('available',true,'area',e->>'name')
      from jsonb_array_elements(coalesce((select value::jsonb from carekin.settings where key='coverage_areas_json'),'[]'::jsonb)) e
      where carekin.km_between((a->>'latitude')::float,(a->>'longitude')::float,(e->>'latitude')::float,(e->>'longitude')::float)<=coalesce((e->>'radius_km')::float,50)
      order by carekin.km_between((a->>'latitude')::float,(a->>'longitude')::float,(e->>'latitude')::float,(e->>'longitude')::float)
      limit 1), jsonb_build_object('available',false,'area',null));
   end if;

   perform carekin.require(uid is not null,'Sign in to continue.');$n$
  ]
 ];
 i int;
begin
 for i in 1..array_length(patches,1) loop
  if position(patches[i][2] in definition)>0 then continue; end if;
  if position(patches[i][1] in definition)=0 then raise exception 'Unexpected matching_api definition — patch % not applied',i; end if;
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
   $o$'services.getQuote','requests.create'$o$,
   $n$'services.getQuote','services.checkCoverage','requests.create'$n$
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
