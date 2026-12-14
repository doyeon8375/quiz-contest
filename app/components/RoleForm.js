'use client';
import { useState } from 'react';
import { setMyRole } from '../actions';

export default function RoleForm({ defaultName }) {
  const [name, setName] = useState(defaultName === '사용자' ? '' : defaultName);
  const [role, setRole] = useState('player');
  const [msg, setMsg] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    setMsg('');
    const r = await setMyRole(role, name);
    if (!r.ok) {
      setMsg(r.message);
      return;
    }
    window.location.href = '/';
  }

  return (
    <form onSubmit={onSubmit}>
      <label className="field">
        표시 이름(순위표에 보이는 이름, 실명 대신 별명도 좋아요)
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
      </label>
      <label className="field">
        역할
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="player">응시자 — 대회에 응시해요</option>
          <option value="setter">출제자 — 대회를 열고 문제를 내요</option>
        </select>
      </label>
      <button type="submit">이대로 정하기</button>
      {msg && <p className="result" data-testid="result">{msg}</p>}
    </form>
  );
}
