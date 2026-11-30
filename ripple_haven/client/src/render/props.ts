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

/** 삼각 프리즘 텐트 — 정면은 화면 좌하향(+row), 측면 경사는 오른쪽 */
export function DrawTent(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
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

  // 문 (어두운 삼각형)
  const mid = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
  const door_l = { x: l.x + (r.x - l.x) * 0.3, y: l.y + (r.y - l.y) * 0.3 };
  const door_r = { x: l.x + (r.x - l.x) * 0.7, y: l.y + (r.y - l.y) * 0.7 };
  const door_top = { x: mid.x + (apex.x - mid.x) * 0.62, y: mid.y + (apex.y - mid.y) * 0.62 };
  FillPolygon(ctx, [door_l, door_r, door_top], Shade(color, -0.45));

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

// ── 꾸미기 데코 (기준점 = footprint 중심, rotation 0 방향. 홀수 회전은 게임에서 좌우 반전) ──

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

/** 통나무 벤치 (2×1, col 방향으로 긴 벤치) */
export function DrawBench(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 2, 34, 13);
  const back = IsoPt(x, y, 0, -0.2, 0);
  // 등받이 기둥 + 등받이
  for (const a of [-0.68, 0.68]) {
    const p = IsoPt(back.x, back.y, a, 0, 0);
    DrawIsoBox(ctx, p.x, p.y, 0.05, 0.04, 26, '#8a5d36', '#7a5030', '#6a4528');
  }
  DrawIsoBox(ctx, back.x, back.y, 0.82, 0.04, 8, '#d39a5c', '#b07a4a', '#9a6a40', 16);
  // 다리
  for (const a of [-0.65, 0.65]) {
    const p = IsoPt(x, y, a, 0.12, 0);
    DrawIsoBox(ctx, p.x, p.y, 0.05, 0.05, 9, '#8a5d36', '#7a5030', '#6a4528');
  }
  // 앉는 판
  DrawIsoBox(ctx, x, y, 0.85, 0.24, 4, '#e2ad72', '#b9824f', '#9a6a40', 9);
  ctx.strokeStyle = 'rgba(140,90,50,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const s0 = IsoPt(x, y, -0.8, 0, 13);
  const s1 = IsoPt(x, y, 0.8, 0, 13);
  ctx.moveTo(s0.x, s0.y);
  ctx.lineTo(s1.x, s1.y);
  ctx.stroke();
}

/** 캠핑 랜턴 (기둥에 매단 등) */
export function DrawLantern(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 1, 10, 4);
  FillClayEllipse(ctx, x, y - 1, 7, 3.5, '#a19b91');
  FillClayRoundRect(ctx, x - 2, y - 40, 4, 39, 2, '#5b4636');
  ctx.strokeStyle = '#5b4636';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - 38);
  ctx.quadraticCurveTo(x + 6, y - 42, x + 10, y - 38);
  ctx.stroke();
  // 불빛 번짐
  const g = ctx.createRadialGradient(x + 10, y - 28, 1, x + 10, y - 28, 15);
  g.addColorStop(0, 'rgba(255,214,110,0.6)');
  g.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x + 10, y - 28, 15, 0, Math.PI * 2);
  ctx.fill();
  // 등
  FillClayRoundRect(ctx, x + 5, y - 34, 10, 12, 3, '#ffd76b');
  ctx.strokeStyle = '#6a4f3a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 34);
  ctx.lineTo(x + 10, y - 22);
  ctx.stroke();
  FillPolygon(ctx, [{ x: x + 4, y: y - 34 }, { x: x + 16, y: y - 34 }, { x: x + 10, y: y - 39 }], '#6a4f3a');
  FillClayRoundRect(ctx, x + 6, y - 23, 8, 2.5, 1, '#6a4f3a');
}

/** 꽃 화단 (나무 화분 상자) */
export function DrawFlowerBed(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 2, 22, 8);
  DrawIsoBox(ctx, x, y, 0.38, 0.38, 7, '#7a5232', '#c08a56', '#a87444');
  const flowers: [number, number, string][] = [
    [-0.18, -0.18, '#f58bb0'],
    [0.16, -0.14, '#ffcf3f'],
    [0, 0, '#ffffff'],
    [-0.14, 0.16, '#b58cf0'],
    [0.17, 0.17, '#ef5b5b'],
  ];
  for (const [a, b, color] of flowers) {
    const p = IsoPt(x, y, a, b, 7);
    DrawFlower(ctx, p.x, p.y, color, 0, 0.72);
  }
}

/** 안내 표지판 (화살표 판자 2장) */
export function DrawSignpost(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 1, 9, 3.5);
  FillClayRoundRect(ctx, x - 2, y - 33, 4, 34, 2, '#8a5d36');
  const Board = (pts: Vec2[], fill: string) => {
    FillPolygon(ctx, pts, fill);
    ctx.strokeStyle = '#9a6a40';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };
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

/** 대나무 통발 (누운 원통 + 부표) */
export function DrawFishTrap(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 2, 17, 6.5);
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
  // 입구 (화면 앞쪽 끝)
  const mouth = IsoPt(x, y, 0.34, 0, 8);
  ctx.beginPath();
  ctx.ellipse(mouth.x, mouth.y, 3, 6.4, 0.46, 0, Math.PI * 2);
  ctx.fillStyle = '#5e4630';
  ctx.fill();
  // 줄 + 부표
  const tie = IsoPt(x, y, -0.1, 0, 15);
  const buoy = IsoPt(x, y, -0.2, -0.36, 3);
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
}

/** 물고기 석상 (받침돌 위 뛰어오르는 물고기) */
export function DrawFishStatue(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 2, 17, 6.5);
  DrawIsoBox(ctx, x, y, 0.27, 0.27, 11, '#dcd6cc', '#bdb7ad', '#a39d93');
  ctx.save();
  ctx.translate(x, y - 25);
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

/** 미끼 부스 (2×2 줄무늬 차양 가게) */
export function DrawBaitBooth(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  DrawShadow(ctx, x, y + 4, 56, 22);
  const P = (a: number, b: number, h: number) => IsoPt(x, y, a, b, h);
  const ROOF_BACK = 50;
  const ROOF_FRONT = 40;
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
  const STRIPES = 6;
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
