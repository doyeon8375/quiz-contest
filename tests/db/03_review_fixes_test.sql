set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select qz_create_contest('R', now()+interval '10 minutes', now()+interval '1 hour') as cid \gset
select qz_save_source(:'cid','서울은 한국의 수도이다. 부산은 항구 도시이다.');
select qz_add_question(:'cid','한 글자 근거', array['a','b','c','d'],1,'','.','x') as q1 \gset
select 'R2 한 글자 근거 승인'; select qz_approve_question(:'q1');
select qz_add_question(:'cid','수도는?', array['서울','부산','대구','광주'],1,'','서울은 한국의 수도이다.','교과서') as q2 \gset
select qz_approve_question(:'q2');
select qz_save_source(:'cid','전혀 다른 자료');
reset role; select 'R3 자료 바꾼 뒤 승인 상태', approved from qz_questions where id=:'q2';
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select 'R4 긴 자료'; select qz_save_source(:'cid', repeat('가', 60000));
select 'R1 AI 횟수', (select max(qz_use_ai_quota(:'cid')) from generate_series(1,20));
select 'R1 21번째'; select qz_use_ai_quota(:'cid');
