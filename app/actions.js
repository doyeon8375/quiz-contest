'use server';

import { redirect } from 'next/navigation';
import { createClient } from '../lib/supabase-server';
import { parseKst, isUuid, blockedMessage } from '../lib/format';

// ---------- 로그인 ----------
export async function signInWithEmail(email, password) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(email || '').trim(),
    password: String(password || ''),
  });
  if (error) return { ok: false, message: '막힘: 이메일이나 비밀번호가 맞지 않습니다' };
  return { ok: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}

export async function setMyRole(role, displayName) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_set_my_role', {
    p_role: role,
    p_display_name: String(displayName || ''),
  });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true };
}

// ---------- 출제자 ----------
export async function createContest(title, startsRaw, endsRaw) {
  const starts = parseKst(startsRaw);
  const ends = parseKst(endsRaw);
  if (!starts || !ends) return { ok: false, message: '막힘: 시각 형식이 올바르지 않습니다' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_create_contest', {
    p_title: String(title || ''),
    p_starts_at: starts,
    p_ends_at: ends,
  });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true, id: data };
}

export async function saveSource(contestId, text) {
  if (!isUuid(contestId)) return { ok: false, message: '막힘: 대회가 없습니다' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_save_source', { p_contest_id: contestId, p_text: String(text || '') });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true };
}

export async function addQuestion(contestId, q) {
  if (!isUuid(contestId)) return { ok: false, message: '막힘: 대회가 없습니다' };
  // 리뷰 [7]: 서버 액션은 누구나 직접 부를 수 있으므로 형태를 먼저 검사한다
  if (!q || typeof q !== 'object' || !Array.isArray(q.choices) || q.choices.length !== 4)
    return { ok: false, message: '막힘: 문항 형식이 올바르지 않습니다' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_add_question', {
    p_contest_id: contestId,
    p_body: String(q.body || ''),
    p_choices: (q.choices || []).map((c) => String(c || '')),
    p_correct: Number.parseInt(q.correct, 10) || 0,
    p_criterion: String(q.criterion || ''),
    p_evidence: String(q.evidence || ''),
    p_evidence_source: String(q.evidenceSource || ''),
    p_origin: 'manual',
  });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true };
}

export async function updateDraft(questionId, criterion, evidence, evidenceSource) {
  if (!isUuid(questionId)) return { ok: false, message: '막힘: 문항이 없습니다' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_update_draft', {
    p_question_id: questionId,
    p_criterion: String(criterion || ''),
    p_evidence: String(evidence || ''),
    p_evidence_source: String(evidenceSource || ''),
  });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true };
}

export async function approveQuestion(questionId) {
  if (!isUuid(questionId)) return { ok: false, message: '막힘: 문항이 없습니다' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_approve_question', { p_question_id: questionId });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true };
}

export async function deleteQuestion(questionId) {
  if (!isUuid(questionId)) return { ok: false, message: '막힘: 문항이 없습니다' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_delete_question', { p_question_id: questionId });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true };
}

// ---------- 응시자 ----------
export async function startAttempt(contestId) {
  if (!isUuid(contestId)) return { ok: false, message: '막힘: 대회가 없습니다' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_start_attempt', { p_contest_id: contestId });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true };
}

export async function submitAnswers(contestId, answers) {
  if (!isUuid(contestId)) return { ok: false, message: '막힘: 대회가 없습니다' };
  if (answers !== null && answers !== undefined && typeof answers !== 'object')
    return { ok: false, message: '막힘: 답안 형식이 올바르지 않습니다' };
  const clean = {};
  for (const [k, v] of Object.entries(answers || {})) {
    if (isUuid(k) && /^[1-4]$/.test(String(v))) clean[k] = Number(v);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_submit', { p_contest_id: contestId, p_answers: clean });
  if (error) return { ok: false, message: blockedMessage(error) };
  return { ok: true, late: !!data?.late, score: data?.score ?? 0 };
}

export async function recordLeave(contestId) {
  if (!isUuid(contestId)) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_record_leave', { p_contest_id: contestId });
  if (error) return { ok: false };
  return { ok: true, count: data };
}
