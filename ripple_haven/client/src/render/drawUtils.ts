import type { Vec2 } from '../core/iso';

/**
 * 무광 클레이(Clay) 질감 표현용 그리기 유틸
 * - 반사광 없이 좌상단이 살짝 밝고 우하단이 살짝 어두운 부드러운 그라데이션만 사용
 */

const shade_cache = new Map<string, string>();

export function HexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h;
  const v = parseInt(full, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** amt > 0 밝게 / amt < 0 어둡게 (-1 ~ 1) */
export function Shade(hex: string, amt: number): string {
  const key = hex + '|' + amt;
  const cached = shade_cache.get(key);
  if (cached) {
    return cached;
  }
  const [r, g, b] = HexToRgb(hex);
  const target = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const mix = (ch: number) => Math.round(ch + (target - ch) * p);
  const out = `rgb(${mix(r)},${mix(g)},${mix(b)})`;
  shade_cache.set(key, out);
  return out;
}

export function Rgba(hex: string, alpha: number): string {
  const [r, g, b] = HexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function RoundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function PolygonPath(ctx: CanvasRenderingContext2D, pts: Vec2[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
}

export function FillPolygon(ctx: CanvasRenderingContext2D, pts: Vec2[], fill: string | CanvasGradient): void {
  PolygonPath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** 클레이 느낌의 구체 */
export function FillClayCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, Shade(color, 0.28));
  g.addColorStop(0.65, color);
  g.addColorStop(1, Shade(color, -0.14));
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

/** 클레이 느낌의 타원 */
export function FillClayEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  const r = Math.max(rx, ry);
  const g = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, Shade(color, 0.26));
  g.addColorStop(0.65, color);
  g.addColorStop(1, Shade(color, -0.14));
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

/** 클레이 느낌의 둥근 사각형 */
export function FillClayRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string): void {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, Shade(color, 0.2));
  g.addColorStop(0.55, color);
  g.addColorStop(1, Shade(color, -0.12));
  RoundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = g;
  ctx.fill();
}

export function FillEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** 바닥 그림자 (부드러운 타원) */
export function DrawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha: number = 0.16): void {
  FillEllipse(ctx, x, y, rx, ry, `rgba(40, 60, 30, ${alpha})`);
}

export const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
export const UI_FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';
