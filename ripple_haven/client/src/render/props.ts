import { WorldToScreen, type Vec2 } from '../core/iso';
import { DOCK_Z, TILE_Z } from '../data/mapLayout';
import {
  DrawShadow,
  FillClayCircle,
  FillClayEllipse,
  FillClayRoundRect,
  FillEllipse,
  FillPolygon,
  RoundRectPath,
  Shade,
} from './drawUtils';

/**
 * ※ 이 파일의 그리기 함수는 PNG 생성 도구(src/tools/spriteExport.ts)의 원본 그림이다.
 *    게임 화면은 public/assets/props/*.png 를 사용한다.
 *
 * 환경 소품 그리기 — 모든 함수는 (x, y) = 소품의 발 위치(보드 좌표) 기준
 * 둥글고 단순한 토이/디오라마 형태를 목표로 한다.
 */

const PINE_COLORS: [string, string][] = [
  ['#9ad24c', '#74b23a'], // 연둣빛
  ['#4f9a52', '#3a7d42'], // 차분한 진녹색
];

/** 침엽수 한 층 (둥근 삼각형) */
function DrawPineTier(ctx: CanvasRenderingContext2D, x: number, base_y: number, w: number, h: number, light: string, dark: string): void {
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, Shade(light, 0.12));
  g.addColorStop(0.5, light);
  g.addColorStop(1, dark);
  ctx.beginPath();
  ctx.moveTo(x, base_y - h);
  ctx.quadraticCurveTo(x + w * 0.2, base_y - h * 0.5, x + w / 2, base_y - 3);
  ctx.quadraticCurveTo(x + w / 2 + 1, base_y + 4, x + w * 0.25, base_y + 4);
  ctx.quadraticCurveTo(x, base_y + 7, x - w * 0.25, base_y + 4);
  ctx.quadraticCurveTo(x - w / 2 - 1, base_y + 4, x - w / 2, base_y - 3);
  ctx.quadraticCurveTo(x - w * 0.2, base_y - h * 0.5, x, base_y - h);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = g;
  ctx.stroke();
}

export function DrawPine(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number, s: number): void {
  const [light, dark] = PINE_COLORS[variant % PINE_COLORS.length];
  DrawShadow(ctx, x + 3 * s, y + 1, 17 * s, 7 * s, 0.2);
  FillClayRoundRect(ctx, x - 4 * s, y - 16 * s, 8 * s, 17 * s, 3 * s, '#8a5a3a');
  const tiers = [
    { w: 42, h: 30, base: -12 },
    { w: 34, h: 27, base: -30 },
    { w: 24, h: 24, base: -47 },
  ];
  for (const tier of tiers) {
    DrawPineTier(ctx, x, y + tier.base * s, tier.w * s, tier.h * s, light, dark);
  }
}

/** 삼각 프리즘 텐트 — 정면은 화면 좌하향(+row), 측면 경사는 오른쪽. back = 뒷면(문 대신 이음선·창) */
export function DrawTent(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, back: boolean = false): void {
  DrawShadow(ctx, x + 8, y + 2, 30, 12, 0.18);
  const l = { x: x - 26, y: y + 1 };
  const r = { x: x + 4, y: y + 16 };
  const apex = { x: x - 11, y: y - 30 };
  const back_r = { x: r.x + 26, y: r.y - 13 };
  const back_apex = { x: apex.x + 26, y: apex.y - 13 };

  // 측면 경사면
  const side = ctx.createLinearGradient(apex.x, apex.y, r.x, r.y);
  side.addColorStop(0, Shade(color, -0.02));
  side.addColorStop(1, Shade(color, -0.2));
  FillPolygon(ctx, [r, back_r, back_apex, apex], side);

  // 정면 삼각형
  const front = ctx.createLinearGradient(l.x, l.y, apex.x, apex.y);
  front.addColorStop(0, Shade(color, 0.12));
  front.addColorStop(1, Shade(color, 0.22));
  ctx.lineJoin = 'round';
  FillPolygon(ctx, [l, r, apex], front);

  const mid = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
  if (back) {
    // 뒷면: 가운데 이음선 + 둥근 환기창
    ctx.strokeStyle = Shade(color, -0.25);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.stroke();
    const win = { x: mid.x + (apex.x - mid.x) * 0.55, y: mid.y + (apex.y - mid.y) * 0.55 };
    FillClayCircle(ctx, win.x, win.y, 4.2, Shade(color, -0.35));
    FillClayCircle(ctx, win.x - 0.8, win.y - 0.8, 2.2, Shade(color, 0.3));
  } else {
    // 문 (어두운 삼각형)
    const door_l = { x: l.x + (r.x - l.x) * 0.3, y: l.y + (r.y - l.y) * 0.3 };
    const door_r = { x: l.x + (r.x - l.x) * 0.7, y: l.y + (r.y - l.y) * 0.7 };
    const door_top = { x: mid.x + (apex.x - mid.x) * 0.62, y: mid.y + (apex.y - mid.y) * 0.62 };
    FillPolygon(ctx, [door_l, door_r, door_top], Shade(color, -0.45));
  }

  // 능선 하이라이트
  ctx.strokeStyle = Shade(color, 0.35);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(apex.x, apex.y);
  ctx.lineTo(back_apex.x, back_apex.y);
  ctx.stroke();

  // 말뚝
  FillClayCircle(ctx, l.x - 3, l.y + 2, 2.2, '#9a6a44');
  FillClayCircle(ctx, back_r.x + 3, back_r.y + 1, 2.2, '#9a6a44');
}

export function DrawRock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const w = 30 * s;
  const h = 22 * s;
  DrawShadow(ctx, x, y + 1, w * 0.6, h * 0.25, 0.2);
  FillClayRoundRect(ctx, x - w / 2, y - h, w, h, 9 * s, '#b4aaa0');
  // 윗면 (밝은 면)
  RoundRectPath(ctx, x - w / 2 + 3 * s, y - h + 2 * s, w - 8 * s, h * 0.38, 6 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  // 오른쪽 면 음영
  RoundRectPath(ctx, x + w * 0.1, y - h * 0.7, w * 0.38, h * 0.66, 6 * s);
  ctx.fillStyle = 'rgba(70,60,50,0.12)';
  ctx.fill();
}

export function DrawMushroom(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, s: number): void {
  DrawShadow(ctx, x, y, 8 * s, 3 * s);
  FillClayRoundRect(ctx, x - 3 * s, y - 10 * s, 6 * s, 10 * s, 2.5 * s, '#f3e6cf');
  ctx.beginPath();
  ctx.ellipse(x, y - 10 * s, 10 * s, 8 * s, 0, Math.PI, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(x - 10 * s, y - 18 * s, x + 10 * s, y - 8 * s);
  g.addColorStop(0, Shade(color, 0.2));
  g.addColorStop(1, Shade(color, -0.1));
  ctx.fillStyle = g;
  ctx.fill();
  FillEllipse(ctx, x - 4 * s, y - 14 * s, 1.8 * s, 1.4 * s, 'rgba(255,255,255,0.85)');
  FillEllipse(ctx, x + 3 * s, y - 15 * s, 1.4 * s, 1.1 * s, 'rgba(255,255,255,0.85)');
}

export function DrawFlower(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, t: number, s: number = 1): void {
  const sway = Math.sin(t * 1.6 + x * 0.07) * 1.2;
  ctx.strokeStyle = '#5fa040';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + sway * 0.5, y - 6 * s, x + sway, y - 11 * s);
  ctx.stroke();
  FillEllipse(ctx, x + 3, y - 5 * s, 3 * s, 1.5 * s, '#77b84a');
  const cx = x + sway;
  const cy = y - 13 * s;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    FillClayCircle(ctx, cx + Math.cos(a) * 3.2 * s, cy + Math.sin(a) * 2.6 * s, 2.6 * s, color);
  }
  FillClayCircle(ctx, cx, cy, 1.8 * s, '#ffd84a');
}

export function DrawBush(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, with_flowers: boolean, t: number): void {
  DrawShadow(ctx, x, y + 1, 20 * s, 7 * s, 0.18);
  FillClayCircle(ctx, x - 9 * s, y - 8 * s, 9 * s, '#6fb544');
  FillClayCircle(ctx, x + 9 * s, y - 8 * s, 9 * s, '#64a93e');
  FillClayCircle(ctx, x, y - 14 * s, 11 * s, '#7cc24e');
  if (with_flowers) {
    const colors = ['#f58bb0', '#ffd23f', '#b58cf0', '#ffffff'];
    const spots: Vec2[] = [
      { x: -8, y: -12 },
      { x: 4, y: -20 },
      { x: 10, y: -10 },
      { x: -2, y: -8 },
      { x: -5, y: -19 },
    ];
    spots.forEach((p, i) => {
      const bob = Math.sin(t * 2 + i) * 0.5;
      FillClayCircle(ctx, x + p.x * s, y + (p.y + bob) * s, 2.4 * s, colors[i % colors.length]);
    });
  }
}

