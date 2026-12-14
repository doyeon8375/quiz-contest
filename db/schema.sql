-- ============================================================
-- 퀴즈 대회 앱 DB 정의 (Supabase SQL Editor에 통째로 붙여 넣어 실행)
-- 테이블, 제약, RLS, 권한, DB 함수
-- 접근 방식: 모든 qz_ 테이블은 RLS를 켜고 anon/authenticated 권한을 회수(기본 거부).
--            읽기·쓰기는 security definer 함수 qz_* 로만 한다.
-- ============================================================

-- ---------- 테이블 ----------
create table if not exists public.qz_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '사용자',
  role text check (role in ('setter', 'player')),
  created_at timestamptz not null default now()
);

create table if not exists public.qz_contests (
  id uuid primary key default gen_random_uuid(),
  setter_id uuid not null references public.qz_profiles(user_id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  source_text text not null default '',
  ai_calls int not null default 0,
  created_at timestamptz not null default now(),
  constraint qz_contests_duration check (
    ends_at - starts_at >= interval '6 minutes'
    and ends_at - starts_at <= interval '24 hours'
  )
);

alter table public.qz_contests add column if not exists ai_calls int not null default 0;

create table if not exists public.qz_questions (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.qz_contests(id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  choices text[] not null check (array_length(choices, 1) = 4),
  correct_choice int not null check (correct_choice between 1 and 4),
  approved boolean not null default false,
  criterion text not null default '',
  evidence text not null default '',
  evidence_source text not null default '',
  origin text not null default 'manual' check (origin in ('manual', 'ai')),
  created_at timestamptz not null default now()
);

create table if not exists public.qz_attempts (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.qz_contests(id) on delete cascade,
  player_id uuid not null references public.qz_profiles(user_id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score int,
  is_late boolean,
  leave_count int not null default 0 check (leave_count >= 0),
  question_order uuid[] not null,
  choice_orders jsonb not null,
  unique (contest_id, player_id)
);

create table if not exists public.qz_responses (
  attempt_id uuid not null references public.qz_attempts(id) on delete cascade,
  question_id uuid not null references public.qz_questions(id) on delete cascade,
  choice int check (choice between 1 and 4),
  primary key (attempt_id, question_id)
);

create index if not exists qz_questions_contest_idx on public.qz_questions(contest_id);
create index if not exists qz_attempts_contest_idx on public.qz_attempts(contest_id);

-- ---------- RLS와 테이블 권한: 기본 거부 ----------
alter table public.qz_profiles  enable row level security;
alter table public.qz_contests  enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_attempts  enable row level security;
alter table public.qz_responses enable row level security;

revoke all on table public.qz_profiles, public.qz_contests, public.qz_questions,
  public.qz_attempts, public.qz_responses from public, anon, authenticated;

-- ---------- 이중 잠금: 직접 접근 거부 정책(RESTRICTIVE) ----------
-- 12/14 Supabase MCP(apply_migration: qz_explicit_deny_policies)로 실제 DB에 적용한 것과 같다.
-- security definer 함수는 테이블 소유자 권한으로 실행되어 RLS를 우회하므로 앱 동작에는 영향 없음.
do $$
declare t text;
begin
  foreach t in array array['qz_profiles','qz_contests','qz_questions','qz_attempts','qz_responses'] loop
    execute format('drop policy if exists %I on public.%I', t||'_deny_direct', t);
    execute format('create policy %I on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', t||'_deny_direct', t);
  end loop;
end $$;

-- ---------- 새 사용자 → 프로필 행 (역할은 비워 둠) ----------
create or replace function public.qz_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.qz_profiles(user_id, display_name, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'user_name', ''),
             nullif(new.raw_user_meta_data->>'name', ''), '사용자'),
    null)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists qz_on_auth_user_created on auth.users;
create trigger qz_on_auth_user_created
  after insert on auth.users
  for each row execute function public.qz_handle_new_user();

-- ---------- 내부 도우미: 시작 전, 자기 대회인지 ----------
create or replace function public.qz_assert_editable(p_contest_id uuid)
returns public.qz_contests language plpgsql security definer set search_path = public as $$
declare c public.qz_contests;
begin
  if auth.uid() is null then raise exception '막힘: 로그인이 필요합니다'; end if;
  select * into c from qz_contests where id = p_contest_id for update;
  if not found then raise exception '막힘: 대회가 없습니다'; end if;
  if c.setter_id <> auth.uid() then raise exception '막힘: 자기 대회만 고칠 수 있습니다'; end if;
  if now() >= c.starts_at then raise exception '막힘: 대회가 시작되어 고칠 수 없습니다'; end if;
  return c;
end $$;

-- ---------- 프로필 ----------
create or replace function public.qz_my_profile()
returns json language plpgsql security definer set search_path = public as $$
declare v json;
begin
  if auth.uid() is null then return null; end if;
  insert into qz_profiles(user_id) values (auth.uid()) on conflict do nothing;
  select json_build_object('user_id', user_id, 'display_name', display_name, 'role', role)
    into v from qz_profiles where user_id = auth.uid();
  return v;
end $$;

create or replace function public.qz_set_my_role(p_role text, p_display_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  if auth.uid() is null then raise exception '막힘: 로그인이 필요합니다'; end if;
  if p_role is null or p_role not in ('setter', 'player') then
    raise exception '막힘: 역할이 올바르지 않습니다'; end if;
  if p_display_name is null or length(trim(p_display_name)) not between 1 and 40 then
    raise exception '막힘: 이름을 1~40자로 입력하세요'; end if;
  insert into qz_profiles(user_id) values (auth.uid()) on conflict do nothing;
  select role into v_role from qz_profiles where user_id = auth.uid() for update;
  if v_role is not null then raise exception '막힘: 역할은 한 번 정하면 바꿀 수 없습니다'; end if;
  update qz_profiles set role = p_role, display_name = trim(p_display_name)
   where user_id = auth.uid();
end $$;

-- ---------- 대회 (누구나 읽기) ----------
create or replace function public.qz_list_contests()
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'id', c.id, 'title', c.title, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
           'setter_name', p.display_name) order by c.created_at desc), '[]'::json)
    from qz_contests c join qz_profiles p on p.user_id = c.setter_id;
