insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','s1@x');
update qz_profiles set role='setter' where user_id='00000000-0000-0000-0000-00000000000a';
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select qz_create_contest('사례3', now()+interval '10 minutes', now()+interval '1 hour') as cid \gset
select qz_save_source(:'cid','서울은 한국의 수도이다.');
select qz_add_question(:'cid','달은 치즈로 만들어졌다?', array['예','아니오','모름','글쎄'],1,'','.','x') as q1 \gset
select 'C1 근거 「.」 한 글자 문항 승인 시도'; select qz_approve_question(:'q1');
select 'C1 결과: 승인 문항 수', (select count(*) from json_array_elements(qz_setter_questions(:'cid')->'questions') x where (x->>'approved')::boolean);
select qz_add_question(:'cid','한국의 수도는?', array['서울','부산','대구','광주'],1,'','서울은 한국의 수도이다.','교과서') as q2 \gset
select qz_approve_question(:'q2');
select qz_save_source(:'cid','전혀 다른 자료');
select 'C2 자료를 바꾼 뒤 승인 문항 수', (select count(*) from json_array_elements(qz_setter_questions(:'cid')->'questions') x where (x->>'approved')::boolean);
