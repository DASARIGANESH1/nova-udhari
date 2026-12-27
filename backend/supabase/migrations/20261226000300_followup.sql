alter table public.activities drop constraint activities_type_check;
alter table public.activities add constraint activities_type_check check(type in (
 'opened','opened_undo','promised','paid_as_reported','disputed','no_reply','called',
 'stop_messaging','paid_confirmed','kept_open','dispute_resolved'));
create unique index activity_single_undo on public.activities(related_activity_id) where type='opened_undo';

create function public.nova_template(lang text) returns text language sql immutable as $$
 select case lang
 when 'mr' then 'नमस्कार {customer}, {business} कडून पेमेंटची आठवण. एकूण थकबाकी: ₹{total}. {bill_list} कृपया पेमेंटची तारीख कळवा. पेमेंट झाले असल्यास संदर्भ क्रमांक पाठवा. संदेश नको असतील तर STOP पाठवा.'
 when 'hi' then 'नमस्ते {customer}, {business} की ओर से भुगतान का स्मरण। कुल बकाया: ₹{total}। {bill_list} कृपया भुगतान की तारीख बताएं। भुगतान हो चुका हो तो संदर्भ संख्या भेजें। संदेश बंद करने के लिए STOP भेजें।'
 else 'Namaste {customer}, this is a payment reminder from {business}. Total overdue: ₹{total}. {bill_list} Please tell us the payment date. If already paid, please share the reference. Reply STOP to stop these messages.' end
$$;

-- Each bill consumes the credit left after older bills. Stable ordering breaks
-- date ties. All paise below are derived values, never updates to the ledger.
create function nova_private.balance_rows(o uuid, day_ist date)
returns table(cid uuid, bill uuid, num text, due date, days int, net numeric, credit numeric, gross numeric, disputed numeric)
language sql stable set search_path='' as $$
 with base as (
   select i.*,
    case when status='open' and not dispute_open and due_date < day_ist then greatest(pending_paise,0) else 0 end amount,
    case when status='open' and not dispute_open then -least(pending_paise::numeric,0) else 0 end cr
   from public.invoices i where organisation_id=o
 ), balances as (
   select *,sum(cr) over(partition by customer_id) pool,
     sum(amount) over(partition by customer_id order by due_date,number,id rows unbounded preceding) cumulative
   from base
 )
 select customer_id,id,number,due_date,greatest(0,day_ist-due_date),
    least(amount,greatest(0,cumulative-pool)),cr,amount,
    case when dispute_open and status<>'paid_confirmed' then greatest(pending_paise,0) else 0 end
 from balances
$$;
revoke all on function nova_private.balance_rows(uuid,date) from public,anon,authenticated;

create function public.nova_today() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 o uuid:=nova_private.current_org();
 d date:=(now() at time zone 'Asia/Kolkata')::date;
 result jsonb;
