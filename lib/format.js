export function kst(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

// 시각 칸 값 → 한국 시각으로 해석한 ISO 문자열. 시간대가 적혀 있으면 그대로 쓴다.
export function parseKst(value) {
  const s = String(value || '').trim();
  if (!s) return null;
  let text = s;
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  if (!hasZone) {
    const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/);
    if (!m) return null;
    text = `${m[1]}T${m[2]}${m[3] || ':00'}+09:00`;
  }
  const d = new Date(text);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function isUuid(s) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ''));
}

// 리뷰 [6]: DB가 낸 「막힘」 안내만 그대로 보이고, 그 밖의 내부 오류 문구는 숨긴다
export function blockedMessage(error) {
  const m = (error && error.message) || '';
  if (m.startsWith('막힘')) return m;
  if (m) console.error('[db error]', m);
  return '막힘: 요청을 처리하지 못했습니다';
}
