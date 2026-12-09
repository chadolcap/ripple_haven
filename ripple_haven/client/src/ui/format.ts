/** 숫자 축약 표기 (1.2K, 3.4M ...) */
export function FormatNumber(n: number): string {
  const v = Math.floor(n);
  if (v < 1000) {
    return String(v);
  }
  // 2026-12-09: 1만 미만은 줄이지 않고 그대로 (예: 1,999) — 「2.0K」로 보이는데 2,000 G 해금이 안 되는 혼동 방지
  if (v < 10000) {
    return `${Math.floor(v / 1000)},${String(v % 1000).padStart(3, '0')}`;
  }
  const units = ['K', 'M', 'B', 'T'];
  let x = v;
  let i = -1;
  while (x >= 1000 && i < units.length - 1) {
    x /= 1000;
    i++;
  }
  // 반올림하면 실제보다 크게 보일 수 있어(1,951 → 2.0K) 소수 첫째 자리에서 내림한다
  const tenths = Math.floor(v / (Math.pow(1000, i + 1) / 10)); // 정수 나눗셈으로 내림 (x * 10 의 소수 오차 방지)
  return `${x >= 100 ? Math.floor(x) : (tenths / 10).toFixed(1)}${units[i]}`;
}

/** 초 → "3시간 12분" / "4분 10초" */
export function FormatDuration(sec: number): string {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}시간 ${m}분`;
  }
  if (m > 0) {
    return `${m}분 ${r}초`;
  }
  return `${r}초`;
}

export function EscapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
}