export function DrawCampfire(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  DrawCampfireBase(ctx, x, y);
  DrawCampfireFlame(ctx, x, y, 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 21) * 0.05);
}

/** 모닥불 받침 (불빛 + 돌 테두리 + 장작) */
export function DrawCampfireBase(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  // 은은한 불빛
  const glow = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, 34);
  glow.addColorStop(0, 'rgba(255,190,90,0.35)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y - 6, 34, 0, Math.PI * 2);
  ctx.fill();

  // 돌 테두리
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    FillClayEllipse(ctx, x + Math.cos(a) * 11, y + Math.sin(a) * 5.5, 4, 3, '#a7a19a');
  }
  // 장작
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#8a5a36';
  ctx.beginPath();
  ctx.moveTo(x - 8, y + 1);
  ctx.lineTo(x + 7, y - 4);
  ctx.moveTo(x - 7, y - 4);
  ctx.lineTo(x + 8, y + 1);
  ctx.stroke();
}

/** 모닥불 불꽃 — flick 은 세로 배율(흔들림) */
export function DrawCampfireFlame(ctx: CanvasRenderingContext2D, x: number, y: number, flick: number): void {
  // 불꽃 (흔들림)
  const Flame = (h: number, w: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(x, y - 2 - h);
    ctx.bezierCurveTo(x + w, y - 2 - h * 0.45, x + w * 0.8, y - 1, x, y - 1);
    ctx.bezierCurveTo(x - w * 0.8, y - 1, x - w, y - 2 - h * 0.45, x, y - 2 - h);
    ctx.fillStyle = color;
    ctx.fill();
  };
  Flame(20 * flick, 8, '#ff8a3a');
  Flame(13 * flick, 5.5, '#ffc24a');
  Flame(7 * flick, 3, '#fff2b0');
}

export function DrawStump(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 1, 11, 4);
  FillClayRoundRect(ctx, x - 9, y - 12, 18, 13, 4, '#9a6a44');
  FillEllipse(ctx, x, y - 12, 9, 4, '#e2bf8c');
  ctx.strokeStyle = 'rgba(150,100,60,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y - 12, 5, 2.2, 0, 0, Math.PI * 2);
  ctx.stroke();
}

export function DrawBucket(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 1, 10, 4);
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 15);
  ctx.lineTo(x + 9, y - 15);
  ctx.lineTo(x + 7, y);
  ctx.quadraticCurveTo(x, y + 3, x - 7, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(x - 9, 0, x + 9, 0);
  g.addColorStop(0, '#d6dde3');
  g.addColorStop(1, '#a4afb8');
  ctx.fillStyle = g;
  ctx.fill();
  FillEllipse(ctx, x, y - 15, 9, 3.5, '#7f8c96');
  // 안에 든 물고기 머리
  FillClayEllipse(ctx, x - 3, y - 17, 3, 2, '#7d95a8');
  FillClayEllipse(ctx, x + 3, y - 16.5, 3, 2, '#8aa2b4');
  // 손잡이
  ctx.strokeStyle = '#9a6a44';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y - 15, 10, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
}

export function DrawShell(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, 6, Math.PI * 1.1, Math.PI * 1.9);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = Shade(color, -0.15);
  ctx.lineWidth = 0.8;
  for (let i = 1; i < 4; i++) {
    const a = Math.PI * (1.1 + i * 0.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
    ctx.stroke();
  }
}

export function DrawStarfish(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 7 : 3;
    const px = x + Math.cos(a) * r;
    const py = y - 3 + Math.sin(a) * r * 0.6;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = '#f2845a';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#f2845a';
  ctx.fill();
  ctx.stroke();
}

/** 고지대(col,row) 타일 정면에서 연못으로 떨어지는 폭포 + 윗면 개울 */
export function DrawWaterfall(ctx: CanvasRenderingContext2D, col: number, row: number, t: number): void {
  const top_z = TILE_Z.h;
  const pond_z = TILE_Z.p;
  const left = col + 0.22;
  const right = col + 0.78;

  // 고지대 위 개울 (뒤쪽 2칸에서 흘러옴)
  const stream: Vec2[] = [
    WorldToScreen(left, row - 2, top_z),
    WorldToScreen(right, row - 2, top_z),
    WorldToScreen(right, row + 1, top_z),
    WorldToScreen(left, row + 1, top_z),
  ];
  FillPolygon(ctx, stream, '#7ad8ef');

  // 떨어지는 물줄기
  const fall: Vec2[] = [
    WorldToScreen(left, row + 1, top_z),
    WorldToScreen(right, row + 1, top_z),
    WorldToScreen(right, row + 1, pond_z),
    WorldToScreen(left, row + 1, pond_z),
  ];
  const g = ctx.createLinearGradient(0, fall[0].y, 0, fall[2].y);
  g.addColorStop(0, '#8fe2f4');
  g.addColorStop(1, '#5cc6e6');
  FillPolygon(ctx, fall, g);

  // 흐르는 하얀 물결 줄
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(fall[0].x, fall[0].y);
  for (let i = 1; i < fall.length; i++) {
    ctx.lineTo(fall[i].x, fall[i].y);
  }
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const fall_h = fall[3].y - fall[0].y;
  for (let i = 0; i < 4; i++) {
    const k = (i + 0.5) / 4;
    const px = fall[0].x + (fall[1].x - fall[0].x) * k;
    const py0 = fall[0].y + (fall[1].y - fall[0].y) * k;
    const phase = (t * 0.9 + i * 0.37) % 1;
    const sy = py0 + phase * fall_h;
    ctx.beginPath();
    ctx.moveTo(px, sy);
    ctx.lineTo(px, sy + 7);
    ctx.stroke();
  }
  ctx.restore();

  // 물보라 거품
  const base = WorldToScreen(col + 0.5, row + 1.15, pond_z);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI;
    const pulse = 1 + Math.sin(t * 4 + i) * 0.15;
    FillClayCircle(ctx, base.x - 14 + i * 7, base.y + Math.sin(a) * 2, 4.5 * pulse, '#ffffff');
  }
}

/** 부두 상판 + 기둥 */
export function DrawDockTile(ctx: CanvasRenderingContext2D, col: number, row: number): void {
  const water_z = TILE_Z.d;
  const z = DOCK_Z;
  const wood = '#b07a4c';
  const posts: Vec2[] = [
    { x: col + 0.12, y: row + 0.88 },
    { x: col + 0.88, y: row + 0.88 },
    { x: col + 0.88, y: row + 0.12 },
  ];
  for (const p of posts) {
    const top = WorldToScreen(p.x, p.y, z);
    const bottom = WorldToScreen(p.x, p.y, water_z - 0.1);
    FillClayRoundRect(ctx, top.x - 3, top.y - 2, 6, bottom.y - top.y + 3, 2.5, '#8a5a36');
  }
  // 상판 두께(앞면)
  const thick = 0.14;
  FillPolygon(ctx, [
    WorldToScreen(col, row + 1, z),
    WorldToScreen(col + 1, row + 1, z),
    WorldToScreen(col + 1, row + 1, z - thick),
    WorldToScreen(col, row + 1, z - thick),
  ], Shade(wood, -0.15));
  FillPolygon(ctx, [
    WorldToScreen(col + 1, row, z),
    WorldToScreen(col + 1, row + 1, z),
    WorldToScreen(col + 1, row + 1, z - thick),
    WorldToScreen(col + 1, row, z - thick),
  ], Shade(wood, -0.28));
  // 상판
  FillPolygon(ctx, [
    WorldToScreen(col, row, z),
    WorldToScreen(col + 1, row, z),
    WorldToScreen(col + 1, row + 1, z),
    WorldToScreen(col, row + 1, z),
  ], wood);
  // 판자 줄
  ctx.strokeStyle = Shade(wood, -0.22);
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const a = WorldToScreen(col + i / 4, row, z);
    const b = WorldToScreen(col + i / 4, row + 1, z);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

/** 낚시찌 — bite 이면 물속으로 쏙 들어가며 파문 */
export function DrawBobber(ctx: CanvasRenderingContext2D, p: Vec2, t: number, bite: boolean): void {
  const sink = bite ? 3 + Math.abs(Math.sin(t * 14)) * 3 : Math.sin(t * 3) * 1.2;
  const ring_phase = (t * (bite ? 1.8 : 0.7)) % 1;
  ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - ring_phase)})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 4 + ring_phase * (bite ? 14 : 9), 2 + ring_phase * (bite ? 7 : 4.5), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x - 8, p.y - 20, 16, 20.5);
  ctx.clip();
  FillClayCircle(ctx, p.x, p.y - 3 + sink, 3.6, '#ffffff');
  ctx.beginPath();
  ctx.arc(p.x, p.y - 3 + sink, 3.6, Math.PI, 0);
  ctx.fillStyle = '#e8473f';
  ctx.fill();
  ctx.restore();
}

