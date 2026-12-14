import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_URL, SUPABASE_KEY } from './config';

// 로그인한 사용자의 세션(쿠키)으로 Supabase를 부른다. secret 키는 쓰지 않는다.
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. middleware가 세션을 갱신한다.
        }
      },
    },
  });
}

export async function getProfile(supabase) {
  const { data } = await supabase.rpc('qz_my_profile');
  return data || null;
}
