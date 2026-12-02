import { DOCK_Z, MAP_ROWS, TILE_Z, type TileType } from '../data/mapLayout';
import { SPOT_DEFS } from '../data/spots';
import { FindStationAtTile } from '../data/stations';
import type { Rect } from './camera';
import { WorldToScreen } from './iso';
import type { TilePos } from './types';

/** 타일 맵 조회 유틸 */
export const MAP_ROW_COUNT = MAP_ROWS.length;
export const MAP_COL_COUNT = MAP_ROWS[0].length;

export function GetTile(col: number, row: number): TileType {
  if (row < 0 || row >= MAP_ROW_COUNT || col < 0 || col >= MAP_COL_COUNT) {
    return '~';
  }
  return MAP_ROWS[row][col] as TileType;
}

/** 지형 높이 (부두는 물 높이로 취급 — 부두 상판은 별도 오브젝트) */
export function GetTileZ(col: number, row: number): number {
  return TILE_Z[GetTile(col, row)];
}

/** 캐릭터/소품이 서는 높이 */
export function GetStandZ(col: number, row: number): number {
  const tile = GetTile(col, row);
  return tile === 'd' ? DOCK_Z : TILE_Z[tile];
}

export function IsWaterTile(tile: TileType): boolean {
  return tile === '~' || tile === '-' || tile === 'p' || tile === 'd';
}

/** 운영자가 걸어갈 수 있는 타일 (생선가게·잡화점 건물은 제외) */
export function IsWalkable(col: number, row: number): boolean {
  const tile = GetTile(col, row);
  return (tile === 'g' || tile === '.' || tile === 'h' || tile === 'd') && !FindStationAtTile({ col, row });
}

export function FindSpotAtTile(pos: TilePos): string | null {
  for (const def of SPOT_DEFS) {
    if (def.tile.col === pos.col && def.tile.row === pos.row) {
      return def.id;
    }
  }
  for (const def of SPOT_DEFS) {
    if (def.stand_tile.col === pos.col && def.stand_tile.row === pos.row) {
      return def.id;
    }
  }
  return null;
}

/** 섬(깊은 바다 제외) 영역의 보드 좌표 범위 — 화면 맞춤/팬 제한에 사용 */
export function GetIslandBounds(): Rect {
  let min_x = Infinity;
  let min_y = Infinity;
  let max_x = -Infinity;
  let max_y = -Infinity;
  const include = (col: number, row: number, z: number) => {
    const corners = [
      WorldToScreen(col, row, z),
      WorldToScreen(col + 1, row, z),
      WorldToScreen(col + 1, row + 1, z),
      WorldToScreen(col, row + 1, z),
    ];
    for (const p of corners) {
      min_x = Math.min(min_x, p.x);
      max_x = Math.max(max_x, p.x);
      min_y = Math.min(min_y, p.y);
      max_y = Math.max(max_y, p.y);
    }
  };
  for (let row = 0; row < MAP_ROW_COUNT; row++) {
    for (let col = 0; col < MAP_COL_COUNT; col++) {
      if (GetTile(col, row) !== '~') {
        include(col, row, GetTileZ(col, row));
      }
    }
  }
  for (const def of SPOT_DEFS) {
    include(def.tile.col, def.tile.row, GetStandZ(def.tile.col, def.tile.row));
  }
  // 나무·마커가 위로 솟아 있으므로 위쪽 여유를 더 준다
  min_y -= 70;
  max_y += 10;
  return { x: min_x, y: min_y, w: max_x - min_x, h: max_y - min_y };
}