// ── 꾸미기 데코 (기준점 = footprint 중심) ──
// back = false: 앞면 (rotation 0, 반전하면 1) / back = true: 뒷면 (rotation 2, 반전하면 3)

/** 데코 기준점에서 (a = col 방향, b = row 방향, h = 높이px) 만큼 떨어진 점 */
function IsoPt(x: number, y: number, a: number, b: number, h: number): Vec2 {
  return { x: x + (a - b) * 32, y: y + (a + b) * 16 - h };
}

/** 아이소 상자 — ha/hb: col/row 방향 반폭(타일 단위), h: 높이, lift: 바닥에서 띄운 높이 */
function DrawIsoBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ha: number,
  hb: number,
  h: number,
  top: string,
  left: string,
  right: string,
  lift: number = 0,
): void {
  const P = (a: number, b: number, z: number) => IsoPt(x, y, a, b, z + lift);
  FillPolygon(ctx, [P(-ha, hb, 0), P(ha, hb, 0), P(ha, hb, h), P(-ha, hb, h)], left); // +row 면 (화면 왼쪽 앞)
  FillPolygon(ctx, [P(ha, -hb, 0), P(ha, hb, 0), P(ha, hb, h), P(ha, -hb, h)], right); // +col 면 (화면 오른쪽 앞)
  FillPolygon(ctx, [P(-ha, -hb, h), P(ha, -hb, h), P(ha, hb, h), P(-ha, hb, h)], top);
}

/** 통나무 벤치 (1×1, col 방향으로 조금 긴 벤치 — 예전 2×1 에서 길이만 줄임). 뒷면은 등받이가 앉는 판 앞을 가린다 */
export function DrawBench(ctx: CanvasRenderingContext2D, x: number, y: number, back_view: boolean = false): void {
  DrawShadow(ctx, x, y + 2, 20, 10);
  const DrawBackrest = () => {
    const back = IsoPt(x, y, 0, back_view ? 0.2 : -0.2, 0);
    // 등받이 기둥 + 등받이
    for (const a of [-0.33, 0.33]) {
      const p = IsoPt(back.x, back.y, a, 0, 0);
      DrawIsoBox(ctx, p.x, p.y, 0.05, 0.04, 26, '#8a5d36', '#7a5030', '#6a4528');
    }
    DrawIsoBox(ctx, back.x, back.y, 0.4, 0.04, 8, back_view ? '#c48d52' : '#d39a5c', back_view ? '#9a6a40' : '#b07a4a', '#9a6a40', 16);
  };
  if (!back_view) {
    DrawBackrest();
  }
  // 다리
  for (const a of [-0.31, 0.31]) {
    const p = IsoPt(x, y, a, 0.12, 0);
    DrawIsoBox(ctx, p.x, p.y, 0.05, 0.05, 9, '#8a5d36', '#7a5030', '#6a4528');
  }
  // 앉는 판
  DrawIsoBox(ctx, x, y, 0.42, 0.24, 4, '#e2ad72', '#b9824f', '#9a6a40', 9);
  ctx.strokeStyle = 'rgba(140,90,50,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const s0 = IsoPt(x, y, -0.38, 0, 13);
  const s1 = IsoPt(x, y, 0.38, 0, 13);
  ctx.moveTo(s0.x, s0.y);
  ctx.lineTo(s1.x, s1.y);
  ctx.stroke();
  if (back_view) {
    DrawBackrest();
  }
}

/** 캠핑 랜턴 (기둥에 매단 등). 뒷면은 등이 기둥 뒤쪽(왼쪽 위)에 걸려 기둥에 일부 가린다 */
export function DrawLantern(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 1, 10, 4);
  FillClayEllipse(ctx, x, y - 1, 7, 3.5, '#a19b91');
  const dir = back ? -1 : 1; // 등이 걸린 쪽
  const lx = x + 10 * dir; // 등 중심 x
  const ly = back ? -3 : 0; // 뒤쪽 등은 살짝 위(멀리)
  const DrawPole = () => {
    FillClayRoundRect(ctx, x - 2, y - 40, 4, 39, 2, '#5b4636');
    ctx.strokeStyle = '#5b4636';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - 38);
    ctx.quadraticCurveTo(x + 6 * dir, y - 42 + ly, lx, y - 38 + ly);
    ctx.stroke();
  };
  if (!back) {
    DrawPole();
  }
  // 불빛 번짐
  const g = ctx.createRadialGradient(lx, y - 28 + ly, 1, lx, y - 28 + ly, 15);
  g.addColorStop(0, 'rgba(255,214,110,0.6)');
  g.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(lx, y - 28 + ly, 15, 0, Math.PI * 2);
  ctx.fill();
  // 등
  FillClayRoundRect(ctx, lx - 5, y - 34 + ly, 10, 12, 3, back ? '#f2c75a' : '#ffd76b');
  ctx.strokeStyle = '#6a4f3a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(lx, y - 34 + ly);
  ctx.lineTo(lx, y - 22 + ly);
  ctx.stroke();
  FillPolygon(ctx, [{ x: lx - 6, y: y - 34 + ly }, { x: lx + 6, y: y - 34 + ly }, { x: lx, y: y - 39 + ly }], '#6a4f3a');
  FillClayRoundRect(ctx, lx - 4, y - 23 + ly, 8, 2.5, 1, '#6a4f3a');
  if (back) {
    DrawPole();
  }
}

/** 꽃 화단 (나무 화분 상자). 뒷면은 꽃 배치가 반대(180° 회전)이고 앞판에 이름표가 없다 */
export function DrawFlowerBed(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 2, 22, 8);
  DrawIsoBox(ctx, x, y, 0.38, 0.38, 7, '#7a5232', back ? '#b48050' : '#c08a56', '#a87444');
  const flowers: [number, number, string][] = [
    [-0.18, -0.18, '#f58bb0'],
    [0.16, -0.14, '#ffcf3f'],
    [0, 0, '#ffffff'],
    [-0.14, 0.16, '#b58cf0'],
    [0.17, 0.17, '#ef5b5b'],
  ];
  if (back) {
    // 180° 회전: 위치를 반대로 돌리고, 뒤쪽 꽃부터 그리도록 순서도 뒤집는다
    for (const f of flowers) {
      f[0] = -f[0];
      f[1] = -f[1];
    }
    flowers.reverse();
  }
  for (const [a, b, color] of flowers) {
    const p = IsoPt(x, y, a, b, 7);
    DrawFlower(ctx, p.x, p.y, color, 0, 0.72);
  }
}

/** 안내 표지판 (화살표 판자 2장). 뒷면은 화살표 방향이 반대이고 글씨 없이 못만 보이며, 기둥이 판자 앞에 온다 */
export function DrawSignpost(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 1, 9, 3.5);
  const DrawPost = () => FillClayRoundRect(ctx, x - 2, y - 33, 4, 34, 2, '#8a5d36');
  const Board = (pts: Vec2[], fill: string) => {
    FillPolygon(ctx, pts, fill);
    ctx.strokeStyle = '#9a6a40';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };
  if (back) {
    const m = (pts: Vec2[]) => pts.map((p) => ({ x: 2 * x - p.x, y: p.y })); // 좌우 반대
    Board(m([{ x: x - 11, y: y - 32 }, { x: x + 10, y: y - 32 }, { x: x + 15, y: y - 27.5 }, { x: x + 10, y: y - 23 }, { x: x - 11, y: y - 23 }]), '#cf9e66');
    Board(m([{ x: x + 10, y: y - 20 }, { x: x - 10, y: y - 20 }, { x: x - 15, y: y - 15.5 }, { x: x - 10, y: y - 11 }, { x: x + 10, y: y - 11 }]), '#c28c55');
    DrawPost();
    for (const ny of [-27.5, -15.5]) {
      FillClayCircle(ctx, x, y + ny, 1.3, '#6a4f3a');
    }
    FillClayCircle(ctx, x, y - 34, 2.6, '#7a5030');
    return;
  }
  DrawPost();
  Board([{ x: x - 11, y: y - 32 }, { x: x + 10, y: y - 32 }, { x: x + 15, y: y - 27.5 }, { x: x + 10, y: y - 23 }, { x: x - 11, y: y - 23 }], '#e8b97f');
  Board([{ x: x + 10, y: y - 20 }, { x: x - 10, y: y - 20 }, { x: x - 15, y: y - 15.5 }, { x: x - 10, y: y - 11 }, { x: x + 10, y: y - 11 }], '#d9a066');
  // 글씨 느낌의 선
  ctx.strokeStyle = 'rgba(110,70,40,0.55)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 27.5);
  ctx.lineTo(x + 7, y - 27.5);
  ctx.moveTo(x - 7, y - 15.5);
  ctx.lineTo(x + 6, y - 15.5);
  ctx.stroke();
  FillClayCircle(ctx, x, y - 34, 2.6, '#7a5030');
}

