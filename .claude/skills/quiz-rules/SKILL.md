---
name: quiz-rules
description: 퀴즈 대회 앱의 화면이나 DB 함수를 만들거나 고칠 때, 공고 2장 규칙과 data-testid 위치를 확인하는 체크리스트
---
# 퀴즈 대회 규칙 체크리스트

화면이나 DB 함수를 고친 뒤 아래를 하나씩 확인한다.

## 화면 위치(공고 2.6.1, 12/04 보완)
- `/` : contest-link(모든 대회, 쪽 나누기 없음), 출제자면 contest-title/starts/ends/save, 아래쪽 build-sha·submitter
- `/login` : login-email, login-password, login-submit, login-github / 로그인 뒤 logout
- `/contests/[id]` : source-text, source-save, ai-draft, question-*, question-save, 초안 카드(본문 글자 + question-approve 같은 카드),
  응시 목록 leave-count, start-attempt(새 응시만), my-answers / my-score / my-answer-row / my-choice / correct-choice, leaderboard-row / rank / name / score / elapsed
- `/contests/[id]/attempt` : attempt-question(전체를 한 화면), 그 안에 answer-choice 4개, submit-answers, result

## result 첫 낱말
제출 / 지각 / 막힘 / 실패

## 규칙 확인
- 승인 조건 4가지, 시작 뒤 변경 금지, 응시 5~20문항·시간 창·1회, 5분 제한(서버 시각), 지각 0점·순위표 제외
- 정답 공개 = 종료 + 5분, 그 전에 my-answer-row 안에 「정답/오답/맞음/틀림/✓」 없음
- rank, score, elapsed 칸에는 숫자만
