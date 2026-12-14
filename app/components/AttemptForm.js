'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { submitAnswers, recordLeave } from '../actions';

export default function AttemptForm({ contestId, questions, deadline, serverNow, initialLeaveCount }) {
  const [answers, setAnswers] = useState({});
  const [leaveCount, setLeaveCount] = useState(initialLeaveCount || 0);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remain, setRemain] = useState(null);
  const offsetRef = useRef(0);
  const awayRef = useRef(false);
  const doneRef = useRef(false);

  // 남은 시간: 서버 시각과의 차이를 보정해 표시한다(판정은 서버가 한다)
  useEffect(() => {
    offsetRef.current = new Date(serverNow).getTime() - Date.now();
    const end = new Date(deadline).getTime();
    const tick = () => setRemain(Math.max(0, Math.floor((end - (Date.now() + offsetRef.current)) / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [deadline, serverNow]);

  // 화면 이탈 기록(막지 않음): 탭 전환·창 전환 1번을 1회로 센다
  useEffect(() => {
    async function leave() {
      if (awayRef.current || doneRef.current) return;
      awayRef.current = true;
      const r = await recordLeave(contestId);
      if (r.ok && typeof r.count === 'number') setLeaveCount(r.count);
    }
    function back() {
      if (document.visibilityState === 'visible' && document.hasFocus()) awayRef.current = false;
    }
    function onVis() {
      if (document.visibilityState === 'hidden') leave();
      else back();
    }
    window.addEventListener('blur', leave);
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [contestId]);

  async function onSubmit(e) {
    e.preventDefault();
    if (done) return;
    setMsg('');
    setBusy(true);
    const r = await submitAnswers(contestId, answers);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      if (r.message.includes('이미 냈')) {
        setDone(true);
        doneRef.current = true;
      }
      return;
    }
    setDone(true);
    doneRef.current = true;
    if (r.late) setMsg('지각: 제한 시간(5분)이 지나 지각 제출로 접수했습니다. 0점으로 처리되고 순위표에 들어가지 않습니다.');
    else setMsg(`제출: 답안을 냈습니다. 점수 ${r.score}점`);
  }

  const mm = remain == null ? '' : `${Math.floor(remain / 60)}분 ${String(remain % 60).padStart(2, '0')}초`;

  return (
    <form onSubmit={onSubmit}>
      <div className="timer">
        {remain === 0 ? '제한 시간이 지났습니다. 지금 내면 지각 제출(0점)입니다.' : `남은 시간 ${mm}`}
        <div style={{ fontSize: 13, marginTop: 4 }}>
          응시 화면을 {leaveCount}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.
        </div>
      </div>

      {questions.map((q, i) => (
        <div className="question" key={q.id} data-testid="attempt-question">
          <p><strong>{i + 1}. {q.body}</strong></p>
          {q.choices.map((c) => (
            <label className="choice" key={c.n} data-testid="answer-choice">
              <input
                type="radio"
                name={`q-${q.id}`}
                value={c.n}
                checked={answers[q.id] === c.n}
                onChange={() => setAnswers({ ...answers, [q.id]: c.n })}
                disabled={done}
              />{' '}
              {c.text}
            </label>
          ))}
        </div>
      ))}

      <button type="submit" data-testid="submit-answers" disabled={busy || done}>
        {busy ? '내는 중…' : '답안 제출'}
      </button>
      {msg && <p className="result" data-testid="result">{msg}</p>}
      {done && (
        <p><Link href={`/contests/${contestId}`}>대회 화면에서 내 답안과 순위표 보기</Link></p>
      )}
    </form>
  );
}
