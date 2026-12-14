\set ON_ERROR_STOP 0
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','s1@x'),('00000000-0000-0000-0000-00000000000b','s2@x'),('00000000-0000-0000-0000-00000000000c','p1@x'),('00000000-0000-0000-0000-00000000000d','p2@x');
update qz_profiles set role='setter', display_name='출제자1' where user_id='00000000-0000-0000-0000-00000000000a';
update qz_profiles set role='setter', display_name='출제자2' where user_id='00000000-0000-0000-0000-00000000000b';
update qz_profiles set role='player', display_name='응시자1' where user_id='00000000-0000-0000-0000-00000000000c';
update qz_profiles set role='player', display_name='응시자2' where user_id='00000000-0000-0000-0000-00000000000d';
-- as setter1
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select 'T1 direct table read (expect denied)'; select * from qz_questions;
select 'T2 role change (expect 막힘)'; select qz_set_my_role('player','x');
select 'T3 past start (expect 막힘)'; select qz_create_contest('t', now()-interval '1 hour', now()+interval '1 hour');
select 'T4 too short (expect 막힘)'; select qz_create_contest('t', now()+interval '1 hour', now()+interval '64 minutes');
select 'T5 create ok'; select qz_create_contest('대회A', now()+interval '10 minutes', now()+interval '1 hour') as cid \gset
select qz_save_source(:'cid', '서울은 한국의 수도이다. 한라산은 한국에서 가장 높은 산이다.');
select qz_add_question(:'cid','한국의 수도는?', array['서울','부산','대구','광주'],1,'','서울은 한국의 수도이다.','교과서') as q1 \gset
select qz_add_question(:'cid','한국에서 가장 높은 산은?', array['한라산','지리산','설악산','북한산'],1,'','한라산은 한국에서 가장 높은 산이다.','교과서') as q2 \gset
select qz_add_question(:'cid','근거없음', array['a','b','c','d'],1,'','없는 문장','교과서') as q3 \gset
select qz_add_question(:'cid','중복', array['a','a','c','d'],1,'','서울은 한국의 수도이다.','교과서') as q4 \gset
select qz_add_question(:'cid','출처없음', array['a','b','c','d'],1,'','서울은 한국의 수도이다.','') as q5 \gset
select 'T6 approve ok'; select qz_approve_question(:'q1');
select 'T7 superlative no criterion (막힘)'; select qz_approve_question(:'q2');
select 'T8 evidence not in source (막힘)'; select qz_approve_question(:'q3');
select 'T9 duplicate choices (막힘)'; select qz_approve_question(:'q4');
select 'T10 no source (막힘)'; select qz_approve_question(:'q5');
select qz_update_draft(:'q2','해발고도, 2024년 기준','한라산은 한국에서 가장 높은 산이다.','교과서'); select 'T11 approve after criterion'; select qz_approve_question(:'q2');
select 'T12 setter questions'; select qz_setter_questions(:'cid')::text like '%correct_choice%';
-- setter2 tries setter1 contest
set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b';
select 'T13 other setter add (막힘)'; select qz_add_question(:'cid','x', array['a','b','c','d'],1,'','','');
select 'T14 other setter read answers (null)'; select qz_setter_questions(:'cid');
-- player
set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000c';
select 'T15 player create (막힘)'; select qz_create_contest('p', now()+interval '10 minutes', now()+interval '1 hour');
select 'T16 start before start (막힘)'; select qz_start_attempt(:'cid');
reset role;
-- make running contest with 5 approved questions
insert into qz_contests(id,setter_id,title,starts_at,ends_at,source_text) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','진행중', now()-interval '1 minute', now()+interval '30 minutes','s');
insert into qz_questions(contest_id,body,choices,correct_choice,approved) select '11111111-1111-1111-1111-111111111111','Q'||g, array['A'||g,'B'||g,'C'||g,'D'||g], 1+(g%4), true from generate_series(1,5) g;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select 'T17 setter edits running contest (막힘)'; select qz_add_question('11111111-1111-1111-1111-111111111111','x', array['a','b','c','d'],1,'','','');
select 'T18 setter attempt (막힘)'; select qz_start_attempt('11111111-1111-1111-1111-111111111111');
set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000c';
select 'T19 start ok'; select qz_start_attempt('11111111-1111-1111-1111-111111111111') is not null;
select 'T20 start again (막힘)'; select qz_start_attempt('11111111-1111-1111-1111-111111111111');
select 'T21 attempt has no answers'; select qz_get_my_attempt('11111111-1111-1111-1111-111111111111')::text ~ 'correct';
select json_array_length(qz_get_my_attempt('11111111-1111-1111-1111-111111111111')->'questions') as nq;
select 'T22 leave'; select qz_record_leave('11111111-1111-1111-1111-111111111111');
select 'T23 submit all correct';
select qz_submit('11111111-1111-1111-1111-111111111111', (select jsonb_object_agg(id::text, correct_choice) from (select * from qz_questions where false) z));
reset role;
