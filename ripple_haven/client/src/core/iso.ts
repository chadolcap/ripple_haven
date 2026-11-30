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

export function Clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
