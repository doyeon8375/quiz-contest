// 공개되어도 되는 값만 둔다. 비밀 값(오픈라우터 키 등)은 서버 환경 변수에서만 읽는다.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://glvqcxaxjfjrcdowxmyr.supabase.co';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_MaO8xhV-puP2Fj6nTiYBnA_yjQhM5J7';
export const SUBMITTER = process.env.NEXT_PUBLIC_SUBMITTER || '1971 임도연';
export const BUILD_SHA = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7);
export const TIME_LIMIT_SEC = 300;