$$;

create or replace function public.qz_get_contest(p_contest_id uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare c public.qz_contests; v_role text; a public.qz_attempts; v_cnt int;
begin
  select * into c from qz_contests where id = p_contest_id;
  if not found then return null; end if;
  select count(*) into v_cnt from qz_questions where contest_id = c.id and approved;
  if auth.uid() is not null then
    select role into v_role from qz_profiles where user_id = auth.uid();
    select * into a from qz_attempts where contest_id = c.id and player_id = auth.uid();
  end if;
  return json_build_object(
    'id', c.id, 'title', c.title, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
    'reveal_at', c.ends_at + interval '5 minutes',
    'setter_name', (select display_name from qz_profiles where user_id = c.setter_id),
    'approved_count', v_cnt, 'server_now', now(),
    'is_owner', (auth.uid() is not null and auth.uid() = c.setter_id),
    'my_role', v_role,
    'has_attempt', a.id is not null,
    'submitted', a.submitted_at is not null);
end $$;

create or replace function public.qz_create_contest(p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_role text; v_id uuid;
begin
  if auth.uid() is null then raise exception '막힘: 로그인이 필요합니다'; end if;
  select role into v_role from qz_profiles where user_id = auth.uid();
  if v_role is distinct from 'setter' then raise exception '막힘: 출제자만 대회를 열 수 있습니다'; end if;
  if p_title is null or length(trim(p_title)) = 0 then raise exception '막힘: 대회 이름을 입력하세요'; end if;
  if p_starts_at is null or p_ends_at is null then raise exception '막힘: 시각을 입력하세요'; end if;
  -- 시각 칸은 분 단위라 1분 여유를 둔다
  if p_starts_at < now() - interval '1 minute' then raise exception '막힘: 시작 시각은 지금 이후여야 합니다'; end if;
  if p_ends_at - p_starts_at < interval '6 minutes' or p_ends_at - p_starts_at > interval '24 hours' then
    raise exception '막힘: 대회 길이는 6분 이상 24시간 이하여야 합니다'; end if;
  insert into qz_contests(setter_id, title, starts_at, ends_at)
  values (auth.uid(), trim(p_title), p_starts_at, p_ends_at) returning id into v_id;
  return v_id;
end $$;

-- ---------- 출제자: 자료와 문항 ----------
create or replace function public.qz_save_source(p_contest_id uuid, p_text text)
returns void language plpgsql security definer set search_path = public as $$
declare v_src text;
begin
  perform qz_assert_editable(p_contest_id);
  if length(coalesce(p_text, '')) > 50000 then raise exception '막힘: 자료는 50000자 이하여야 합니다'; end if;
  update qz_contests set source_text = coalesce(p_text, '') where id = p_contest_id;
  -- 리뷰 [3]: 자료가 바뀌어 근거가 더는 자료에 없는 승인 문항은 초안으로 되돌린다
  v_src := regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g');
  update qz_questions set approved = false
   where contest_id = p_contest_id and approved
     and strpos(v_src, trim(regexp_replace(evidence, '\s+', ' ', 'g'))) = 0;
end $$;

-- 리뷰 [1]: AI 초안 호출 횟수 제한(대회당 20회). 자기 대회, 시작 전에만
create or replace function public.qz_use_ai_quota(p_contest_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  perform qz_assert_editable(p_contest_id);
  if (select count(*) from qz_questions where contest_id = p_contest_id) >= 100 then
    raise exception '막힘: 문항이 너무 많습니다'; end if;
  update qz_contests set ai_calls = ai_calls + 1 where id = p_contest_id returning ai_calls into v;
  if v > 20 then raise exception '막힘: 이 대회의 AI 초안 횟수(20회)를 다 썼습니다'; end if;
  return v;
end $$;

create or replace function public.qz_add_question(
  p_contest_id uuid, p_body text, p_choices text[], p_correct int,
  p_criterion text, p_evidence text, p_evidence_source text, p_origin text default 'manual')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; x text;
begin
  perform qz_assert_editable(p_contest_id);
  if p_body is null or length(trim(p_body)) = 0 then raise exception '막힘: 본문을 입력하세요'; end if;
  if length(p_body) > 1000 or length(coalesce(p_criterion,'')) > 1000 or length(coalesce(p_evidence,'')) > 1000
     or length(coalesce(p_evidence_source,'')) > 500 then raise exception '막힘: 글이 너무 깁니다'; end if;
  if p_choices is null or coalesce(array_length(p_choices, 1), 0) <> 4 then
    raise exception '막힘: 선택지는 4개여야 합니다'; end if;
  foreach x in array p_choices loop
    if x is null or length(trim(x)) = 0 then raise exception '막힘: 선택지를 모두 입력하세요'; end if;
    if length(x) > 500 then raise exception '막힘: 선택지가 너무 깁니다'; end if;
  end loop;
  if p_correct is null or p_correct not between 1 and 4 then raise exception '막힘: 정답은 1~4입니다'; end if;
  if (select count(*) from qz_questions where contest_id = p_contest_id) >= 100 then
    raise exception '막힘: 문항이 너무 많습니다'; end if;
  insert into qz_questions(contest_id, body, choices, correct_choice, criterion, evidence, evidence_source, origin)
  values (p_contest_id, trim(p_body), array(select trim(c) from unnest(p_choices) c), p_correct,
          coalesce(trim(p_criterion), ''), coalesce(trim(p_evidence), ''), coalesce(trim(p_evidence_source), ''),
          case when p_origin = 'ai' then 'ai' else 'manual' end)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.qz_update_draft(
  p_question_id uuid, p_criterion text, p_evidence text, p_evidence_source text)
returns void language plpgsql security definer set search_path = public as $$
declare q public.qz_questions;
begin
  select * into q from qz_questions where id = p_question_id;
  if not found then raise exception '막힘: 문항이 없습니다'; end if;
  perform qz_assert_editable(q.contest_id);
  if q.approved then raise exception '막힘: 승인한 문항은 고칠 수 없습니다'; end if;
  if length(coalesce(p_criterion,'')) > 1000 or length(coalesce(p_evidence,'')) > 1000
     or length(coalesce(p_evidence_source,'')) > 500 then raise exception '막힘: 글이 너무 깁니다'; end if;
  update qz_questions set criterion = coalesce(trim(p_criterion), ''),
         evidence = coalesce(trim(p_evidence), ''), evidence_source = coalesce(trim(p_evidence_source), '')
   where id = q.id;
end $$;

create or replace function public.qz_delete_question(p_question_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare q public.qz_questions;
begin
  select * into q from qz_questions where id = p_question_id;
  if not found then raise exception '막힘: 문항이 없습니다'; end if;
  perform qz_assert_editable(q.contest_id);
  delete from qz_questions where id = q.id;
end $$;

create or replace function public.qz_approve_question(p_question_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare q public.qz_questions; c public.qz_contests; v_ev text; v_src text;
begin
  select * into q from qz_questions where id = p_question_id;
  if not found then raise exception '막힘: 문항이 없습니다'; end if;
  c := qz_assert_editable(q.contest_id);
  if q.approved then raise exception '막힘: 이미 승인한 문항입니다'; end if;
  if (q.body || ' ' || array_to_string(q.choices, ' ')) ~ '(가장|최초|최고|제일|최대|최소)'
     and length(trim(q.criterion)) = 0 then
    raise exception '막힘: 최상급 표현이 있어 판단 기준을 적어야 합니다'; end if;
  v_ev := trim(regexp_replace(q.evidence, '\s+', ' ', 'g'));
  v_src := regexp_replace(c.source_text, '\s+', ' ', 'g');
  if length(v_ev) = 0 then raise exception '막힘: 근거 문장을 적어야 합니다'; end if;
  -- 리뷰 [2]: 한두 글자만 근거로 적는 것을 막는다(공백 빼고 5자 이상)
  if length(regexp_replace(v_ev, '\s', '', 'g')) < 5 then raise exception '막힘: 근거 문장이 너무 짧습니다(자료의 문장을 그대로 따오세요)'; end if;
  if strpos(v_src, v_ev) = 0 then raise exception '막힘: 근거 문장이 자료에 없습니다'; end if;
  if length(trim(q.evidence_source)) = 0 then raise exception '막힘: 근거의 출처를 적어야 합니다'; end if;
  if (select count(distinct lower(trim(x))) from unnest(q.choices) x) <> 4 then
    raise exception '막힘: 선택지 4개가 서로 달라야 합니다'; end if;
  update qz_questions set approved = true where id = q.id;
end $$;

create or replace function public.qz_setter_questions(p_contest_id uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare v json;
begin
  if auth.uid() is null or not exists (
       select 1 from qz_contests where id = p_contest_id and setter_id = auth.uid()) then
    return null; end if;
  select json_build_object(
    'source_text', (select source_text from qz_contests where id = p_contest_id),
    'questions', coalesce(json_agg(json_build_object(
       'id', id, 'body', body, 'choices', choices, 'correct_choice', correct_choice,
       'approved', approved, 'criterion', criterion, 'evidence', evidence,
       'evidence_source', evidence_source, 'origin', origin) order by created_at), '[]'::json))
    into v from qz_questions where contest_id = p_contest_id;
  return v;
end $$;

create or replace function public.qz_setter_attempts(p_contest_id uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare v json;
begin
  if auth.uid() is null or not exists (
       select 1 from qz_contests where id = p_contest_id and setter_id = auth.uid()) then
    return null; end if;
  select coalesce(json_agg(json_build_object(
           'name', p.display_name, 'started_at', a.started_at, 'submitted_at', a.submitted_at,
           'score', a.score, 'is_late', a.is_late, 'leave_count', a.leave_count) order by a.started_at), '[]'::json)
    into v from qz_attempts a join qz_profiles p on p.user_id = a.player_id
   where a.contest_id = p_contest_id;
  return v;
end $$;

-- ---------- 응시자 ----------
create or replace function public.qz_start_attempt(p_contest_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare c public.qz_contests; v_role text; v_ids uuid[]; v_orders jsonb := '{}'::jsonb; v_qid uuid; v_id uuid;
begin
  if auth.uid() is null then raise exception '막힘: 로그인이 필요합니다'; end if;
  select role into v_role from qz_profiles where user_id = auth.uid();
  if v_role is distinct from 'player' then raise exception '막힘: 응시자만 응시할 수 있습니다'; end if;
  select * into c from qz_contests where id = p_contest_id;
  if not found then raise exception '막힘: 대회가 없습니다'; end if;
  if c.setter_id = auth.uid() then raise exception '막힘: 자기 대회에는 응시할 수 없습니다'; end if;
  if now() < c.starts_at then raise exception '막힘: 대회가 아직 시작되지 않았습니다'; end if;
  if now() > c.ends_at then raise exception '막힘: 대회가 끝났습니다'; end if;
  if exists (select 1 from qz_attempts where contest_id = c.id and player_id = auth.uid()) then
    raise exception '막힘: 이미 응시했습니다'; end if;
  select array_agg(id order by random()) into v_ids from qz_questions where contest_id = c.id and approved;
  if coalesce(array_length(v_ids, 1), 0) < 5 or coalesce(array_length(v_ids, 1), 0) > 20 then
    raise exception '막힘: 승인한 문항이 5~20개일 때만 응시할 수 있습니다'; end if;
  foreach v_qid in array v_ids loop
    v_orders := v_orders || jsonb_build_object(v_qid::text,
      (select jsonb_agg(n order by random()) from generate_series(1, 4) n));
  end loop;
  insert into qz_attempts(contest_id, player_id, question_order, choice_orders)
  values (c.id, auth.uid(), v_ids, v_orders) returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception '막힘: 이미 응시했습니다';
end $$;

create or replace function public.qz_get_my_attempt(p_contest_id uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare a public.qz_attempts; v_qs json;
begin
  if auth.uid() is null then return null; end if;
  select * into a from qz_attempts where contest_id = p_contest_id and player_id = auth.uid();
  if not found then return null; end if;
  if a.submitted_at is null then
    select json_agg(json_build_object(
             'id', q.id, 'body', q.body,
             'choices', (select json_agg(json_build_object('n', o.n::int, 'text', q.choices[o.n::int]) order by o.ord)
                           from jsonb_array_elements_text(a.choice_orders -> (q.id::text)) with ordinality o(n, ord)))
           order by t.ord)
      into v_qs
      from unnest(a.question_order) with ordinality t(qid, ord)
      join qz_questions q on q.id = t.qid;
  end if;
  return json_build_object(
    'id', a.id, 'started_at', a.started_at, 'deadline', a.started_at + interval '5 minutes',
    'server_now', now(), 'submitted', a.submitted_at is not null,
    'leave_count', a.leave_count, 'questions', coalesce(v_qs, '[]'::json));
end $$;

create or replace function public.qz_submit(p_contest_id uuid, p_answers jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare a public.qz_attempts; v_late boolean; v_score int; v_qid uuid; v_val text;
begin
  if auth.uid() is null then raise exception '막힘: 로그인이 필요합니다'; end if;
  select * into a from qz_attempts where contest_id = p_contest_id and player_id = auth.uid() for update;
  if not found then raise exception '막힘: 응시 기록이 없습니다'; end if;
  if a.submitted_at is not null then raise exception '막힘: 이미 냈습니다'; end if;
  v_late := now() > a.started_at + interval '5 minutes';
  foreach v_qid in array a.question_order loop
    v_val := case when jsonb_typeof(p_answers) = 'object' then p_answers ->> (v_qid::text) else null end;
    insert into qz_responses(attempt_id, question_id, choice)
    values (a.id, v_qid, case when v_val ~ '^[1-4]$' then v_val::int else null end);
  end loop;
  select count(*) into v_score
    from qz_responses r join qz_questions q on q.id = r.question_id
   where r.attempt_id = a.id and r.choice = q.correct_choice;
  if v_late then v_score := 0; end if;
  update qz_attempts set submitted_at = now(), is_late = v_late, score = v_score where id = a.id;
  return json_build_object('late', v_late, 'score', v_score);
end $$;

create or replace function public.qz_record_leave(p_contest_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if auth.uid() is null then return null; end if;
  update qz_attempts set leave_count = leave_count + 1
   where contest_id = p_contest_id and player_id = auth.uid() and submitted_at is null
  returning leave_count into v;
  return v;
end $$;

create or replace function public.qz_my_answers(p_contest_id uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare a public.qz_attempts; c public.qz_contests; v_reveal boolean; v_rows json;
begin
  if auth.uid() is null then return null; end if;
  select * into a from qz_attempts where contest_id = p_contest_id and player_id = auth.uid();
  if not found or a.submitted_at is null then return null; end if;
  select * into c from qz_contests where id = p_contest_id;
  v_reveal := now() >= c.ends_at + interval '5 minutes';
  select json_agg(json_build_object(
           'body', q.body,
           'my_choice', case when r.choice is null then null else q.choices[r.choice] end,
           'correct_choice', case when v_reveal then q.choices[q.correct_choice] else null end)
         order by t.ord)
    into v_rows
    from unnest(a.question_order) with ordinality t(qid, ord)
    join qz_questions q on q.id = t.qid
    left join qz_responses r on r.attempt_id = a.id and r.question_id = q.id;
  return json_build_object(
    'score', a.score, 'late', a.is_late,
    'elapsed', floor(extract(epoch from a.submitted_at - a.started_at))::int,
    'revealed', v_reveal, 'reveal_at', c.ends_at + interval '5 minutes',
    'rows', coalesce(v_rows, '[]'::json));
end $$;

-- ---------- 순위표 (누구나) ----------
create or replace function public.qz_leaderboard(p_contest_id uuid)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('rank', rk, 'name', name, 'score', score, 'elapsed', elapsed)
                  order by rk, elapsed, name), '[]'::json)
    from (
      select rank() over (order by a.score desc,
                          floor(extract(epoch from a.submitted_at - a.started_at)) asc) as rk,
             p.display_name as name, a.score,
             floor(extract(epoch from a.submitted_at - a.started_at))::int as elapsed
        from qz_attempts a join qz_profiles p on p.user_id = a.player_id
       where a.contest_id = p_contest_id and a.submitted_at is not null and a.is_late = false
    ) s;
$$;

-- ---------- 함수 실행 권한 ----------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'qz\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

grant execute on function public.qz_list_contests(), public.qz_get_contest(uuid),
  public.qz_leaderboard(uuid) to anon, authenticated;

grant execute on function
  public.qz_my_profile(), public.qz_set_my_role(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz),
  public.qz_save_source(uuid, text),
  public.qz_add_question(uuid, text, text[], int, text, text, text, text),
  public.qz_update_draft(uuid, text, text, text),
  public.qz_delete_question(uuid), public.qz_approve_question(uuid),
  public.qz_setter_questions(uuid), public.qz_setter_attempts(uuid),
  public.qz_start_attempt(uuid), public.qz_get_my_attempt(uuid),
  public.qz_submit(uuid, jsonb), public.qz_record_leave(uuid), public.qz_my_answers(uuid),
  public.qz_use_ai_quota(uuid)
  to authenticated;

notify pgrst, 'reload schema';
