'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createContest } from '../actions';

export default function ContestForm() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setMsg('');
    setBusy(true);
    const r = await createContest(title, starts, ends);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      return;
    }
    router.push(`/contests/${r.id}`);
  }

  return (
    <form onSubmit={onSubmit}>
      <label className="field">
        대회 이름
        <input data-testid="contest-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      <label className="field">
        시작 시각(한국 시각)
        <input data-testid="contest-starts" type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} required />
      </label>
      <label className="field">
        종료 시각(한국 시각) — 대회 길이는 6분 이상 24시간 이하
        <input data-testid="contest-ends" type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} required />
      </label>
      <button type="submit" data-testid="contest-save" disabled={busy}>
        {busy ? '저장 중…' : '대회 저장'}
      </button>
      {msg && <p className="result" data-testid="result">{msg}</p>}
    </form>
  );
}
