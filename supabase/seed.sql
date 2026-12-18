-- Run explicitly via seed.sh against an empty development project.
set local timezone='UTC';
do $$
declare
 names text[]:=array['Maya Hassan','Omar Ali','Nour Ibrahim','Yara Samir','Adam Farid','Laila Mansour','Karim Nabil'];
 employee uuid;
 email_address text;
 planned timestamptz;
 shift uuid;
 entry uuid;
 arrived timestamptz;
 reviewer uuid;
 secret text:=current_setting('tempo.demo_password');
begin
 if length(secret)<12 then raise exception 'Use a demo password of 12 or more characters'; end if;
 for i in reverse 7..1 loop
  employee:=gen_random_uuid();
  email_address:=(case i when 7 then 'admin' when 6 then 'manager' else lower(split_part(names[i],' ',1)) end)||'@tempo.example';
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
   raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
  values ('00000000-0000-0000-0000-000000000000',employee,'authenticated','authenticated',email_address,
   extensions.crypt(secret,extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}',
   jsonb_build_object('name',names[i]),now(),now(),'','','','');
  insert into auth.identities(provider_id,user_id,identity_data,provider,created_at,updated_at)
   values(employee::text,employee,jsonb_build_object('sub',employee,'email',email_address,'email_verified',true),'email',now(),now());
  if i>5 then
   update public.profiles set role=case i when 7 then 'admin' else 'manager' end where id=employee;
   if i=7 then reviewer:=employee; end if;
   continue;
  end if;
  for d in -14..7 loop
   if d<>0 and extract(isodow from current_date+d)>5 then continue; end if;
   planned:=(current_date+d)+time '08:00'+make_interval(hours=>i%3);
   insert into public.shifts(user_id,planned_start,planned_end,location)
    values(employee,planned,planned+interval '8 hours 30 minutes',case when i%2=0 then 'Maadi' else 'Cairo HQ' end)
    returning id into shift;
   if d>=0 then continue; end if;
   arrived:=planned+make_interval(mins=>case when (i-d)%3=0 then 12 else 0 end);
   insert into public.time_entries(user_id,shift_id,clock_in,clock_out,status,corrected_by,correction_note)
   values(employee,shift,arrived,planned+interval '8 hours 30 minutes'+make_interval(mins=>case when (i-d)%4=0 then 65 else 0 end),
    case when d>=-3 then 'pending' when (i-d)%5=0 then 'corrected' else 'approved' end,
    case when d < -3 and (i-d)%5=0 then reviewer end,
    case when d < -3 and (i-d)%5=0 then 'Confirmed departure with shift lead' end)
   returning id into entry;
   insert into public.breaks(time_entry_id,start_at,end_at)
    values(entry,arrived+interval '4 hours',arrived+interval '4 hours 30 minutes');
  end loop;
 end loop;
end $$;
