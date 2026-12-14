'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveSource, addQuestion, approveQuestion, deleteQuestion, updateDraft } from '../actions';

const EMPTY = { body: '', c1: '', c2: '', c3: '', c4: '', correct: '1', criterion: '', evidence: '', evidenceSource: '' };

function DraftCard({ q, started, onResult, refresh }) {
  const [criterion, setCriterion] = useState(q.criterion || '');
  const [evidence, setEvidence] = useState(q.evidence || '');
  const [evidenceSource, setEvidenceSource] = useState(q.evidence_source || '');
  const [busy, setBusy] = useState(false);

  async function run(fn) {
    onResult('');
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (!r.ok) onResult(r.message);
    refresh();
  }

  return (
    <div className={`draft${q.approved ? ' approved' : ''}`}>
      <p><strong>{q.body}</strong> {q.origin === 'ai' && <span className="badge">AI 초안</span>}{' '}
        <span className="badge">{q.approved ? '승인됨' : '초안'}</span></p>
      <ol>
        {q.choices.map((c, i) => (
          <li key={i}>{c}{q.correct_choice === i + 1 ? ' ✔(정답)' : ''}</li>
        ))}
      </ol>
      {q.approved ? (
        <p className="muted">판단 기준: {q.criterion || '-'} · 근거: {q.evidence} · 출처: {q.evidence_source}</p>
      ) : (
        <>
          {!started && (
            <div>
              <label className="field">판단 기준(최상급 표현이 있으면 필수)
                <input value={criterion} onChange={(e) => setCriterion(e.target.value)} />
              </label>
              <label className="field">근거 문장(자료에서 그대로)
                <input value={evidence} onChange={(e) => setEvidence(e.target.value)} />
              </label>
              <label className="field">근거의 출처
                <input value={evidenceSource} onChange={(e) => setEvidenceSource(e.target.value)} />
              </label>
            </div>
          )}
          {started ? (
            <p className="muted">대회가 시작되어 승인할 수 없습니다.</p>
          ) : (
            <div className="row">
              <button type="button" className="secondary" disabled={busy}
                onClick={() => run(() => updateDraft(q.id, criterion, evidence, evidenceSource))}>
                기준·근거 저장
              </button>
              <button type="button" data-testid="question-approve" disabled={busy}
                onClick={() => run(() => approveQuestion(q.id))}>
                승인
              </button>
            </div>
          )}
        </>
      )}
      {!started && (
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" className="danger" disabled={busy}
            onClick={() => run(() => deleteQuestion(q.id))}>
            삭제
          </button>
        </div>
      )}
    </div>
  );
}

export default function SetterPanel({ contestId, started, sourceText, questions }) {
  const router = useRouter();
  const [source, setSource] = useState(sourceText);
  const [savedSource, setSavedSource] = useState(sourceText);
  const [f, setF] = useState(EMPTY);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const refresh = () => router.refresh();

  async function onSaveSource() {
    setMsg('');
    setBusy(true);
    const r = await saveSource(contestId, source);
    setBusy(false);
    if (!r.ok) setMsg(r.message);
    else {
      setSavedSource(source);
      setMsg('자료를 저장했습니다.');
    }
  }

  async function onSaveQuestion(e) {
    e.preventDefault();
    setMsg('');
    setBusy(true);
    // 자료 칸이 바뀌었으면 문항과 함께 저장한다
    if (source !== savedSource) {
      const s = await saveSource(contestId, source);
      if (!s.ok) {
        setBusy(false);
        setMsg(s.message);
        return;
      }
      setSavedSource(source);
    }
    const r = await addQuestion(contestId, {
      body: f.body,
      choices: [f.c1, f.c2, f.c3, f.c4],
      correct: f.correct,
      criterion: f.criterion,
      evidence: f.evidence,
      evidenceSource: f.evidenceSource,
    });
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      return;
    }
    setF(EMPTY);
    setMsg('초안으로 저장했습니다. 아래 초안 목록에서 승인하세요.');
    refresh();
  }

  async function onAiDraft() {
    setMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/ai-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contestId, source }),
      });
      const r = await res.json().catch(() => ({ ok: false }));
      if (!r.ok) {
        setMsg(r.message || '실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 입력해 주세요.');
      } else {
        setSavedSource(source);
        setMsg(`AI 초안 ${r.count}개를 만들었습니다. 아래 초안 목록에서 근거를 확인하고 승인하세요.`);
        refresh();
      }
    } catch {
      setMsg('실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 입력해 주세요.');
    }
    setBusy(false);
  }

  const drafts = questions.filter((q) => !q.approved);
  const approved = questions.filter((q) => q.approved);

  return (
    <>
      <div className="card">
        <h3>출제자 패널</h3>
        {msg && <p className="result" data-testid="result">{msg}</p>}
        {started ? (
          <p className="muted">대회가 시작되어 자료·문항·승인을 더 이상 바꿀 수 없습니다.</p>
        ) : (
          <>
            <h4>1. 대회 자료</h4>
            <label className="field">
              자료(글을 붙여 넣으세요. 근거 문장은 이 자료에 그대로 있어야 승인됩니다)
              <textarea data-testid="source-text" value={source} onChange={(e) => setSource(e.target.value)} />
            </label>
            <div className="row">
              <button type="button" data-testid="source-save" onClick={onSaveSource} disabled={busy}>자료 저장</button>
              <button type="button" data-testid="ai-draft" onClick={onAiDraft} disabled={busy}>
                {busy ? '처리 중…' : 'AI로 문항 초안 만들기'}
              </button>
            </div>

            <h4>2. 문항 직접 넣기</h4>
            <form onSubmit={onSaveQuestion}>
              <label className="field">본문
                <textarea data-testid="question-body" value={f.body} onChange={set('body')} required />
              </label>
              {[1, 2, 3, 4].map((n) => (
                <label className="field" key={n}>선택지 {n}
                  <input data-testid={`question-choice-${n}`} value={f[`c${n}`]} onChange={set(`c${n}`)} required />
                </label>
              ))}
              <label className="field">정답 번호
                <select data-testid="question-correct" value={f.correct} onChange={set('correct')}>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                </select>
              </label>
              <label className="field">판단 기준(「가장·최초·최고·제일·최대·최소」가 있으면 필수: 무엇으로 잰 것인지, 언제 기준인지)
                <input data-testid="question-criterion" value={f.criterion} onChange={set('criterion')} />
              </label>
              <label className="field">근거 문장(자료에서 그대로 따옴)
                <input data-testid="question-evidence" value={f.evidence} onChange={set('evidence')} />
              </label>
              <label className="field">근거의 출처(자료를 어디서 가져왔는지)
                <input data-testid="question-evidence-source" value={f.evidenceSource} onChange={set('evidenceSource')} />
              </label>
              <button type="submit" data-testid="question-save" disabled={busy}>초안으로 저장</button>
            </form>
          </>
        )}
      </div>

      <div className="card">
        <h3>초안 ({drafts.length}개)</h3>
        {drafts.length === 0 && <p className="muted">초안이 없습니다.</p>}
        {drafts.map((q) => (
          <DraftCard key={q.id} q={q} started={started} onResult={setMsg} refresh={refresh} />
        ))}
        <h3>승인한 문항 ({approved.length}개, 응시하려면 5~20개)</h3>
        {approved.map((q) => (
          <DraftCard key={q.id} q={q} started={started} onResult={setMsg} refresh={refresh} />
        ))}
      </div>
    </>
  );
}
