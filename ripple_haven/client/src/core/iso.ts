import { GAME_CONFIG } from '../config/gameConfig';

/**
 * 아이소메트릭 좌표 변환 (2:1 타일)
 *
 *   월드 좌표 : (x = col, y = row, z = 높이단계) — 타일 단위 실수
 *   보드 좌표 : 카메라 적용 전 픽셀 좌표 (원점 = 타일 (0,0)의 위 꼭짓점)
 *   화면 좌표 : Camera.BoardToView 로 변환 (zoom/offset 적용)
 */
const HALF_W = GAME_CONFIG.tile.width / 2;
const HALF_H = GAME_CONFIG.tile.height / 2;
const ELEV = GAME_CONFIG.tile.elev_step;

export interface Vec2 {
  x: number;
  y: number;
}

/** 월드(타일 단위) → 보드 픽셀 */
export function WorldToScreen(wx: number, wy: number, wz: number = 0): Vec2 {
  return {
    x: (wx - wy) * HALF_W,
    y: (wx + wy) * HALF_H - wz * ELEV,
  };
}

/** 보드 픽셀 → 월드(타일 단위). wz 높이 평면 위의 점으로 역변환한다 */
export function ScreenToWorld(sx: number, sy: number, wz: number = 0): Vec2 {
  const diff = sx / HALF_W; // wx - wy
  const sum = (sy + wz * ELEV) / HALF_H; // wx + wy
  return {
    x: (sum + diff) / 2,
    y: (sum - diff) / 2,
  };
}

/** 아이소메트릭 깊이 값 — 클수록 화면 앞(나중에 그림) */
export function IsoDepth(wx: number, wy: number, bias: number = 0): number {
  return wx + wy + bias;
}

/** 여러 칸을 차지하는 오브젝트의 바닥 사각형 [x0, x1) × [y0, y1) 과 정렬 깊이 */
export interface FootprintBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  depth: number;
}

const DEPTH_EPS = 1e-3;

/**
 * 움직이는 캐릭터(점)의 정렬 키 — footprint 사각형과 직접 비교해 깊이를 보정한다.
 *
 * 다중 칸 오브젝트를 중심점 깊이 하나로만 비교하면, 2×1 처럼 긴 오브젝트 옆에 선 캐릭터의
 * 앞뒤가 뒤바뀐다 (예: 벤치 6~8×10~11 의 중심 깊이 17.5, 바로 앞 (6.2, 11.1) 의 깊이 17.3).
 *   - 앞: x ≥ x1 또는 y ≥ y1 (오른쪽 앞면 / 왼쪽 앞면 너머)  → 키 하한 = 오브젝트 깊이 + ε
 *   - 뒤: x ≤ x0 또는 y ≤ y0 (뒤쪽 면 너머)                → 키 상한 = 오브젝트 깊이 − ε
 *   - 앞·뒤 조건이 둘 다 맞으면 화면에서 옆으로 비껴 있어 겹치지 않으므로 보정하지 않는다
 *   - 사각형 안(지나가는 중)이거나 조건끼리 모순이면 원래 깊이를 쓴다
 */
export function MoverSortKey(px: number, py: number, depth: number, boxes: readonly FootprintBox[]): number {
  let lo = -Infinity;
  let hi = Infinity;
  for (const b of boxes) {
    const front = px >= b.x1 || py >= b.y1;
    const behind = px <= b.x0 || py <= b.y0;
    if (front && !behind) {
      lo = Math.max(lo, b.depth + DEPTH_EPS);
    } else if (behind && !front) {
      hi = Math.min(hi, b.depth - DEPTH_EPS);
    }
  }
  if (lo > hi) {
    return depth;
  }
  return Math.min(hi, Math.max(lo, depth));
}

export function Clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
