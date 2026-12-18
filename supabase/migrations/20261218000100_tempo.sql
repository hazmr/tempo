create extension if not exists btree_gist with schema extensions;
set search_path = public, extensions;

create table profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 100),
 role text not null default 'employee' check(role in ('employee','admin','manager')),
 weekly_target_hours numeric(5,2) not null default 40 check(weekly_target_hours between 0 and 168),
 avatar_url text,
 notifications boolean not null default false
);
create table shifts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references profiles on delete cascade,
 planned_start timestamptz not null,
 planned_end timestamptz not null,
 location text not null check(length(trim(location)) between 1 and 200),
 cancelled boolean not null default false,
 check(planned_end>planned_start),
 exclude using gist (user_id with =,tstzrange(planned_start,planned_end,'[)') with &&) where (not cancelled)
);
create index shifts_by_date on shifts(planned_start,user_id);
create table time_entries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references profiles on delete cascade,
 shift_id uuid references shifts,
 clock_in timestamptz not null default now(),
 clock_out timestamptz,
 status text not null default 'pending' check(status in ('pending','approved','corrected')),
 corrected_by uuid references profiles,
 correction_note text,
 check(clock_out>clock_in),
 check(status='pending' or clock_out is not null),
 check(status<>'corrected' or (corrected_by is not null and length(trim(coalesce(correction_note,'')))>0)),
 exclude using gist (user_id with =, tstzrange(clock_in,clock_out,'[)') with &&)
);
create unique index one_active_entry on time_entries(user_id) where clock_out is null;
create index entries_by_date on time_entries(clock_in desc);
create index entries_by_employee on time_entries(user_id,clock_in desc);
create index entries_by_shift on time_entries(shift_id);
create index entries_by_editor on time_entries(corrected_by);
create table breaks (
 id uuid primary key default gen_random_uuid(),
 time_entry_id uuid not null references time_entries on delete cascade,
 start_at timestamptz not null default now(),
 end_at timestamptz,
 check(end_at>start_at),
 exclude using gist (time_entry_id with =,tstzrange(start_at,end_at,'[)') with &&)
);
create unique index one_active_break on breaks(time_entry_id) where end_at is null;
create index entry_breaks on breaks(time_entry_id);
create table break_rules (
 id uuid primary key default gen_random_uuid(),
 min_work_minutes int unique not null check(min_work_minutes>0),
 required_break_minutes int not null check(required_break_minutes>0)
);
insert into break_rules(min_work_minutes,required_break_minutes) values(360,30);
create table devices (
 token text primary key check(length(token) between 16 and 256),
 user_id uuid not null references profiles on delete cascade
);
create index user_devices on devices(user_id);
create table reminder_log (
 event text not null, token text not null references devices on delete cascade,
 claimed_at timestamptz default now(), primary key(token,event)
);

create function public.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,name) values(new.id,
 left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),nullif(split_part(new.email,'@',1),''),'Employee'),100));
 return new;
end $$;
create trigger registration after insert on auth.users for each row execute function create_profile();

-- Only trusted database writes can change the role. The next token includes this claim.
create function public.sync_role() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}')||jsonb_build_object('tempo_role',new.role) where id=new.id;
 return new;
end $$;
create trigger role_claim after insert or update of role on profiles for each row execute function sync_role();

create function public.is_manager() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=auth.uid() and role in ('manager','admin')
 and role=auth.jwt()->'app_metadata'->>'tempo_role')
$$;

alter table profiles enable row level security;
alter table shifts enable row level security;
alter table time_entries enable row level security;
alter table breaks enable row level security;
alter table break_rules enable row level security;
alter table devices enable row level security;
alter table reminder_log enable row level security;
revoke all on profiles,shifts,time_entries,breaks,break_rules,devices,reminder_log from anon,authenticated,public;
grant select on profiles,shifts,time_entries,breaks,break_rules,devices to authenticated;
grant update(avatar_url,notifications) on profiles to authenticated;
grant insert,update on shifts to authenticated;
grant insert,update,delete on devices to authenticated;
create policy read_profile on profiles for select to authenticated using(id=(select auth.uid()) or (select is_manager()));
create policy preferences on profiles for update to authenticated using(id=(select auth.uid()));
create policy read_shift on shifts for select to authenticated using(user_id=(select auth.uid()) or (select is_manager()));
create policy plan on shifts for insert to authenticated with check((select is_manager()));
create policy replan on shifts for update to authenticated using((select is_manager()));
create policy read_time on time_entries for select to authenticated using(user_id=(select auth.uid()) or (select is_manager()));
create policy read_break on breaks for select to authenticated using(exists(select from time_entries where id=time_entry_id));
create policy read_rules on break_rules for select to authenticated using(true);
create policy own_devices on devices for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create function public.attendance(action text,target uuid default null,started timestamptz default null,
 ended timestamptz default null,note text default null) returns void
 language plpgsql security definer set search_path=public,pg_temp set timezone='UTC' as $$
declare
 actor uuid:=auth.uid();
 entry time_entries%rowtype;
 tick timestamptz;
 planned uuid;