/** 대나무 통발 (누운 원통 + 부표). 뒷면은 입구 대신 막힌 끝이 보이고 부표가 앞쪽에 온다 */
export function DrawFishTrap(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 2, 17, 6.5);
  const DrawBuoy = (b: number) => {
    const tie = IsoPt(x, y, -0.1, 0, 15);
    const buoy = IsoPt(x, y, -0.2, b, 3);
    ctx.strokeStyle = '#efe2c4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tie.x, tie.y);
    ctx.quadraticCurveTo(tie.x + 4, tie.y - 8, buoy.x, buoy.y - 4);
    ctx.stroke();
    FillClayCircle(ctx, buoy.x, buoy.y - 4, 4, '#ffffff');
    ctx.beginPath();
    ctx.arc(buoy.x, buoy.y - 4, 4, Math.PI, 0);
    ctx.fillStyle = '#e8473f';
    ctx.fill();
  };
  const p0 = IsoPt(x, y, -0.3, 0, 8);
  const p1 = IsoPt(x, y, 0.3, 0, 8);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b48a55';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.stroke();
  ctx.strokeStyle = '#d2ab72';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y - 2);
  ctx.lineTo(p1.x, p1.y - 2);
  ctx.stroke();
  // 대나무 테
  ctx.strokeStyle = '#8f6a3e';
  ctx.lineWidth = 1.4;
  for (const a of [-0.24, -0.08, 0.08, 0.24]) {
    const p = IsoPt(x, y, a, 0, 8);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 2.6, 7.4, 0.46, 0, Math.PI * 2);
    ctx.stroke();
  }
  const end = IsoPt(x, y, 0.34, 0, 8);
  if (back) {
    // 막힌 끝 (엮은 마개)
    ctx.beginPath();
    ctx.ellipse(end.x, end.y, 3, 6.4, 0.46, 0, Math.PI * 2);
    ctx.fillStyle = '#c49a62';
    ctx.fill();
    ctx.strokeStyle = '#8f6a3e';
    ctx.lineWidth = 1;
    ctx.stroke();
    FillClayCircle(ctx, end.x, end.y, 1.6, '#8f6a3e');
    // 줄 + 부표 (앞쪽)
    DrawBuoy(0.36);
    return;
  }
  // 입구 (화면 앞쪽 끝)
  ctx.beginPath();
  ctx.ellipse(end.x, end.y, 3, 6.4, 0.46, 0, Math.PI * 2);
  ctx.fillStyle = '#5e4630';
  ctx.fill();
  // 줄 + 부표
  DrawBuoy(-0.36);
}

/** 모래성 (모래 둔덕 위 2단 성 + 깃발). 뒷면은 문 대신 모래 벽이 보이고 깃발이 반대쪽에 꽂힌다 */
export function DrawSandcastle(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 2, 21, 8);
  // 모래 둔덕
  FillClayEllipse(ctx, x, y - 1, 22, 10, '#ecd29a');
  const SAND_TOP = '#f6e2b0';
  const SAND_L = '#e2c584';
  const SAND_R = '#d2b170';
  // 아래층 성벽 + 톱니
  DrawIsoBox(ctx, x, y, 0.3, 0.3, 11, SAND_TOP, SAND_L, SAND_R, 2);
  // 톱니 (성벽 둘레) — 탑보다 먼 쪽 톱니 → 탑 → 가까운 쪽 톱니 순서로 그려 겹침을 맞춘다
  const Merlon = (a: number, b: number) => {
    const p = IsoPt(x, y, a, b, 0);
    DrawIsoBox(ctx, p.x, p.y, 0.06, 0.06, 3.5, SAND_TOP, SAND_L, SAND_R, 13);
  };
  for (const [a, b] of [[-0.24, -0.24], [0.04, -0.24], [-0.24, 0.04], [0.24, -0.24], [-0.24, 0.24]] as [number, number][]) {
    Merlon(a, b);
  }
  // 위층 탑
  DrawIsoBox(ctx, x, y, 0.15, 0.15, 10, SAND_TOP, SAND_L, SAND_R, 13);
  for (const [a, b] of [[0.04, 0.24], [0.24, 0.04], [0.24, 0.24]] as [number, number][]) {
    Merlon(a, b);
  }
  for (const [a, b] of [[-0.1, 0.1], [0.1, -0.1], [0.1, 0.1]] as [number, number][]) {
    const p = IsoPt(x, y, a, b, 0);
    DrawIsoBox(ctx, p.x, p.y, 0.045, 0.045, 3, SAND_TOP, SAND_L, SAND_R, 23);
  }
  // 깃발 (탑 꼭대기)
  const dir = back ? -1 : 1;
  const top = IsoPt(x, y, 0, 0, 23);
  ctx.strokeStyle = '#8a5d36';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(top.x, top.y - 13);
  ctx.stroke();
  FillPolygon(ctx, [{ x: top.x, y: top.y - 13 }, { x: top.x + 9 * dir, y: top.y - 10.5 }, { x: top.x, y: top.y - 8 }], '#ef5b5b');
  if (!back) {
    // 아치 문 (+row 면 = 화면 왼쪽 앞)
    const door = IsoPt(x, y, 0, 0.3, 2);
    ctx.fillStyle = '#9a7a46';
    ctx.beginPath();
    ctx.moveTo(door.x - 3.5, door.y + 2);
    ctx.lineTo(door.x - 3.5, door.y - 3);
    ctx.arc(door.x, door.y - 3, 3.5, Math.PI, 0);
    ctx.lineTo(door.x + 3.5, door.y + 2);
    ctx.closePath();
    ctx.fill();
    // 조개 장식
    DrawShell(ctx, IsoPt(x, y, 0.42, 0.1, 0).x, IsoPt(x, y, 0.42, 0.1, 0).y, '#f7a8b8');
  } else {
    // 뒷면: 모래 삽
    const s = IsoPt(x, y, -0.15, 0.42, 0);
    ctx.strokeStyle = '#4a8fd8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - 6, s.y - 9);
    ctx.stroke();
    FillClayEllipse(ctx, s.x + 1, s.y + 1, 3, 2, '#4a8fd8');
  }
}

/** 우체통 (나무 기둥 위 빨간 우체통 + 깃발). 뒷면은 투입구 없이 뚜껑 경첩이 보이고 깃발이 반대쪽에 온다 */
export function DrawMailbox(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 1, 12, 5);
  // 받침돌
  FillClayEllipse(ctx, x, y - 1, 7, 3.5, '#a19b91');
  // 기둥
  FillClayRoundRect(ctx, x - 2.5, y - 26, 5, 26, 2, '#8a5d36');
  // 우체통 몸통 (둥근 지붕 상자)
  const bx = x;
  const by = y - 26;
  const W = 11;
  const H = 12;
  ctx.fillStyle = back ? '#c8443c' : '#e05248';
  ctx.beginPath();
  ctx.moveTo(bx - W, by);
  ctx.lineTo(bx - W, by - H + 5);
  ctx.quadraticCurveTo(bx - W, by - H - 3, bx, by - H - 3);
  ctx.quadraticCurveTo(bx + W, by - H - 3, bx + W, by - H + 5);
  ctx.lineTo(bx + W, by);
  ctx.closePath();
  ctx.fill();
  // 밝은 윗면 하이라이트
  FillClayEllipse(ctx, bx - 3, by - H + 1, 5, 2.4, back ? '#da6a60' : '#f07a6f');
  // 아랫단 띠
  FillClayRoundRect(ctx, bx - W - 0.5, by - 2, W * 2 + 1, 3, 1.2, '#a8322c');
  const dir = back ? -1 : 1;
  // 깃발 (옆면)
  const fx = bx + W * dir;
  ctx.strokeStyle = '#6a4f3a';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(fx, by - 3);
  ctx.lineTo(fx, by - H - 7);
  ctx.stroke();
  FillPolygon(ctx, [{ x: fx, y: by - H - 7 }, { x: fx + 7 * dir, y: by - H - 4.5 }, { x: fx, y: by - H - 2 }], '#ffcf3f');
  if (!back) {
    // 투입구 + 편지 끝
    FillClayRoundRect(ctx, bx - 6, by - 8, 12, 2.4, 1.2, '#5e2420');
    FillPolygon(ctx, [{ x: bx - 3, y: by - 8 }, { x: bx + 3, y: by - 8 }, { x: bx + 2, y: by - 11 }, { x: bx - 2, y: by - 11 }], '#fff8e6');
  } else {
    // 뚜껑 경첩
    for (const hx of [-5, 5]) {
      FillClayRoundRect(ctx, bx + hx - 2, by - H + 1, 4, 2, 1, '#7a2a24');
    }
  }
}

