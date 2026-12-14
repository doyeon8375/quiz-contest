# 설계

## 구조
```
브라우저 ──(쿠키 세션)──> Next.js 서버(Vercel)
                         ├─ 서버 컴포넌트·서버 액션: 로그인한 사용자의 JWT로 supabase.rpc('qz_*') 호출
                         └─ /api/ai-draft: 오픈라우터 호출(키는 서버 환경 변수) → qz_add_question으로 초안 저장
Supabase
  ├─ Auth: 깃허브 로그인, 이메일·비밀번호 로그인
  └─ Postgres: qz_ 테이블(RLS 켬, anon·authenticated 테이블 권한 없음)
               + security definer 함수 qz_*(규칙 검사의 유일한 출입구)
```
브라우저가 publishable 키로 Supabase에 직접 요청해도 테이블은 읽거나 쓸 수 없고, 함수만 부를 수 있다.
함수는 `auth.uid()`와 `now()`로 역할·소유·시각·횟수를 검사한다.

## DB (자세한 정의: `db/schema.sql`)
| 테이블 | 열 | 비고 |
|---|---|---|
| qz_profiles | user_id(PK, auth.users), display_name, role(setter/player/null), created_at | role은 null일 때만 1회 설정 |
| qz_contests | id, setter_id, title, starts_at, ends_at, **source_text**, created_at | 길이 6분~24시간 제약 |
| qz_questions | id, contest_id, body, choices(text[4]), correct_choice(1~4), approved, **criterion, evidence, evidence_source, origin**, created_at | 판단 기준·근거·출처 저장 |
| qz_attempts | id, contest_id, player_id, started_at, submitted_at, score, **is_late, leave_count, question_order, choice_orders** | (contest_id, player_id) 유일 |
| qz_responses | attempt_id, question_id, choice | choice는 섞기 전 번호 |

관계: profiles 1─N contests 1─N questions, contests 1─N attempts N─1 profiles, attempts 1─N responses N─1 questions

## DB 함수
| 함수 | 누가 | 하는 일 |
|---|---|---|
| qz_my_profile | 로그인 | 내 프로필(없으면 만듦) |
| qz_set_my_role | 로그인 | 역할·이름을 1회만 정함 |
| qz_list_contests / qz_get_contest / qz_leaderboard | 누구나 | 목록, 대회 정보, 순위표(정답·이메일 없음) |
| qz_create_contest | setter | 대회 개최 |
| qz_save_source, qz_add_question, qz_update_draft, qz_delete_question, qz_approve_question | 그 대회 setter, 시작 전 | 자료·문항·승인(승인 조건 4가지 검사) |
| qz_setter_questions, qz_setter_attempts | 그 대회 setter | 정답 포함 문항, 응시 목록(이탈 횟수) |
| qz_start_attempt | player | 시간·문항 수·1회 검사 후 섞은 순서로 응시 생성 |
| qz_get_my_attempt | 그 응시자 | 섞인 문항(정답 없음), 마감 시각 |
| qz_submit | 그 응시자 | 1회 제출, 서버 시각으로 지각 판정, 서버에서 채점 |
| qz_record_leave | 그 응시자 | 이탈 횟수 +1 |
| qz_my_answers | 그 응시자 | 점수, 내 답, 공개 시각 뒤에만 정답 |

## 화면
| 경로 | 내용 |
|---|---|
| `/` | 대회 목록(`contest-link`), 출제자면 대회 개최 칸, 로그인 링크, 아래쪽 `build-sha`·`submitter` |
| `/login` | `login-email`, `login-password`, `login-submit`, `login-github` |
| `/onboarding` | 첫 로그인 때 역할·이름 선택 |
| `/contests/[id]` | 대회 정보, 출제자 패널(자료·AI 초안·문항 넣기·초안 카드·승인·응시 목록), 응시자 패널(응시 시작/이어 풀기/내 답안), 순위표 |
| `/contests/[id]/attempt` | 문항 전체를 한 화면에, 남은 시간, 이탈 횟수, 제출 |

## 시각
- 시각 칸 값에 시간대가 없으면 한국 시각(+09:00)으로 해석한다(서버 액션)
- 화면 표시는 `Asia/Seoul`
- 판정은 모두 DB의 `now()`
