# 공정한 온라인 퀴즈 대회 웹 앱

- **앱 주소**: https://quiz-contest-woad-eight.vercel.app
- 제출자: 1971 임도연

## 쓰는 법
**출제자**
1. 로그인 → 첫 화면 「대회 개최」에서 이름과 시작·종료 시각(한국 시각, 길이 6분~24시간)을 넣고 저장
2. 대회 화면에서 자료를 붙여 넣고 저장 → 문항을 직접 넣거나 「AI로 문항 초안 만들기」
3. 초안 카드에서 판단 기준·근거·출처를 확인하고 승인(5~20개). 시작 뒤에는 바꿀 수 없음. 「응시 목록」에서 화면 이탈 횟수 확인

**응시자**
1. 로그인(처음이면 역할·이름 선택) → 대회 목록에서 진행 중인 대회를 엶
2. 「응시 시작」 → 5분 안에 모든 문항을 풀고 「답안 제출」(새로 고침해도 이어 풀기)
3. 대회 화면에서 내 점수 확인, 정답은 종료 시각 + 5분 뒤에 공개

**외부인**: 로그인하지 않고 대회 목록 → 대회 화면 → 순위표를 볼 수 있음

## 접근 제한 방식
**2가지 방식을 함께 씀**(강의 7장 방식 + 강의 8장 방식)
- 8장 방식: 모든 `qz_` 테이블에 RLS를 켜고 `anon`·`authenticated`의 테이블 권한을 모두 회수(기본 거부)
- 읽기·쓰기는 `security definer` DB 함수(`qz_*`)로만 하며, 함수 안에서 `auth.uid()`와 서버 시각 `now()`로 규칙을 검사
- 7장 방식: Next.js 서버(서버 컴포넌트·서버 액션)가 로그인한 사용자의 세션으로 함수를 불러, 그 사용자에게 허락된 데이터만 브라우저로 보냄
- secret 키는 쓰지 않음. 오픈라우터 키는 Vercel 서버 환경 변수에만 둠

## DB 구조(2.7.3항 목록에서 더한 것)
목록의 테이블·열 이름은 그대로 두고 아래 열을 더함. 정의는 `db/schema.sql`
| 테이블 | 더한 열 |
|---|---|
| qz_profiles | created_at |
| qz_contests | source_text(대회 자료), ai_calls(AI 초안 호출 횟수, 대회당 20회 제한), created_at |
| qz_questions | criterion(판단 기준), evidence(근거 문장), evidence_source(근거의 출처), origin(manual/ai), created_at |
| qz_attempts | is_late(지각 여부), leave_count(화면 이탈 횟수), question_order(섞은 문항 순서), choice_orders(문항별 섞은 선택지 순서) |
| qz_responses | (변경 없음, choice는 null이면 고르지 않음) |

## 문서 경로
기본 경로 그대로: `docs/PRD.md`, `docs/DESIGN.md`, `docs/PLAN.md`, `docs/TEST-PLAN.md`,
커스텀 명령어 `.claude/commands/`, 서브에이전트 `.claude/agents/`, 스킬 `.claude/skills/`, 보고서 `report/`
