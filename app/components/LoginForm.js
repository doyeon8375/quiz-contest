'use client';
import { useState } from 'react';
import { signInWithEmail } from '../actions';
import { createBrowser } from '../../lib/supabase-browser';

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setMsg('');
    setBusy(true);
    const r = await signInWithEmail(email, password);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      return;
    }
    // 새 세션 쿠키로 첫 화면을 다시 그린다
    window.location.href = '/';
  }

  async function onGithub() {
    setMsg('');
    const supabase = createBrowser();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setMsg(`실패: 깃허브 로그인을 시작하지 못했습니다 (${error.message})`);
  }

  return (
    <>
      <button type="button" data-testid="login-github" onClick={onGithub}>
        깃허브로 로그인
      </button>
      <hr style={{ margin: '18px 0' }} />
      <form onSubmit={onSubmit}>
        <p className="muted">이메일·비밀번호 로그인(채점용 계정)</p>
        <label className="field">
          이메일
          <input data-testid="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          비밀번호
          <input data-testid="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button type="submit" data-testid="login-submit" disabled={busy}>
          {busy ? '로그인 중…' : '로그인'}
        </button>
      </form>
      {msg && <p className="result" data-testid="result">{msg}</p>}
    </>
  );
}