begin
 if actor is null then raise exception 'Login required'; end if;
 if action in ('correct','approve') then
  if not is_manager() then raise exception 'Manager access required'; end if;
  select * into entry from time_entries where id=target for update;
  if not found or entry.clock_out is null then raise exception 'Select a completed time entry'; end if;
  if action='approve' then
   update time_entries set status='approved' where id=target;
  else
   if coalesce(note,'') !~ '[^[:space:]]' then raise exception 'A correction note is required'; end if;
   if started is null or ended is null or started>=ended or ended>clock_timestamp() or not isfinite(started) then
    raise exception 'Invalid correction times';
   end if;
   if exists(select from breaks where time_entry_id=target and (start_at<started or end_at>ended or end_at is null)) then
    raise exception 'Correction would exclude a recorded break';
   end if;
   update time_entries set clock_in=started, clock_out=ended, status='corrected', corrected_by=actor, correction_note=trim(note) where id=target;
  end if;
  return;
 end if;
 -- Serialize all employee actions, even when there is no open row to lock.
 perform 1 from profiles where id=actor for update;
 select * into entry from time_entries where user_id=actor and clock_out is null for update;
 tick:=clock_timestamp();
 if action='clock-in' then
  if entry.id is not null then raise exception 'Already clocked in'; end if;
  select id into planned from shifts where user_id=actor and not cancelled and
   (planned_start::date=tick::date or (planned_start<=tick and planned_end>tick))
   order by (planned_start<=tick and planned_end>tick) desc,abs(extract(epoch from planned_start-tick)) limit 1;
  insert into time_entries(user_id,shift_id,clock_in) values(actor,planned,tick);
 elsif entry.id is null then raise exception 'No active time entry';
 elsif action='clock-out' then
  if exists(select from breaks where time_entry_id=entry.id and end_at is null) then raise exception 'End your break before clocking out'; end if;
  update time_entries set clock_out=tick where id=entry.id;
 elsif action='start-break' then
  if target is distinct from entry.id then raise exception 'Select your active entry'; end if;
  if exists(select from breaks where time_entry_id=entry.id and end_at is null) then raise exception 'Break already active'; end if;
  insert into breaks(time_entry_id,start_at) values(entry.id,tick);
 elsif action='end-break' then
  update breaks set end_at=tick where id=target and time_entry_id=entry.id and end_at is null;
  if not found then raise exception 'No matching active break'; end if;
 else raise exception 'Unknown attendance action';
 end if;
end $$;
revoke execute on function attendance from public,anon;
grant execute on function attendance to authenticated;
create function public.claim_reminders() returns table(token text,title text,body text)
language sql security definer set search_path='' as $$
 with events as (
  select s.user_id,'shift:'||s.id||':'||extract(epoch from s.planned_start) as event,
   'Upcoming shift' as title,'Your shift at '||s.location||' starts at '||to_char(s.planned_start at time zone 'UTC','HH24:MI')||' UTC.' as body
  from public.shifts s where not s.cancelled and s.planned_start>now() and s.planned_start<=now()+interval '15 minutes'
   and not exists(select from public.time_entries e where e.shift_id=s.id)
  union all
  select e.user_id,'break:'||e.id||':'||r.id||':'||(due.at_time<=now())::text,
   case when due.at_time<=now() then 'Break due' else 'Break coming up' end,
   'Your shift requires '||r.required_break_minutes||' minutes of break time.'
  from public.time_entries e cross join public.break_rules r
  cross join lateral (select e.clock_in+make_interval(mins=>r.min_work_minutes) as at_time) due
  where e.clock_out is null and due.at_time<=now()+interval '10 minutes'
  and not exists(select from public.breaks b where b.time_entry_id=e.id and b.end_at is null)
  and coalesce((select sum(b.end_at-b.start_at) from public.breaks b where b.time_entry_id=e.id),interval '0') < make_interval(mins=>r.required_break_minutes)
 ), pending as (
  select d.token,e.event,e.title,e.body from events e join public.devices d using(user_id)
  join public.profiles p on p.id=e.user_id and p.notifications
 ), claimed as (
  insert into public.reminder_log(event,token) select p.event,p.token from pending p
  on conflict do nothing returning event,token
 )
 select p.token,p.title,p.body from pending p join claimed using(event,token)
$$;
revoke execute on function claim_reminders from public,anon,authenticated;
grant execute on function claim_reminders to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',true,3145728,array['image/jpeg']),
 ('reports','reports',false,20971520,array['text/csv']);
create policy avatar_upload on storage.objects for insert to authenticated
 with check(bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy avatar_read on storage.objects for select to authenticated using(bucket_id='avatars');
create policy avatar_update on storage.objects for update to authenticated
 using(bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy report_upload on storage.objects for insert to authenticated
 with check(bucket_id='reports' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.is_manager()));
create policy report_read on storage.objects for select to authenticated
 using(bucket_id='reports' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.is_manager()));
alter publication supabase_realtime add table public.profiles,public.shifts,public.time_entries,public.breaks;
reset search_path;