/** 물고기 석상 (받침돌 위 뛰어오르는 물고기). 뒷면은 등지느러미 쪽 — 눈·비늘 무늬 없이 반대로 기운다 */
export function DrawFishStatue(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 2, 17, 6.5);
  DrawIsoBox(ctx, x, y, 0.27, 0.27, 11, '#dcd6cc', '#bdb7ad', '#a39d93');
  ctx.save();
  ctx.translate(x, y - 25);
  if (back) {
    ctx.rotate(0.45);
    // 지느러미가 몸 뒤에 → 먼저 그린다
    FillPolygon(ctx, [{ x: 5, y: -2 }, { x: 11, y: 2 }, { x: 5, y: 5 }], '#aaa49a');
    FillPolygon(ctx, [{ x: 0, y: 9 }, { x: -7, y: 17 }, { x: 7, y: 17 }], '#b0aaa0');
    FillClayEllipse(ctx, 0, 0, 6.5, 12, '#c6c0b6');
    // 등줄기
    ctx.strokeStyle = 'rgba(120,112,100,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.rotate(-0.45);
  // 꼬리
  FillPolygon(ctx, [{ x: 0, y: 9 }, { x: -7, y: 17 }, { x: 7, y: 17 }], '#b9b3a9');
  FillClayEllipse(ctx, 0, 0, 6.5, 12, '#cfc9bf');
  // 지느러미
  FillPolygon(ctx, [{ x: 5, y: -2 }, { x: 11, y: 2 }, { x: 5, y: 5 }], '#b9b3a9');
  FillClayCircle(ctx, -1.5, -6, 1.6, '#6f6a62');
  ctx.strokeStyle = 'rgba(120,112,100,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, -1, 5, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.restore();
}

/** 미끼 부스 (2×2 줄무늬 차양 가게). 뒷면은 판매대가 반대편에 있고 판자 벽·높은 차양 끝이 앞에 온다 */
export function DrawBaitBooth(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 4, 56, 22);
  const P = (a: number, b: number, h: number) => IsoPt(x, y, a, b, h);
  const ROOF_BACK = 50;
  const ROOF_FRONT = 40;
  const STRIPES = 6;
  const Post = (a: number, b: number, from: number, to: number) => {
    const p0 = P(a, b, from);
    const p1 = P(a, b, to);
    ctx.strokeStyle = '#7a5030';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  };
  if (back) {
    // 먼 쪽(판매대 쪽) 기둥 — 차양이 낮은 쪽
    Post(-0.8, -0.8, 0, ROOF_FRONT);
    Post(0.8, -0.8, 0, ROOF_FRONT);
    // 판매대 (판자 벽 뒤로 윗부분만 보인다)
    const counter = P(0, -0.3, 0);
    DrawIsoBox(ctx, counter.x, counter.y, 0.78, 0.42, 17, '#e2ad72', '#b9824f', '#9a6a40');
    // 가까운 쪽 판자 벽
    const wall = P(0, 0.76, 0);
    DrawIsoBox(ctx, wall.x, wall.y, 0.84, 0.05, 26, '#c08a56', '#a87444', '#8f6238');
    ctx.strokeStyle = 'rgba(90,55,30,0.35)';
    ctx.lineWidth = 1;
    for (const h of [7, 13, 19]) {
      const l0 = P(-0.84, 0.81, h);
      const l1 = P(0.84, 0.81, h);
      ctx.beginPath();
      ctx.moveTo(l0.x, l0.y);
      ctx.lineTo(l1.x, l1.y);
      ctx.stroke();
    }
    // 벽에 그린 물고기 간판
    const sign = P(0, 0.81, 14);
    FillClayEllipse(ctx, sign.x, sign.y, 7, 3.4, '#7fb6d8');
    FillPolygon(ctx, [{ x: sign.x + 6, y: sign.y }, { x: sign.x + 11, y: sign.y - 3.5 }, { x: sign.x + 11, y: sign.y + 3.5 }], '#6aa2c6');
    // 가까운 쪽 기둥 — 차양이 높은 쪽
    Post(-0.8, 0.8, 0, ROOF_BACK);
    Post(0.8, 0.8, 0, ROOF_BACK);
    // 차양 (먼 쪽이 낮고 가까운 쪽이 높다)
    for (let i = 0; i < STRIPES; i++) {
      const a0 = -0.92 + (i * 1.84) / STRIPES;
      const a1 = a0 + 1.84 / STRIPES;
      FillPolygon(ctx, [P(a0, -0.92, ROOF_FRONT), P(a1, -0.92, ROOF_FRONT), P(a1, 0.92, ROOF_BACK), P(a0, 0.92, ROOF_BACK)], i % 2 === 0 ? '#e0604f' : '#f5e8d2');
    }
    FillPolygon(ctx, [P(0.92, -0.92, ROOF_FRONT), P(0.92, 0.92, ROOF_BACK), P(0.92, 0.92, ROOF_BACK - 3), P(0.92, -0.92, ROOF_FRONT - 3)], '#c64f42');
    FillPolygon(ctx, [P(-0.92, 0.92, ROOF_BACK), P(0.92, 0.92, ROOF_BACK), P(0.92, 0.92, ROOF_BACK - 3), P(-0.92, 0.92, ROOF_BACK - 3)], '#b8473b');
    return;
  }
  // 뒤쪽 기둥
  Post(-0.8, -0.8, 0, ROOF_BACK);
  Post(0.8, -0.8, 0, ROOF_BACK);
  // 판매대
  const counter = P(0, 0.3, 0);
  DrawIsoBox(ctx, counter.x, counter.y, 0.78, 0.42, 17, '#e2ad72', '#b9824f', '#9a6a40');
  // 판매대 앞 판자 줄
  ctx.strokeStyle = 'rgba(110,70,40,0.35)';
  ctx.lineWidth = 1;
  for (const h of [6, 11]) {
    const l0 = P(-0.78, 0.72, h);
    const l1 = P(0.78, 0.72, h);
    ctx.beginPath();
    ctx.moveTo(l0.x, l0.y);
    ctx.lineTo(l1.x, l1.y);
    ctx.stroke();
  }
  // 판매대 위 미끼 통과 물고기
  const tub = P(-0.35, 0.3, 17);
  FillClayRoundRect(ctx, tub.x - 7, tub.y - 9, 14, 9, 3, '#7fb6d8');
  FillEllipse(ctx, tub.x, tub.y - 9, 7, 2.6, '#4f86ab');
  const fish = P(0.35, 0.25, 17);
  FillClayEllipse(ctx, fish.x, fish.y - 3, 7, 3, '#8aa2b4');
  FillPolygon(ctx, [{ x: fish.x + 6, y: fish.y - 3 }, { x: fish.x + 11, y: fish.y - 6.5 }, { x: fish.x + 11, y: fish.y + 0.5 }], '#7d95a8');
  // 앞쪽 기둥
  Post(-0.8, 0.8, 17, ROOF_FRONT);
  Post(0.8, 0.8, 17, ROOF_FRONT);
  // 줄무늬 차양 (뒤가 높고 앞이 낮은 경사)
  for (let i = 0; i < STRIPES; i++) {
    const a0 = -0.92 + (i * 1.84) / STRIPES;
    const a1 = a0 + 1.84 / STRIPES;
    FillPolygon(ctx, [P(a0, -0.92, ROOF_BACK), P(a1, -0.92, ROOF_BACK), P(a1, 0.92, ROOF_FRONT), P(a0, 0.92, ROOF_FRONT)], i % 2 === 0 ? '#ef6a5a' : '#fff3e0');
  }
  // 차양 앞 물결 장식
  for (let i = 0; i < STRIPES; i++) {
    const a = -0.92 + ((i + 0.5) * 1.84) / STRIPES;
    const c = P(a, 0.92, ROOF_FRONT);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 5.6, 4, 0.46, 0, Math.PI);
    ctx.fillStyle = i % 2 === 0 ? '#d9584a' : '#f1e2c8';
    ctx.fill();
  }
  // 오른쪽 옆 테두리
  FillPolygon(ctx, [P(0.92, -0.92, ROOF_BACK), P(0.92, 0.92, ROOF_FRONT), P(0.92, 0.92, ROOF_FRONT - 3), P(0.92, -0.92, ROOF_BACK - 3)], '#c64f42');
}

