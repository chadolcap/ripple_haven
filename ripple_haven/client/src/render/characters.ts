import type { Vec2 } from '../core/iso';
import type { HelperSpecies } from '../core/types';
import { FillClayCircle, FillClayEllipse, FillClayRoundRect, FillEllipse, Shade } from './drawUtils';

/**
 * ※ 이 파일의 그리기 함수는 PNG 생성 도구(src/tools/spriteExport.ts)의 원본 그림이다.
 *    게임 화면은 public/assets/characters/*.png 를 사용한다. (낚싯줄 DrawFishingLine 만 실시간 사용)
 *
 * 캐릭터 그리기
 * - 운영자: 이목구비 없는 하얀 마네킹 머리 + 사파리 햇 / 조끼 / 작업 바지 / 배낭
 * - 동물 도우미: 큰 머리 3~4등신 토이 형태
 * 모든 함수는 발 위치 (x, y) 기준이며, 도구 끝 좌표(낚싯대 끝)를 반환한다.
 */

export type ToolKind = 'rod' | 'net' | null;

export interface CaretakerPose {
  walking: boolean;
  facing: 1 | -1;
  tool: ToolKind;
}

/** 낚싯줄 (끝 → 찌, 살짝 늘어진 곡선) */
export function DrawFishingLine(ctx: CanvasRenderingContext2D, tip: Vec2, bobber: Vec2): void {
  const mid_x = (tip.x + bobber.x) / 2;
  const mid_y = Math.max(tip.y, bobber.y) - 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo(mid_x, mid_y, bobber.x, bobber.y - 4);
  ctx.stroke();
}

export function DrawCaretaker(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, pose: CaretakerPose): Vec2 | null {
  const stride = pose.walking ? Math.sin(t * 11) : 0;
  const bob = pose.walking ? Math.abs(Math.sin(t * 11)) * 2 : Math.sin(t * 2) * 0.5;
  const f = pose.facing;

  // 그림자는 별도 스프라이트(props/shadow.png)로 분리 — 렌더러에서 그린다
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(f, 1);

  // 배낭 (몸 뒤쪽)
  FillClayRoundRect(ctx, -15, -44, 11, 20, 4, '#8a5a36');
  FillClayRoundRect(ctx, -16, -32, 6, 8, 2, '#74492b');

  // 다리 + 부츠
  FillClayRoundRect(ctx, -7 + stride * 2, -21, 6.5, 19, 3, '#7a5236');
  FillClayRoundRect(ctx, 0.5 - stride * 2, -21, 6.5, 19, 3, '#86603f');
  FillClayRoundRect(ctx, -8 + stride * 2, -4, 8, 5, 2.5, '#4a3626');
  FillClayRoundRect(ctx, 0 - stride * 2, -4, 8.5, 5, 2.5, '#4a3626');

  // 몸통: 흰 셔츠 + 카키 조끼
  FillClayRoundRect(ctx, -9, -44, 18, 25, 7, '#f6f3ec');
  FillClayRoundRect(ctx, -9.5, -43, 7.5, 22, 4, '#bba277');
  FillClayRoundRect(ctx, 2, -43, 7.5, 22, 4, '#b19870');
  FillEllipse(ctx, 5.5, -33, 2.4, 2, '#9c8460'); // 주머니
  // 벨트
  FillClayRoundRect(ctx, -9, -23, 18, 3.5, 1.5, '#5a3e2a');

  // 뒤쪽 팔
  FillClayRoundRect(ctx, -12, -41 - stride, 5.5, 15, 3, '#efece4');

  // 머리 (이목구비 없음)
  FillClayCircle(ctx, 0, -53, 10, '#fbfaf6');

  // 사파리 햇
  FillClayEllipse(ctx, 0, -59, 15, 4.5, '#a99568');
  FillClayRoundRect(ctx, -8.5, -69, 17, 11, 6, '#b9a576');
  FillClayRoundRect(ctx, -8.5, -62, 17, 2.6, 1, '#7d6a45');

  // 앞쪽 팔 + 도구
  let tip_local: Vec2 | null = null;
  if (pose.tool === 'rod') {
    ctx.strokeStyle = '#7a4f2e';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -28);
    ctx.lineTo(28, -62);
    ctx.stroke();
    FillClayCircle(ctx, 7, -31, 2.6, '#3a3a3a'); // 릴
    FillClayRoundRect(ctx, 2, -40, 6, 13, 3, '#efece4');
    FillClayCircle(ctx, 6, -29, 3.2, '#fbfaf6');
    tip_local = { x: 28, y: -62 };
  } else if (pose.tool === 'net') {
    const sway = Math.sin(t * 5) * 4;
    ctx.strokeStyle = '#9a6a44';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(5, -30);
    ctx.lineTo(20 + sway, -54);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(23 + sway, -59, 6, 5, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.strokeStyle = '#6cc0a8';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    FillClayRoundRect(ctx, 2, -40, 6, 13, 3, '#efece4');
    FillClayCircle(ctx, 6, -29, 3.2, '#fbfaf6');
  } else {
    FillClayRoundRect(ctx, 6, -41 + stride, 5.5, 15, 3, '#efece4');
    FillClayCircle(ctx, 8.7, -26 + stride, 3, '#fbfaf6');
  }
  ctx.restore();

  if (!tip_local) {
    return null;
  }
  return { x: x + tip_local.x * f, y: y - bob + tip_local.y };
}

