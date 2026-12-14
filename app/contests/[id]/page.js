import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient, getProfile } from '../../../lib/supabase-server';
import { kst, isUuid } from '../../../lib/format';
import SetterPanel from '../../components/SetterPanel';
import StartAttempt from '../../components/StartAttempt';

export const dynamic = 'force-dynamic';

export default async function ContestPage({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const profile = userData?.user ? await getProfile(supabase) : null;
  if (profile && !profile.role) redirect('/onboarding');

  const { data: contest } = await supabase.rpc('qz_get_contest', { p_contest_id: id });
  if (!contest) notFound();

  const now = new Date(contest.server_now).getTime();
  const starts = new Date(contest.starts_at).getTime();
  const ends = new Date(contest.ends_at).getTime();
  const started = now >= starts;
  const stateText = now < starts ? '시작 전' : now <= ends ? '진행 중' : '끝남';

  let setterData = null;
  let attempts = null;
  if (contest.is_owner) {
    const [{ data: q }, { data: a }] = await Promise.all([
      supabase.rpc('qz_setter_questions', { p_contest_id: id }),
      supabase.rpc('qz_setter_attempts', { p_contest_id: id }),
    ]);
    setterData = q;
    attempts = Array.isArray(a) ? a : [];
  }

  let myAnswers = null;
  if (profile?.role === 'player' && contest.submitted) {
    const { data } = await supabase.rpc('qz_my_answers', { p_contest_id: id });
    myAnswers = data;
  }

  const { data: board } = await supabase.rpc('qz_leaderboard', { p_contest_id: id });
  const rows = Array.isArray(board) ? board : [];

  // 응시 시작 가능 여부(화면 표시용. 실제 판정은 DB가 한다)
  let startBlock = '';
  if (profile?.role === 'player' && !contest.has_attempt) {
    if (now < starts) startBlock = '대회가 아직 시작되지 않았습니다.';
    else if (now > ends) startBlock = '대회가 끝났습니다.';
    else if (contest.approved_count < 5 || contest.approved_count > 20)
      startBlock = '승인한 문항이 5~20개가 아니어서 응시할 수 없습니다.';
  }

  return (
    <>
      <p><Link href="/">← 대회 목록으로</Link></p>
      <div className="card">
        <h2>{contest.title} <span className="badge">{stateText}</span></h2>
        <p>
          시작 {kst(contest.starts_at)}<br />
          종료 {kst(contest.ends_at)}<br />
          정답 공개 {kst(contest.reveal_at)}
        </p>
        <p className="muted">
          출제자 {contest.setter_name} · 승인한 문항 {contest.approved_count}개 · 응시 제한 시간 5분
        </p>
      </div>

      {contest.is_owner && (
        <>
          <SetterPanel
            contestId={id}
            started={started}
            sourceText={setterData?.source_text || ''}
            questions={setterData?.questions || []}
          />
          <div className="card">
            <h3>응시 목록</h3>
            {attempts.length === 0 && <p className="muted">아직 응시가 없습니다.</p>}
            {attempts.length > 0 && (
              <table>
                <thead>
                  <tr><th>응시자</th><th>시작</th><th>제출</th><th>점수</th><th>화면 이탈</th></tr>
                </thead>
                <tbody>
                  {attempts.map((a, i) => (
                    <tr key={i}>
                      <td>{a.name}</td>
                      <td>{kst(a.started_at)}</td>
                      <td>{a.submitted_at ? `${kst(a.submitted_at)}${a.is_late ? ' (지각)' : ''}` : '미제출'}</td>
                      <td>{a.score ?? '-'}</td>
                      <td><span data-testid="leave-count">{a.leave_count}</span>회</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {profile?.role === 'player' && (
        <div className="card">
          <h3>응시</h3>
          {!contest.has_attempt && <StartAttempt contestId={id} blockedReason={startBlock} />}
          {contest.has_attempt && !contest.submitted && (
            <p>
              응시 중인 대회입니다. <Link href={`/contests/${id}/attempt`} className="btn">응시 이어 풀기</Link>
            </p>
          )}
          {contest.submitted && myAnswers && (
            <div data-testid="my-answers">
              <h3>내 답안</h3>
              <p>
                내 점수: <strong data-testid="my-score">{myAnswers.score}</strong>
                {myAnswers.late ? ' (제한 시간을 넘겨 낸 지각 제출이라 0점으로 처리됨)' : ''}
              </p>
              {!myAnswers.revealed && (
                <p className="muted">문항별 결과는 {kst(myAnswers.reveal_at)} 이후에 볼 수 있습니다.</p>
              )}
              <ol>
                {(myAnswers.rows || []).map((r, i) => (
                  <li key={i} data-testid="my-answer-row">
                    <div>{r.body}</div>
                    <div>내가 고른 것: <span data-testid="my-choice">{r.my_choice ?? '(고르지 않음)'}</span></div>
                    {myAnswers.revealed && (
                      <div>정답: <span data-testid="correct-choice">{r.correct_choice}</span></div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h3>순위표</h3>
        {rows.length === 0 && <p className="muted">제한 시간 안에 낸 응시가 아직 없습니다.</p>}
        {rows.length > 0 && (
          <table>
            <thead>
              <tr><th>순위</th><th>이름</th><th>점수</th><th>걸린 시간(초)</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} data-testid="leaderboard-row">
                  <td data-testid="rank">{r.rank}</td>
                  <td data-testid="name">{r.name}</td>
                  <td data-testid="score">{r.score}</td>
                  <td data-testid="elapsed">{r.elapsed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
