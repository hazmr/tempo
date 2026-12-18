-- Exercise actual policies and RPC grants as both roles. All writes roll back.
begin;
select id as employee from profiles where name='Maya Hassan' \gset
select id as admin from profiles where role='admin' limit 1 \gset
set local role authenticated;
set local request.jwt.claims = '{}';
select set_config('request.jwt.claims',json_build_object('sub',:'employee','app_metadata',json_build_object('tempo_role','admin'))::text,true);
do $$
declare entry uuid;
begin
 assert not is_manager(), 'claim must also match live role';
 assert (select count(*)=1 from profiles);
 assert not exists(select from time_entries where user_id<>auth.uid());
 begin
  update profiles set role='admin' where id=auth.uid();
  raise exception 'role escalation was allowed';
 exception when insufficient_privilege then null; end;
 perform attendance('clock-in');
 select id into strict entry from time_entries where clock_out is null;
 perform attendance('start-break',entry);
 perform attendance('end-break',(select id from breaks where end_at is null));
 perform attendance('clock-out');
 assert (select clock_out is not null and shift_id is not null from time_entries where id=entry);
end $$;
select set_config('request.jwt.claims',json_build_object('sub',:'admin','app_metadata',json_build_object('tempo_role','admin'))::text,true);
do $$
declare entry uuid;
begin
 assert is_manager();
 assert (select count(*)>=7 from profiles);
 select id into entry from time_entries where status='pending' and clock_out is not null limit 1;
 perform attendance('approve',entry);
 assert (select status='approved' from time_entries where id=entry);
end $$;
reset role;
-- Isolate reminder claims from the rest of the development dataset.
update profiles set notifications=(id=:'employee');
insert into devices values('ExpoPushToken[test-device]',:'employee');
update shifts set cancelled=true where user_id=:'employee';
insert into shifts(user_id,planned_start,planned_end,location)
 values(:'employee',now()+interval '5 min',now()+interval '8 hours','Office');
do $$
begin
 assert (select count(*)=1 from claim_reminders());
 assert (select count(*)=0 from claim_reminders());
end $$;
update profiles set notifications=(id=:'admin');
update devices set user_id=:'admin' where token='ExpoPushToken[test-device]';
insert into time_entries(user_id,clock_in) values (:'admin',now()-interval '355 minutes')
 returning id as running \gset
set local role service_role;
do $$
begin
 assert (select title='Break coming up' from claim_reminders());
 assert (select count(*)=0 from claim_reminders());
end $$;
reset role;
update time_entries set clock_in=now()-interval '360 minutes' where id=:'running';
set local role service_role;
do $$
begin
 assert (select title='Break due' from claim_reminders());
 assert (select count(*)=0 from claim_reminders());
end $$;
rollback;