begin
 if o is null then raise insufficient_privilege; end if;
 with balances as (
   select cid,sum(net) net,max(days) filter(where net>0) oldest,sum(credit) credit,
     greatest(sum(credit)-sum(gross),0) residual,sum(disputed) disputed,
     array[sum(case when days between 1 and 30 then net else 0 end),
       sum(case when days between 31 and 60 then net else 0 end),
       sum(case when days between 61 and 90 then net else 0 end),
       sum(case when days>90 then net else 0 end)] ageing
   from nova_private.balance_rows(o,d) group by cid
 ), events as (
   select a.*,
      max(created_at) filter(where type in ('promised','paid_as_reported','disputed','called'))
        over(partition by customer_id) last_response
   from public.activities a where organisation_id=o
 ), latest as (
   select e.customer_id,
     (array_agg(e.type order by e.created_at desc,e.id desc))[1] last_action,
     (array_agg(e.promised_date order by e.created_at desc,e.id desc) filter(where e.type='promised'))[1] promise_date,
     (array_agg(e.promised_paise order by e.created_at desc,e.id desc) filter(where e.type='promised'))[1] promised,
     count(*) filter(where e.type='opened' and u.id is null and (e.last_response is null or e.created_at>e.last_response)) opens,
     (array_agg(e.id order by e.created_at desc) filter(where e.type='opened' and u.id is null
       and (e.created_at at time zone 'Asia/Kolkata')::date=d))[1] opened_id
   from events e left join events u on u.related_activity_id=e.id and u.type='opened_undo'
   group by e.customer_id
 ), raw as (
   select c.id,c.name,c.mobile,c.language,s.id is not null stopped,m.id is not null consent,
     coalesce(b.net,0) net,coalesce(b.oldest,0) oldest,coalesce(b.credit,0) credit,
     coalesce(b.ageing,array[0,0,0,0]::numeric[]) ageing,
     coalesce(b.residual,0) residual,coalesce(b.disputed,0) disputed,
     coalesce(l.opens,0) opens,l.last_action,l.opened_id,
     case when b.net>0 then l.promise_date end promise_date,
     case when b.net>0 then coalesce(l.promised,0) else 0 end promised,
     coalesce(l.promise_date<d and b.net>0,false) broken,
     coalesce(b.net>0 and (l.promise_date is null or l.promise_date<=d) and l.opened_id is null,false) today,
     array_remove(array[
       case when b.oldest>org.call_overdue_days then 'Overdue limit' end,
       case when b.disputed>0 then 'Dispute' end,
       case when m.id is null then 'No consent' end,
       case when s.id is not null then 'STOP' end,
       case when l.opens>=org.call_open_count then 'No response' end
     ],null) calls,
     case when c.mobile is null then 'No mobile number' when s.id is not null then 'STOP recorded'
       when m.id is null then 'Consent required' when coalesce(b.net,0)<=0 then 'No eligible overdue bills'
       when l.opened_id is not null then 'Already opened today'
       when l.promise_date>d then 'Waiting for promised date' end blocked
   from public.customers c join public.organisations org on org.id=c.organisation_id
   left join balances b on b.cid=c.id left join latest l on l.customer_id=c.id
   left join public.mobile_consents m on m.organisation_id=o and m.customer_id=c.id and m.mobile=c.mobile and m.consent_date<=d
   left join public.stopped_numbers s on s.organisation_id=o and s.mobile=c.mobile
   where c.organisation_id=o
 )
 select coalesce(jsonb_agg(to_jsonb(r) order by broken desc,oldest desc,net desc,name,id),'[]'::jsonb)
 into result from raw r;
 return result;
end $$;

