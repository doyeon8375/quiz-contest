import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient, getProfile } from '../lib/supabase-server';
import { kst } from '../lib/format';
import ContestForm from './components/ContestForm';

export const dynamic = 'force-dynamic';

function status(c, nowMs) {
  const s = new Date(c.starts_at).getTime();
  const e = new Date(c.ends_at).getTime();
  if (nowMs < s) return '시작 전';
  if (nowMs <= e) return '진행 중';
  return '끝남';
}

export default async function Home() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const profile = userData?.user ? await getProfile(supabase) : null;
  if (profile && !profile.role) redirect('/onboarding');

  const { data: contests } = await supabase.rpc('qz_list_contests');
  const list = Array.isArray(contests) ? contests : [];
  const nowMs = Date.now();

  return (
    <>
      {!profile && (
        <div className="card">
          <p>대회 목록과 순위표는 로그인하지 않아도 볼 수 있어요. 응시하거나 대회를 열려면 로그인하세요.</p>
          <Link href="/login" className="btn">로그인하러 가기</Link>
        </div>
      )}

      {profile?.role === 'setter' && (
        <div className="card">
          <h2>대회 개최</h2>
          <ContestForm />
        </div>
      )}

      <div className="card">
        <h2>대회 목록</h2>
        {list.length === 0 && <p className="muted">아직 대회가 없습니다.</p>}
        <ul className="list">
          {list.map((c) => (
            <li key={c.id}>
              <Link href={`/contests/${c.id}`} data-testid="contest-link">{c.title}</Link>{' '}
              <span className="badge">{status(c, nowMs)}</span>
              <div className="muted">
                {kst(c.starts_at)} ~ {kst(c.ends_at)} · 출제자 {c.setter_name}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
