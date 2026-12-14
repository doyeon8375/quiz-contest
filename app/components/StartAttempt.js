'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { startAttempt } from '../actions';

export default function StartAttempt({ contestId, blockedReason }) {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function onStart() {
    setMsg('');
    setBusy(true);
    const r = await startAttempt(contestId);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      return;
    }
    router.push(`/contests/${contestId}/attempt`);
  }

  return (
    <>
      <p className="muted">응시는 한 번만 할 수 있고, 시작하면 5분 안에 내야 합니다.</p>
      {blockedReason && <p className="muted">{blockedReason}</p>}
      <button type="button" data-testid="start-attempt" onClick={onStart} disabled={busy || !!blockedReason}>
        응시 시작
      </button>
      {msg && <p className="result" data-testid="result">{msg}</p>}
    </>
  );
}
