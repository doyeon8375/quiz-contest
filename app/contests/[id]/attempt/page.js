import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase-server';
import { isUuid } from '../../../../lib/format';
import AttemptForm from '../../../components/AttemptForm';

export const dynamic = 'force-dynamic';

export default async function AttemptPage({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) redirect('/login');

  const { data: attempt } = await supabase.rpc('qz_get_my_attempt', { p_contest_id: id });

  if (!attempt) {
    return (
      <div className="card">
        <p>이 대회의 응시 기록이 없습니다. 대회 화면에서 응시를 시작하세요.</p>
        <Link href={`/contests/${id}`}>대회 화면으로</Link>
      </div>
    );
  }
  if (attempt.submitted) {
    return (
      <div className="card">
        <p>이미 답안을 냈습니다. 낸 답안은 고칠 수 없습니다.</p>
        <Link href={`/contests/${id}`}>대회 화면에서 내 답안 보기</Link>
      </div>
    );
  }

  return (
    <AttemptForm
      contestId={id}
      questions={attempt.questions}
      deadline={attempt.deadline}
      serverNow={attempt.server_now}
      initialLeaveCount={attempt.leave_count}
    />
  );
}