/** 나무 그늘 해먹 (2×1, col 방향으로 늘어진 줄무늬 해먹 + 기둥 2개). 뒷면은 천의 안쪽 — 줄무늬 순서가 반대이고 조금 어둡다 */
export function DrawHammock(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 2, 34, 12);
  const POST_H = 30;
  const Post = (a: number) => {
    const p = IsoPt(x, y, a, 0, 0);
    DrawIsoBox(ctx, p.x, p.y, 0.06, 0.06, POST_H, '#9a6a44', '#8a5d36', '#74492a');
    FillClayCircle(ctx, p.x, p.y - POST_H - 1, 3, '#6fae4a');
  };
  const l = IsoPt(x, y, -0.62, 0, 22);
  const r = IsoPt(x, y, 0.62, 0, 22);
  const mid = IsoPt(x, y, 0, 0, 6);
  // 뒤 기둥 → 해먹 → 앞 기둥 순 (앞 기둥이 해먹 끝을 살짝 가린다)
  Post(-0.75);
  // 매듭 줄
  ctx.strokeStyle = '#e8dcc2';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const lp = IsoPt(x, y, -0.75, 0, 24);
  const rp = IsoPt(x, y, 0.75, 0, 24);
  ctx.moveTo(lp.x, lp.y);
  ctx.lineTo(l.x, l.y);
  ctx.moveTo(rp.x, rp.y);
  ctx.lineTo(r.x, r.y);
  ctx.stroke();
  // 천: 위쪽 가장자리와 아래쪽 가장자리를 2차 곡선으로, 줄무늬는 같은 곡선을 따라 여러 겹
  const STRIPES = back
    ? ['#4ea6b6', '#f1e4cc', '#df7b52', '#f1e4cc', '#4ea6b6']
    : ['#f08a5d', '#fff3e0', '#5bb8c9', '#fff3e0', '#f08a5d'];
  const band = 2.2;
  STRIPES.forEach((color, i) => {
    const off0 = i * band;
    const off1 = (i + 1) * band;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y + off0 * 0.3);
    ctx.quadraticCurveTo(mid.x, mid.y + off0, r.x, r.y + off0 * 0.3);
    ctx.lineTo(r.x, r.y + off1 * 0.3);
    ctx.quadraticCurveTo(mid.x, mid.y + off1, l.x, l.y + off1 * 0.3);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  });
  // 천 아래 그늘선
  ctx.strokeStyle = 'rgba(90,60,40,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(l.x, l.y + STRIPES.length * band * 0.3);
  ctx.quadraticCurveTo(mid.x, mid.y + STRIPES.length * band, r.x, r.y + STRIPES.length * band * 0.3);
  ctx.stroke();
  Post(0.75);
}

// ── 상점: 생선가게 · 잡화점 (12차, 기준점 = 2×1 footprint 중심 → 2026-12-04: 1×1 칸 중심, 폭만 절반) ──
// 뒤판(back)과 앞판(front) 두 장으로 나눠, 그 사이에 카운터 뒤의 주인을 그린다 (renderer 의 상점 그리기)

/** 줄무늬 차양 — 뒤(b0, h0)가 높고 앞(b1, h1)이 낮은 경사. 앞 가장자리에 둥근 물결 장식 */
function DrawStripedCanopy(
  ctx: CanvasRenderingContext2D,
  P: (a: number, b: number, h: number) => Vec2,
  ha: number,
  b0: number,
  h0: number,
  b1: number,
  h1: number,
  colors: [string, string],
  stripes: number,
): void {
  for (let i = 0; i < stripes; i++) {
    const a0 = -ha + (i * 2 * ha) / stripes;
    const a1 = a0 + (2 * ha) / stripes;
    FillPolygon(ctx, [P(a0, b0, h0), P(a1, b0, h0), P(a1, b1, h1), P(a0, b1, h1)], i % 2 === 0 ? colors[0] : colors[1]);
  }
  // 오른쪽 옆면 두께
  FillPolygon(ctx, [P(ha, b0, h0), P(ha, b1, h1), P(ha, b1, h1 - 3), P(ha, b0, h0 - 3)], Shade(colors[0], -0.18));
  // 물결 반지름은 실제 화면상 줄무늬 폭으로 (P 가 폭을 줄여도 줄무늬에 맞게)
  const s0 = P(-ha, b1, h1);
  const s1 = P(-ha + (2 * ha) / stripes, b1, h1);
  const scallop_r = Math.hypot(s1.x - s0.x, s1.y - s0.y) * 0.45;
  for (let i = 0; i < stripes; i++) {
    const a = -ha + ((i + 0.5) * 2 * ha) / stripes;
    const c = P(a, b1, h1 - 1);
    ctx.beginPath();
    ctx.arc(c.x, c.y, scallop_r, 0, Math.PI);
    ctx.fillStyle = i % 2 === 0 ? colors[0] : colors[1];
    ctx.fill();
  }
}

function DrawPost(ctx: CanvasRenderingContext2D, p0: Vec2, p1: Vec2, color: string, width: number = 3.2): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.stroke();
}

/** 작은 물고기 (진열·간판 장식) */
function DrawMiniFish(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, s: number = 1): void {
  FillClayEllipse(ctx, x, y, 6 * s, 2.8 * s, color);
  FillPolygon(ctx, [{ x: x + 5 * s, y }, { x: x + 9.5 * s, y: y - 3 * s }, { x: x + 9.5 * s, y: y + 3 * s }], Shade(color, -0.12));
  FillClayCircle(ctx, x - 3.4 * s, y - 0.6 * s, 0.9 * s, '#3a3a40');
}

interface ShopTheme {
  canopy: [string, string];
  post: string;
  shelf: [string, string, string]; // 윗면·왼쪽·오른쪽
  counter: [string, string, string];
  cloth: string; // 판매대 앞 천
  shelf_goods: (P: (a: number, b: number, h: number) => Vec2) => void;
  counter_goods: (P: (a: number, b: number, h: number) => Vec2) => void;
  sign: (x: number, y: number) => void;
}

/** 매대형 상점 공통 — 뒤 기둥·선반·차양(뒤판) / 판매대·진열(앞판) */
// 2026-12-04: 상점 폭 2칸 → 1칸. 그림은 a(폭) 방향만 절반으로 줄이고 높이·깊이는 그대로 둔다
const STALL_WIDTH_K = 0.5;

function DrawStallShop(ctx: CanvasRenderingContext2D, x: number, y: number, layer: 'back' | 'front', th: ShopTheme): void {
  const P = (a: number, b: number, h: number) => IsoPt(x, y, a * STALL_WIDTH_K, b, h);
  if (layer === 'back') {
    DrawShadow(ctx, x, y + 3, 64 * 0.62, 22);
    for (const a of [-0.95, 0.95]) {
      DrawPost(ctx, P(a, -0.42, 0), P(a, -0.42, 64), th.post);
    }
    const shelf = P(0, -0.4, 0);
    DrawIsoBox(ctx, shelf.x, shelf.y, 0.88 * STALL_WIDTH_K, 0.07, 30, th.shelf[0], th.shelf[1], th.shelf[2]);
    ctx.strokeStyle = 'rgba(110,70,40,0.35)';
    ctx.lineWidth = 1;
    for (const h of [10, 20]) {
      const l0 = P(-0.88, -0.33, h);
      const l1 = P(0.88, -0.33, h);
      ctx.beginPath();
      ctx.moveTo(l0.x, l0.y);
      ctx.lineTo(l1.x, l1.y);
      ctx.stroke();
    }
    th.shelf_goods(P);
    // 차양: 뒤(높음) → 앞(조금 낮음). 앞으로 조금만 내밀어 주인의 얼굴을 가리지 않는다
    DrawStripedCanopy(ctx, P, 1.02, -0.55, 64, 0.12, 56, th.canopy, 4);
    const sign = P(0, 0.12, 64);
    th.sign(sign.x, sign.y);
    return;
  }
  const counter = P(0, 0.27, 0);
  DrawIsoBox(ctx, counter.x, counter.y, 0.94 * STALL_WIDTH_K, 0.2, 18, th.counter[0], th.counter[1], th.counter[2]);
  ctx.strokeStyle = 'rgba(110,70,40,0.32)';
  ctx.lineWidth = 1;
  for (const h of [6, 12]) {
    const l0 = P(-0.94, 0.47, h);
    const l1 = P(0.94, 0.47, h);
    ctx.beginPath();
    ctx.moveTo(l0.x, l0.y);
    ctx.lineTo(l1.x, l1.y);
    ctx.stroke();
  }
  FillPolygon(ctx, [P(-0.7, 0.48, 18), P(0.7, 0.48, 18), P(0.7, 0.48, 11), P(-0.7, 0.48, 11)], th.cloth);
  th.counter_goods(P);
}

