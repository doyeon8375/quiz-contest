import { redirect } from 'next/navigation';
import { createClient, getProfile } from '../../lib/supabase-server';
import RoleForm from '../components/RoleForm';

export const dynamic = 'force-dynamic';

export default async function Onboarding() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data?.user) redirect('/login');
  const profile = await getProfile(supabase);
  if (profile?.role) redirect('/');
  return (
    <div className="card">
      <h2>처음 오셨네요! 역할을 정해 주세요</h2>
      <p className="muted">역할은 한 번 정하면 바꿀 수 없습니다.</p>
      <RoleForm defaultName={profile?.display_name || ''} />
    </div>
  );
}
