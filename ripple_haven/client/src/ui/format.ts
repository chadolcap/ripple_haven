/** 숫자 축약 표기 (1.2K, 3.4M ...) */
export function FormatNumber(n: number): string {
  const v = Math.floor(n);
  if (v < 1000) {
    return String(v);
  }
  const units = ['K', 'M', 'B', 'T'];
  let x = v;
  let i = -1;
  while (x >= 1000 && i < units.length - 1) {
    x /= 1000;
    i++;
  }
  return `${x >= 100 ? Math.floor(x) : x.toFixed(1)}${units[i]}`;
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