/** 생선가게 (고양이 주인) — 파랑·흰 줄무늬 차양, 뒤 선반의 아이스박스, 얼음 위 생선 진열 */
export function DrawFishShop(ctx: CanvasRenderingContext2D, x: number, y: number, layer: 'back' | 'front'): void {
  DrawStallShop(ctx, x, y, layer, {
    canopy: ['#4a8fd8', '#f4f8ff'],
    post: '#6f5a46',
    shelf: ['#dcc7a4', '#bba17a', '#9f8562'],
    counter: ['#d9e8f2', '#a9c1d2', '#8faabd'],
    cloth: '#4a8fd8',
    shelf_goods: (P) => {
      // 아이스박스 + 매달린 말린 생선
      for (const a of [-0.5, 0.5]) {
        const box = P(a, -0.42, 30);
        FillClayRoundRect(ctx, box.x - 5, box.y - 7, 10, 7, 2.5, '#eef6fb');
        FillEllipse(ctx, box.x, box.y - 7, 5, 1.6, '#7fb6d8');
      }
      for (const [a, c] of [[-0.2, '#c9a46a'], [0.2, '#b9915a']] as [number, string][]) {
        const top = P(a, -0.42, 52);
        DrawPost(ctx, P(a, -0.42, 58), top, '#6f5a46', 0.8);
        FillClayEllipse(ctx, top.x, top.y + 5, 2.6, 5.5, c);
      }
    },
    counter_goods: (P) => {
      // 얼음 판 위 생선 줄
      const tray = P(-0.25, 0.27, 18);
      FillClayEllipse(ctx, tray.x, tray.y - 1, 12, 4.5, '#f4fbff');
      const colors = ['#8fb4cf', '#f2a07a', '#e6a3b5'];
      colors.forEach((c, i) => DrawMiniFish(ctx, tray.x - 8 + i * 6, tray.y - 3 - (i % 2), c, 0.55));
      const crab = P(0.7, 0.27, 18);
      FillClayEllipse(ctx, crab.x, crab.y - 3, 3.6, 2.4, '#ef8a6a');
      FillClayCircle(ctx, crab.x - 3.6, crab.y - 4.4, 1.3, '#ef8a6a');
      FillClayCircle(ctx, crab.x + 3.6, crab.y - 4.4, 1.3, '#ef8a6a');
    },
    sign: (sx, sy) => {
      FillClayRoundRect(ctx, sx - 9, sy - 6, 18, 9, 3, '#ffffff');
      DrawMiniFish(ctx, sx - 2, sy - 1.5, '#4a8fd8', 0.65);
    },
  });
}

/** 잡화점 (너구리 주인) — 주황·크림 줄무늬 차양, 뒤 선반의 항아리, 꽃·도토리·조개 바구니 진열 */
export function DrawGeneralStore(ctx: CanvasRenderingContext2D, x: number, y: number, layer: 'back' | 'front'): void {
  DrawStallShop(ctx, x, y, layer, {
    canopy: ['#f08a3c', '#fff3e0'],
    post: '#8a5a34',
    shelf: ['#d9a46c', '#b8844f', '#9a6a40'],
    counter: ['#efbd80', '#c98e55', '#a8743f'],
    cloth: '#7cc24e',
    shelf_goods: (P) => {
      for (const [a, color] of [[-0.6, '#9fd18a'], [0, '#f2c46a'], [0.6, '#e88a7a']] as [number, string][]) {
        const jar = P(a, -0.42, 30);
        FillClayRoundRect(ctx, jar.x - 3.5, jar.y - 7, 7, 7, 2.5, color);
        FillEllipse(ctx, jar.x, jar.y - 7, 3.5, 1.3, Shade(color, -0.2));
      }
    },
    counter_goods: (P) => {
      // 폭이 1칸으로 줄어 바구니를 작게 (꽃 · 도토리 · 조개)
      const flowers = P(-0.65, 0.27, 18);
      FillClayEllipse(ctx, flowers.x, flowers.y - 2, 5.5, 2.8, '#b58a58');
      for (const [dx, dy, c] of [[-2.5, -3.5, '#ffcf3f'], [0.5, -4.5, '#f58bb0'], [3, -2.5, '#ffffff']] as [number, number, string][]) {
        FillClayCircle(ctx, flowers.x + dx, flowers.y + dy, 1.6, c);
      }
      const acorns = P(0, 0.27, 18);
      FillClayEllipse(ctx, acorns.x, acorns.y - 2, 5, 2.6, '#c99a5e');
      for (const dx of [-2, 2]) {
        FillClayEllipse(ctx, acorns.x + dx, acorns.y - 3.8, 1.5, 1.8, '#b87a46');
        FillEllipse(ctx, acorns.x + dx, acorns.y - 5.2, 1.6, 0.8, '#7a5030');
      }
      const shells = P(0.65, 0.27, 18);
      FillClayEllipse(ctx, shells.x, shells.y - 1, 4.6, 2.2, '#e9e2d4');
      for (const [dx, c] of [[-1.8, '#f6b7c4'], [1.8, '#f7c6a3']] as [number, string][]) {
        FillClayEllipse(ctx, shells.x + dx, shells.y - 2.8, 1.8, 1.6, c);
      }
    },
    sign: (sx, sy) => {
      FillClayRoundRect(ctx, sx - 9, sy - 6, 18, 9, 3, '#fff6e3');
      FillClayEllipse(ctx, sx - 3, sy - 1.5, 2.8, 1.6, '#7cc24e');
      FillClayEllipse(ctx, sx + 1.5, sy - 2, 2.4, 1.5, '#5ea336');
      FillClayCircle(ctx, sx + 5.5, sy - 1.5, 1.5, '#f5c542');
    },
  });
}

// ── 거북이 보부상 장식 (기능 없는 꾸미기, 2026-12-03) ──

/** 나무 울타리 (1×1) — col 방향으로 기둥 3개 + 가로대 2줄. back = 뒷면(가로대가 기둥 뒤쪽) */
export function DrawFence(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 2, 24, 8, 0.14);
  const POST_H = 22;
  const rail_b = back ? -0.06 : 0.06; // 가로대가 기둥 앞(+row) / 뒤(-row)
  const Posts = () => {
    for (const a of [-0.42, 0, 0.42]) {
      const p = IsoPt(x, y, a, 0, 0);
      DrawIsoBox(ctx, p.x, p.y, 0.05, 0.05, POST_H, '#c9935a', '#a8743f', '#8f6034');
      // 뾰족한 기둥 머리
      const tip = IsoPt(p.x, p.y, 0, 0, POST_H + 5);
      FillPolygon(ctx, [IsoPt(p.x, p.y, -0.05, 0.05, POST_H), IsoPt(p.x, p.y, 0.05, 0.05, POST_H), tip], '#b07a44');
      FillPolygon(ctx, [IsoPt(p.x, p.y, 0.05, 0.05, POST_H), IsoPt(p.x, p.y, 0.05, -0.05, POST_H), tip], '#946235');
    }
  };
  const Rails = () => {
    for (const h of [7, 15]) {
      const c = IsoPt(x, y, 0, rail_b, 0);
      DrawIsoBox(ctx, c.x, c.y, 0.48, 0.025, 3.2, '#d9a467', '#b7814a', '#9a6a3c', h);
    }
  };
  if (back) {
    Rails();
    Posts();
  } else {
    Posts();
    Rails();
  }
}