create function public.nova_followup(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 o uuid:=nova_private.current_org();
 d date:=(now() at time zone 'Asia/Kolkata')::date;
 cid_arg uuid:=(p->>'id')::uuid;
 act text:=p->>'action';
 why text:=nullif(btrim(p->>'note'),'');
 summary jsonb;
 amount bigint;
 phone text;
 company text;
 response text;
 lines text;
 oldest date;
 n int;
 event_id uuid;
 invoice uuid;
 promise date;
 paise bigint;
 related uuid;
begin
 if o is null or o is distinct from (p->>'org')::uuid then raise insufficient_privilege; end if;
 select business_name into company from public.organisations where id=o for update;
 select x into summary from jsonb_array_elements(public.nova_today()) x where (x->>'id')::uuid=cid_arg;
 if summary is null then raise insufficient_privilege; end if;
 amount:=(summary->>'net')::bigint;
 phone:=summary->>'mobile';
 if length(why)>500 then raise exception 'Note too long'; end if;
 if act in ('preview','copy','opened') then
   if summary->>'blocked' is not null then raise exception 'Reminder unavailable'; end if;
   select string_agg(num||' — ₹'||(net/100)::numeric(20,2)::text||' — '||to_char(due,'DD Mon YYYY'), E'\n' order by rn)
     filter(where rn<=5),min(due),count(*) into lines,oldest,n
   from (select *,row_number() over(order by due,num,bill) rn
     from nova_private.balance_rows(o,d) where cid=cid_arg and net>0) eligible;
   if n=0 then raise exception 'No eligible invoices'; end if;
   if n>5 then lines:=lines||E'\n+'||(n-5)||case summary->>'language' when 'hi' then ' और' when 'mr' then ' आणखी' else ' more' end; end if;
   if (summary->>'credit')::numeric>0 then
     lines:=lines||E'\n'||case summary->>'language' when 'hi' then 'समायोजित क्रेडिट' when 'mr' then 'वजा केलेले क्रेडिट' else 'Credit already applied' end||' ₹'||((summary->>'credit')::numeric/100)::numeric(20,2)::text;
   end if;
   select body into response from public.templates where organisation_id=o and language=summary->>'language';
   response:=coalesce(response,public.nova_template(summary->>'language'));
   -- Expand each original token exactly once. Names and bill numbers are literal.
   select string_agg(case token when '{business}' then company when '{customer}' then summary->>'name'
     when '{total}' then (amount::numeric/100)::numeric(20,2)::text
     when '{oldest_due_date}' then to_char(oldest,'DD Mon YYYY') when '{bill_list}' then E'\n'||lines||E'\n'
     else token end,'' order by idx) into response
   from regexp_split_to_table(response,'(?=[{])|(?<=[}])') with ordinality t(token,idx);
   if act='opened' then
     insert into public.activities(organisation_id,customer_id,user_id,type)
       values(o,cid_arg,auth.uid(),act) returning id into event_id;
   end if;
   return jsonb_build_object('message',response,'mobile',phone,'opened_id',event_id);
 elsif act='promised' then
   promise:=(p->>'promised_date')::date;
   paise:=coalesce((p->>'promised_paise')::bigint,amount);
   if promise is null or not isfinite(promise) or promise<d or paise<=0 or paise>amount then raise exception 'Invalid promise'; end if;
 elsif act in ('disputed','paid_as_reported','resolve') then
   invoice:=(p->>'invoice_id')::uuid;
   if act='disputed' and why is null then raise exception 'Provide a dispute reason'; end if;
   update public.invoices set
     status=case when act='resolve' then case when status='to_verify' then 'to_verify' else 'open' end
       when act='disputed' then 'disputed' else 'paid_reported' end,
     dispute_open=(act='disputed'),dispute_note=case when act='disputed' then why else dispute_note end,
     updated_at=now()
   where organisation_id=o and customer_id=cid_arg and id=invoice and pending_paise>0
    and ((act='resolve' and dispute_open and status in ('disputed','to_verify'))
      or (act<>'resolve' and status='open' and not dispute_open));
   if not found then raise exception 'Bill unavailable'; end if;
   if act='resolve' then act:='dispute_resolved'; end if;
 elsif act='stop_messaging' then
   if phone is null or phone is distinct from p->>'mobile' then raise exception 'Check the number again'; end if;
   insert into public.stopped_numbers(organisation_id,mobile,recorded_by,source)
     values(o,phone,auth.uid(),'Manual STOP') on conflict do nothing;
 elsif act='opened_undo' then
   related:=(p->>'related_activity_id')::uuid;
   if related is null or related is distinct from (summary->>'opened_id')::uuid or not exists (
     select from public.activities where id=related and user_id=auth.uid() and organisation_id=o and customer_id=cid_arg)
     then raise exception 'Opening cannot be undone'; end if;
 elsif act='called' then
   if why is null then raise exception 'Provide a call note'; end if;
 elsif act is distinct from 'no_reply' then raise exception 'Unknown outcome'; end if;
 insert into public.activities(organisation_id,customer_id,user_id,type,invoice_id,note,promised_date,promised_paise,related_activity_id)
 values(o,cid_arg,auth.uid(),act,invoice,why,promise,paise,related);
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.nova_template(text),public.nova_followup(jsonb),public.nova_today() from public,anon;
grant execute on function public.nova_template(text),public.nova_followup(jsonb),public.nova_today() to authenticated;
