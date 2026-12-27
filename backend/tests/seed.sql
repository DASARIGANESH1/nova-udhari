-- Local fictional records only. No credentials or routable mobile numbers.
do $$
declare
  ids uuid[]; org uuid; actor uuid; c uuid; batch uuid;
  names text[]:=array['Nisha Patil','Arjun Rao','Maya Shah','Vikram Jain','Neel Desai','Divya Mehta'];
  stores text[]:=array['Saanvi Electricals','Lotus Light House','Veda Switchgear','Shakti Traders','Nila Power Systems','Orbit Cables',
    'Aster Tools','Gokul Hardware','Varun Metal Works','Bright Bolt Supply','Delta Fasteners','Amar Industries'];
begin
  select array_agg(('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid order by i) into ids from generate_series(1,16) i;
  insert into public.organisations(id,name,business_name) values
    (ids[1],'Aaroh Electricals','Aaroh Electricals'), (ids[2],'Kaveri Hardware','Kaveri Hardware');
  for i in 11..16 loop
    insert into auth.users(id) values(ids[i]);
    insert into public.profiles(id,organisation_id,name,role,active) values
      (ids[i], case when i=15 then null when i in(12,14) then ids[2] else ids[1] end,names[i-10],
       case when i=15 then 'admin' when i in(13,14) then 'owner' else 'staff' end,i<>16);
  end loop;
  for i in 1..2 loop
    org:=ids[i]; actor:=ids[10+i];
    insert into public.imports(organisation_id,file_name,user_id,report_date,rows_total,rows_ok,rows_rejected,status,completed_at)
      values(org,'example.xlsx',actor,current_date,6,6,0,'completed',now()) returning id into batch;
    for j in 1..6 loop
      insert into public.customers(organisation_id,name) values(org,stores[(i-1)*6+j]) returning id into c;
      insert into public.invoices(organisation_id,customer_id,number,invoice_date,due_date,pending_paise,last_import_id)
        values(org,c,'INV-'||i||'00'||j,current_date-30-(7-j)*5,current_date-(7-j)*5,
          (array[48250,36200,18800,14650,9250,4600])[j]*100*i,batch);
      if j=2 or j=3 or j=4 then
        update public.customers set mobile='91000000000'||j,language=case when j=3 then 'hi' when j=4 then 'mr' else 'en' end where id=c;
        insert into public.mobile_consents(organisation_id,customer_id,mobile,consent_date,consent_source,recorded_by)
        values(org,c,'91000000000'||j,current_date,'Example permission',actor);
      end if;
      if j=1 then
        update public.customers set mobile='910000000001' where id=c;
        insert into public.customer_aliases(organisation_id,customer_id,alias_name,approved_by) values(org,c,'Example Store '||i,actor);
        insert into public.mobile_consents(organisation_id,customer_id,mobile,consent_date,consent_source,recorded_by)
          values(org,c,'910000000001',current_date,'invented',actor);
        insert into public.stopped_numbers(organisation_id,mobile,source,recorded_by) values(org,'910000000001','invented',actor);
        insert into public.activities(organisation_id,customer_id,user_id,type,note) values(org,c,actor,'called','Follow up next week');
      end if;
    end loop;
    insert into public.templates(organisation_id,language,body) values(org,'en','Namaste {customer}, this is a payment reminder from {business}. Total overdue: ₹{total}. {bill_list} Please tell us the payment date. If already paid, please share the reference. Reply STOP to stop these messages.');
    insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
      values(org,ids[15],'organisation_created','organisation',org);
  end loop;
end $$;