/**
 * 모서리 울타리 (1×1, 2026-12-07) — 칸 가운데 기둥에서 이웃한 두 변으로 팔을 뻗은 ㄴ자 울타리.
 * col 방향 울타리(회전 0)와 row 방향 울타리(회전 1)를 모서리에서 잇는다. 기둥·가로대 모양은 DrawFence 와 같다.
 * turn 0: +col·+row (화면 아래쪽 두 변)  1: +row·-col  2: -col·-row  3: -row·+col — 한 단계마다 90° 회전
 */
export function DrawFenceCorner(ctx: CanvasRenderingContext2D, x: number, y: number, turn: number): void {
  const ARMS: [number, number][][] = [
    [[1, 0], [0, 1]],
    [[0, 1], [-1, 0]],
    [[-1, 0], [0, -1]],
    [[0, -1], [1, 0]],
  ];
  const arms = ARMS[turn & 3];
  // 그림자: 두 팔 가운데 쪽으로 조금 옮긴다
  const sa = (arms[0][0] + arms[1][0]) * 0.2;
  const sb = (arms[0][1] + arms[1][1]) * 0.2;
  const sc = IsoPt(x, y, sa, sb, 0);
  DrawShadow(ctx, sc.x, sc.y + 2, 20, 8, 0.14);
  const POST_H = 22;
  // 깊이(a+b)가 작은(화면 뒤쪽) 것부터 그린다 — 기둥과 가로대를 한 목록에서 정렬
  const parts: { depth: number; draw: () => void }[] = [];
  const AddPost = (a: number, b: number) => {
    parts.push({
      depth: a + b,
      draw: () => {
        const p = IsoPt(x, y, a, b, 0);
        DrawIsoBox(ctx, p.x, p.y, 0.05, 0.05, POST_H, '#c9935a', '#a8743f', '#8f6034');
        const tip = IsoPt(p.x, p.y, 0, 0, POST_H + 5);
        FillPolygon(ctx, [IsoPt(p.x, p.y, -0.05, 0.05, POST_H), IsoPt(p.x, p.y, 0.05, 0.05, POST_H), tip], '#b07a44');
        FillPolygon(ctx, [IsoPt(p.x, p.y, 0.05, 0.05, POST_H), IsoPt(p.x, p.y, 0.05, -0.05, POST_H), tip], '#946235');
      },
    });
  };
  AddPost(0, 0);
  for (const [da, db] of arms) {
    AddPost(da * 0.42, db * 0.42);
    // 가로대: 가운데(0) ~ 칸 끝(0.48) — 옆 칸 울타리의 가로대와 이어진다
    const ma = da * 0.24;
    const mb = db * 0.24;
    parts.push({
      depth: ma + mb,
      draw: () => {
        for (const h of [7, 15]) {
          const c = IsoPt(x, y, ma, mb, 0);
          DrawIsoBox(ctx, c.x, c.y, da !== 0 ? 0.24 : 0.025, db !== 0 ? 0.24 : 0.025, 3.2, '#d9a467', '#b7814a', '#9a6a3c', h);
        }
      },
    });
  }
  parts.sort((p, q) => p.depth - q.depth);
  for (const part of parts) {
    part.draw();
  }
}

/** 작은 수풀 (1×1) — 낮게 깔린 동글동글한 풀숲 + 풀잎 몇 가닥. 앞뒤 그림은 잎 배치만 다르다 */
export function DrawSmallBush(ctx: CanvasRenderingContext2D, x: number, y: number, back: boolean = false): void {
  DrawShadow(ctx, x, y + 1, 17, 6, 0.16);
  const k = back ? -1 : 1;
  // 풀잎 (수풀 뒤)
  ctx.strokeStyle = '#5c9e36';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const [dx, h, lean] of [[-11, 13, -3], [10, 15, 3], [2, 18, 1]]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * k, y - 3);
    ctx.quadraticCurveTo(x + (dx + lean * 0.4) * k, y - h * 0.6, x + (dx + lean) * k, y - h);
    ctx.stroke();
  }
  FillClayCircle(ctx, x - 7 * k, y - 6, 7, '#66ad40');
  FillClayCircle(ctx, x + 7 * k, y - 5.5, 6.5, '#5ea23b');
  FillClayCircle(ctx, x + 1 * k, y - 10, 8, '#78bf4b');
  // 잎 하이라이트
  FillClayEllipse(ctx, x - 1 * k, y - 13, 2.6, 1.6, '#9bd668');
  FillClayEllipse(ctx, x - 8 * k, y - 8, 2, 1.3, '#8ccb5c');
}

/**
 * 귤나무(id flower_tree)·사과나무 (1×1) — 한 칸에 서 있는 둥근 수관의 작은 나무 (처음 1.5칸 높이로 그린 뒤 1/3 로 줄여 약 32px)
 * kind = 'flower'(분홍 꽃) | 'apple'(초록 잎 + 빨간 사과). back = 뒷면(열매·꽃 배치가 다름)
 * 1×1 이라 칸 방향이 없으므로 수관 위치는 화면 px 기준 [dx, 높이] 로 정한다 (폭은 한 칸 안: 약 ±25px)
 */
export function DrawFruitTree(ctx: CanvasRenderingContext2D, x: number, y: number, kind: 'flower' | 'apple', back: boolean = false): void {
  // 2026-12-04: 지금 크기의 1/2 로 축소 — 바닥 기준점(x, y)을 중심으로 통째로 줄여 그린다 (아래 수치는 축소 전 기준)
  // 2026-12-04: 거기서 2/3 로 한 번 더 축소 → 원래의 1/3
  const scale = 1 / 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  DrawFruitTreeBody(ctx, 0, 0, kind, back);
  ctx.restore();
}

function DrawFruitTreeBody(ctx: CanvasRenderingContext2D, x: number, y: number, kind: 'flower' | 'apple', back: boolean): void {
  DrawShadow(ctx, x, y + 2, 26, 12, 0.18);
  const leaf = kind === 'flower' ? ['#f2a2c3', '#f7b9d3', '#ea8fb6'] : ['#6fb544', '#7cc24e', '#62a73d'];
  // 줄기 + 짧게 갈라진 가지
  FillClayRoundRect(ctx, x - 4, y - 38, 8, 39, 3.5, '#8a5a3a');
  ctx.strokeStyle = '#7a4e31';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - 32);
  ctx.quadraticCurveTo(x, y - 40, x - 10, y - 46);
  ctx.moveTo(x, y - 30);
  ctx.quadraticCurveTo(x, y - 38, x + 10, y - 45);
  ctx.stroke();
  // 수관: 위로 쌓인 둥근 덩어리 — 뒤에서 앞 순서
  const blobs: [number, number, number, number][] = [
    // [dx, h, r, 색 인덱스]
    [-12, 58, 13, 2],
    [12, 60, 13, 2],
    [0, 80, 14, 1],
    [-8, 70, 14, 0],
    [9, 70, 14, 0],
    [-10, 50, 12, 1],
    [10, 50, 12, 1],
    [0, 56, 14, 0],
  ];
  for (const [dx, h, r, ci] of blobs) {
    FillClayCircle(ctx, x + dx, y - h, r, leaf[ci]);
  }
  // 꽃·열매 점 (앞뒤에 따라 배치를 바꾼다)
  const dots: [number, number][] = back
    ? [[-16, 56], [-6, 46], [6, 84], [15, 62], [2, 64], [-10, 76], [12, 46]]
    : [[-15, 50], [-6, 74], [8, 52], [16, 64], [0, 44], [7, 82], [-17, 64]];
  dots.forEach(([dx, h], i) => {
    const px = x + dx;
    const py = y - h;
    if (kind === 'flower') {
      FillClayCircle(ctx, px, py, 2.8, i % 2 === 0 ? '#ffffff' : '#ffe1ee');
      FillClayCircle(ctx, px, py, 1.1, '#ffd23f');
    } else {
      FillClayCircle(ctx, px, py, 3.6, i % 3 === 0 ? '#f05a4a' : '#e2453c');
      FillEllipse(ctx, px - 1, py - 1.4, 1.2, 0.8, 'rgba(255,255,255,0.55)');
    }
  });
  // 바닥에 떨어진 꽃잎 / 사과 (한 칸 안쪽)
  if (kind === 'flower') {
    for (const [a, b] of [[0.28, 0.12], [-0.12, 0.3], [0.1, -0.3]]) {
      const p = IsoPt(x, y, a, b, 0);
      FillEllipse(ctx, p.x, p.y, 2.2, 1.2, '#f7b9d3');
    }
  } else {
    const p = IsoPt(x, y, back ? 0.1 : 0.3, back ? 0.3 : 0.1, 0);
    FillClayCircle(ctx, p.x, p.y - 3, 3.4, '#e2453c');
  }
}