interface SpeciesStyle {
  body: string;
  belly: string;
  muzzle: string;
}

const SPECIES_STYLE: Record<HelperSpecies, SpeciesStyle> = {
  bear: { body: '#9a6440', belly: '#c99872', muzzle: '#dcb48c' },
  rabbit: { body: '#f2dccb', belly: '#fff4ec', muzzle: '#fff4ec' },
  squirrel: { body: '#a8683e', belly: '#ecc8a0', muzzle: '#ecc8a0' },
  fox: { body: '#f0883a', belly: '#fff1e2', muzzle: '#fff1e2' },
  deer: { body: '#c98a55', belly: '#f1d8b8', muzzle: '#f1d8b8' },
};

export type AnimalAction = 'fish' | 'inspect' | 'cheer' | 'idle';

export interface AnimalPose {
  action: AnimalAction;
  facing: 1 | -1;
}

export function DrawAnimal(ctx: CanvasRenderingContext2D, x: number, y: number, species: HelperSpecies, t: number, pose: AnimalPose): Vec2 | null {
  const st = SPECIES_STYLE[species];
  const hop = pose.action === 'cheer' ? Math.abs(Math.sin(t * 9)) * 6 : 0;
  const breathe = Math.sin(t * 3 + x) * 0.6;
  const f = pose.facing;

  // 그림자는 별도 스프라이트(props/shadow.png)로 분리 — 렌더러에서 그린다
  ctx.save();
  ctx.translate(x, y - hop);
  ctx.scale(f, 1);

  // 꼬리
  if (species === 'squirrel') {
    FillClayCircle(ctx, -10, -12, 7.5, st.body);
    FillClayCircle(ctx, -12, -21, 6.5, Shade(st.body, 0.08));
    FillClayCircle(ctx, -9, -27, 4.5, Shade(st.body, 0.15));
  } else if (species === 'fox') {
    ctx.save();
    ctx.translate(-10, -7);
    ctx.rotate(-0.6);
    FillClayEllipse(ctx, 0, 0, 5, 10, st.body);
    FillClayEllipse(ctx, 0, -8, 3.5, 3.5, '#fff6ea');
    ctx.restore();
  } else {
    FillClayCircle(ctx, -8, -6, 2.8, st.belly);
  }

  // 몸통 (앉은 자세)
  FillClayEllipse(ctx, 0, -9, 8.5, 9.5, st.body);
  FillClayEllipse(ctx, 2, -8, 5, 6.5, st.belly);
  FillClayEllipse(ctx, -4, -1.5, 3.5, 2.2, Shade(st.body, -0.08));
  FillClayEllipse(ctx, 5, -1.5, 3.5, 2.2, Shade(st.body, -0.08));

  // 귀 (머리 뒤)
  const hy = -24 + breathe * 0.3;
  if (species === 'rabbit') {
    FillClayEllipse(ctx, -3, hy - 12, 2.8, 8.5, st.body);
    FillClayEllipse(ctx, 3, hy - 13, 2.8, 8.5, st.body);
    FillEllipse(ctx, 3, hy - 13, 1.3, 6, '#f2a7b5');
  } else if (species === 'bear') {
    FillClayCircle(ctx, -6, hy - 7, 3.6, st.body);
    FillClayCircle(ctx, 6, hy - 7, 3.6, st.body);
    FillEllipse(ctx, 6, hy - 7, 1.8, 1.8, '#7a4a2e');
  } else if (species === 'fox' || species === 'squirrel') {
    const ear = species === 'fox' ? st.body : Shade(st.body, 0.05);
    for (const ex of [-5, 5]) {
      ctx.beginPath();
      ctx.moveTo(ex - 3.5, hy - 5);
      ctx.lineTo(ex, hy - 14);
      ctx.lineTo(ex + 3.5, hy - 5);
      ctx.closePath();
      ctx.fillStyle = ear;
      ctx.fill();
    }
  } else if (species === 'deer') {
    FillClayEllipse(ctx, -8, hy - 5, 4, 2.2, st.body);
    FillClayEllipse(ctx, 8, hy - 5, 4, 2.2, st.body);
    ctx.strokeStyle = '#8a5a36';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (const ax of [-3, 3]) {
      ctx.beginPath();
      ctx.moveTo(ax, hy - 8);
      ctx.lineTo(ax * 1.6, hy - 17);
      ctx.moveTo(ax * 1.3, hy - 12);
      ctx.lineTo(ax * 2.6, hy - 14);
      ctx.stroke();
    }
  }

  // 머리
  FillClayCircle(ctx, 1, hy, 10, st.body);
  FillClayEllipse(ctx, 5, hy + 3, 4.5, 3.4, st.muzzle);
  FillEllipse(ctx, 4.5, hy - 1.5, 1.4, 1.6, '#2e2620');
  FillEllipse(ctx, -1.5, hy - 1.5, 1.2, 1.5, '#2e2620');
  FillEllipse(ctx, 8.6, hy + 2, 1.6, 1.3, '#3a2a22');
  FillEllipse(ctx, 0, hy + 3.5, 2, 1.3, 'rgba(240,130,130,0.35)');

  // 앞발 + 도구
  let tip_local: Vec2 | null = null;
  if (pose.action === 'fish') {
    const twitch = Math.sin(t * 2.2) * 1.5;
    ctx.strokeStyle = '#7a4f2e';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(5, -10);
    ctx.lineTo(20, -36 + twitch);
    ctx.stroke();
    FillClayCircle(ctx, 6, -11, 2.8, st.body);
    tip_local = { x: 20, y: -36 + twitch };
  } else if (pose.action === 'inspect') {
    const scan = Math.sin(t * 2) * 2.5;
    ctx.strokeStyle = '#7d6a55';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, -9);
    ctx.lineTo(10 + scan, -13);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(13 + scan, -16, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(200,240,255,0.6)';
    ctx.fill();
    ctx.strokeStyle = '#8a8f99';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    FillClayCircle(ctx, 6, -10, 2.8, st.body);
  } else if (pose.action === 'cheer') {
    FillClayCircle(ctx, 7, -19, 2.8, st.body);
    FillClayCircle(ctx, -5, -19, 2.8, st.body);
  } else {
    FillClayCircle(ctx, 5, -6, 2.6, st.body);
  }
  ctx.restore();

  if (!tip_local) {
    return null;
  }
  return { x: x + tip_local.x * f, y: y - hop + tip_local.y };
}
