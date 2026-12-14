import { NextResponse } from 'next/server';
import { createClient } from '../../../lib/supabase-server';
import { isUuid } from '../../../lib/format';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const FAIL = '실패: AI 초안을 만들지 못했습니다. 아래 「문항 직접 넣기」 칸에 문항을 직접 입력해 주세요.';

function fail(detail) {
  return NextResponse.json({ ok: false, message: detail ? `${FAIL} (${detail})` : FAIL });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return fail('요청 형식 오류');
  }
  const contestId = body?.contestId;
  const source = String(body?.source || '');
  if (!isUuid(contestId)) return fail('대회 없음');
  // 리뷰 [4]: 긴 자료를 몰래 잘라 저장하지 않고 알린다
  if (source.length > 20000) return fail('자료가 20000자를 넘음');

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return NextResponse.json({ ok: false, message: '막힘: 로그인이 필요합니다' });

  // 자료 저장: 자기 대회이고 시작 전일 때만 DB 함수가 허락한다(권한 검사도 겸함)
  const { error: srcErr } = await supabase.rpc('qz_save_source', { p_contest_id: contestId, p_text: source });
  if (srcErr) {
    const m = srcErr.message || '';
    return NextResponse.json({ ok: false, message: m.startsWith('막힘') ? m : '막힘: 요청을 처리하지 못했습니다' });
  }
  if (!source.trim()) return fail('자료 칸이 비어 있음');

  // 리뷰 [1]: 대회당 AI 호출 횟수 제한(DB가 판정)
  const { error: qErr } = await supabase.rpc('qz_use_ai_quota', { p_contest_id: contestId });
  if (qErr) {
    const m = qErr.message || '';
    return NextResponse.json({ ok: false, message: m.startsWith('막힘') ? m : '막힘: 요청을 처리하지 못했습니다' });
  }

  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return fail('AI 키가 설정되지 않음');

  const prompt = `다음 자료만 근거로 한국어 4지선다 퀴즈 문항 3개를 만들어라.
규칙:
- evidence는 자료에 있는 문장을 한 글자도 바꾸지 말고 그대로 복사한다.
- 문항이나 선택지에 「가장, 최초, 최고, 제일, 최대, 최소」가 있으면 criterion에 무엇으로 잰 것인지, 언제 기준인지 적는다. 없으면 빈 문자열.
- evidence_source는 자료에 출처가 적혀 있으면 그것을, 없으면 빈 문자열.
- 선택지 4개는 서로 달라야 한다. correct는 정답 선택지 번호(1~4).
JSON 배열만 출력한다. 형식:
[{"body":"...","choices":["...","...","...","..."],"correct":1,"criterion":"","evidence":"...","evidence_source":""}]

자료:
${source}`;

  let content = '';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || 'openrouter/auto',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return fail(`AI 응답 오류 ${res.status}`);
    const json = await res.json();
    content = json?.choices?.[0]?.message?.content || '';
  } catch {
    return fail('AI 호출 시간 초과 또는 네트워크 오류');
  }

  let items;
  try {
    const start = content.indexOf('[');
    const end = content.lastIndexOf(']');
    items = JSON.parse(content.slice(start, end + 1));
  } catch {
    return fail('AI 응답을 읽지 못함');
  }
  if (!Array.isArray(items)) return fail('AI 응답 형식 오류');

  let count = 0;
  for (const it of items.slice(0, 5)) {
    const choices = Array.isArray(it?.choices) ? it.choices.slice(0, 4).map((c) => String(c ?? '')) : [];
    if (choices.length !== 4) continue;
    const { error } = await supabase.rpc('qz_add_question', {
      p_contest_id: contestId,
      p_body: String(it?.body || ''),
      p_choices: choices,
      p_correct: Number.parseInt(it?.correct, 10) || 1,
      p_criterion: String(it?.criterion || ''),
      p_evidence: String(it?.evidence || ''),
      p_evidence_source: String(it?.evidence_source || ''),
      p_origin: 'ai',
    });
    if (!error) count += 1;
  }
  if (count === 0) return fail('저장할 수 있는 초안이 없음');
  return NextResponse.json({ ok: true, count });
}
