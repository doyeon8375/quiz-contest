import './globals.css';
import Link from 'next/link';
import { createClient, getProfile } from '../lib/supabase-server';
import { signOut } from './actions';
import { BUILD_SHA, SUBMITTER } from '../lib/config';

export const metadata = { title: '공정한 퀴즈 대회', description: '퀴즈 대회 웹 앱' };
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }) {
  let profile = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user) profile = await getProfile(supabase);
  } catch {
    profile = null;
  }
  const roleName = profile?.role === 'setter' ? '출제자' : profile?.role === 'player' ? '응시자' : '역할 미정';

  return (
    <html lang="ko">
      <body>
        <header className="top">
          <Link href="/" className="brand">🏆 공정한 퀴즈 대회</Link>
          <nav>
            {profile ? (
              <>
                <span className="who">{profile.display_name} ({roleName})</span>
                <form action={signOut}>
                  <button type="submit" data-testid="logout">로그아웃</button>
                </form>
              </>
            ) : (
              <Link href="/login" className="btn">로그인</Link>
            )}
          </nav>
        </header>
        <main>{children}</main>
        <footer className="foot">
          <span>커밋 </span>
          <span data-testid="build-sha">{BUILD_SHA}</span>
          <span> · 제출자 </span>
          <span data-testid="submitter">{SUBMITTER}</span>
        </footer>
      </body>
    </html>
  );
}
