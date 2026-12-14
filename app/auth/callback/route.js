import { NextResponse } from 'next/server';
import { createClient } from '../../../lib/supabase-server';

// 깃허브 인증 뒤 Supabase가 이 주소로 돌려보낸다. 코드를 세션으로 바꾸고 첫 화면으로 보낸다.
export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL('/', url.origin));
}
