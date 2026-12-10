import { GAME_CONFIG } from '../config/gameConfig';
import type { DecorDef, PlacedDecor, SaveState, TilePos } from '../core/types';
import { GetTile, GetTileZ, MAP_COL_COUNT, MAP_ROW_COUNT } from '../core/world';
import { DECOR_MAP } from '../data/decor';
import { MAP_PROPS, type TileType } from '../data/mapLayout';
import { SPOT_DEFS } from '../data/spots';
import { GetStationTiles, STATION_DEFS } from '../data/stations';
import { GetKindLockSpot } from './upgradeSystem';

/**
 * 이 꾸미기를 살 수 있는 상태인지 (2026-12-09)
 * - 특정 작업(낚시·채집·벌목) 보너스 꾸미기는 그 종류의 스팟을 하나라도 열어야 산다 (업그레이드와 같은 규칙)
 *   (예: 벌목장을 열기 전에는 노랑 텐트를 살 수 없다)
 * - 전체 대상·보부상 장식은 언제나 가능
 * 반환: 살 수 있으면 null, 아니면 먼저 열어야 할 스팟 이름
 */
export function GetDecorLockSpot(save: SaveState, def: DecorDef): string | null {
  return def.bonus_target === 'all' ? null : GetKindLockSpot(save, [def.bonus_target]);
}

/**
 * 꾸미기 배치 규칙 (footprint 점유 관리)
 * - 배치 가능 지형: 잔디 / 모래 / 고지대. footprint 의 모든 타일은 같은 높이여야 한다
 * - 고정 점유: 기본 소품(MAP_PROPS), 스팟 타일과 서는 타일, 운영자 집 타일, 생선가게·잡화점 건물
 * - 동적 점유: 이미 배치된 데코의 footprint
 */

export type Rotation = PlacedDecor['rotation'];

export type PlaceFail = 'bounds' | 'terrain' | 'blocked' | 'occupied' | 'slope';

export const PLACE_FAIL_TEXT: Record<PlaceFail, string> = {
  bounds: '맵 밖에는 둘 수 없어요',
  terrain: '물 위에는 둘 수 없어요',
  blocked: '스팟이나 소품과 겹쳐요',
  occupied: '다른 꾸미기와 겹쳐요',
  slope: '높이가 다른 땅에 걸쳐 있어요',
};

const PLACEABLE_TERRAIN = new Set<TileType>(['g', '.', 'h']);

export function TileKey(col: number, row: number): number {
  return row * MAP_COL_COUNT + col;
}

/** 지형 소품·스팟 등 고정 점유 타일 (한 번만 계산) */
const STATIC_BLOCKED: Set<number> = (() => {
  const set = new Set<number>();
  // 비켜나는 장식(blocks_decor 가 아닌 꽃·돌·조개 등)은 막지 않는다 — 꾸미기가 놓이면 renderer 가 그리지 않는다
  for (const prop of MAP_PROPS) {
    if (prop.blocks_decor) {
      set.add(TileKey(prop.col, prop.row));
    }
  }
  for (const def of SPOT_DEFS) {
    set.add(TileKey(def.tile.col, def.tile.row));
    set.add(TileKey(def.stand_tile.col, def.stand_tile.row));
    for (const tree of def.trees ?? []) {
      set.add(TileKey(tree.col, tree.row)); // 벌목장 나무
    }
  }
  const home = GAME_CONFIG.caretaker.home_tile;
  set.add(TileKey(home.col, home.row));
  // 생선가게·잡화점 건물 (12차)
  for (const st of STATION_DEFS) {
    for (const t of GetStationTiles(st)) {
      set.add(TileKey(t.col, t.row));
    }
  }
  return set;
})();

/** 회전이 반영된 footprint 크기 */
export function GetFootprintSize(def: DecorDef, rotation: Rotation): { w: number; h: number } {
  return rotation % 2 === 0 ? { w: def.footprint.w, h: def.footprint.h } : { w: def.footprint.h, h: def.footprint.w };
}

export function GetFootprintTiles(def: DecorDef, col: number, row: number, rotation: Rotation): TilePos[] {
  const size = GetFootprintSize(def, rotation);
  const out: TilePos[] = [];
  for (let r = 0; r < size.h; r++) {
    for (let c = 0; c < size.w; c++) {
      out.push({ col: col + c, row: row + r });
    }
  }
  return out;
}

/** footprint 중심의 월드 좌표 — 스프라이트 기준점이자 깊이 정렬 기준 */
export function GetDecorCenter(def: DecorDef, col: number, row: number, rotation: Rotation): { x: number; y: number } {
  const size = GetFootprintSize(def, rotation);
  return { x: col + size.w / 2, y: row + size.h / 2 };
}

/** 지형만 놓고 볼 때 데코를 둘 수 있는 타일인지 (꾸미기 모드 격자 표시용) */
export function IsTilePlaceable(col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= MAP_COL_COUNT || row >= MAP_ROW_COUNT) {
    return false;
  }
  return PLACEABLE_TERRAIN.has(GetTile(col, row)) && !STATIC_BLOCKED.has(TileKey(col, row));
}

/** 배치된 데코의 점유 맵 (타일 키 → uid). ignore_uid 는 이동 중인 데코 제외용 */
export function BuildOccupancy(save: SaveState, ignore_uid: string | null = null): Map<number, string> {
  const map = new Map<number, string>();
  for (const placed of save.placed_decorations) {
    const def = DECOR_MAP[placed.decor_id];
    if (!def || placed.uid === ignore_uid) {
      continue;
    }
    for (const t of GetFootprintTiles(def, placed.col, placed.row, placed.rotation)) {
      map.set(TileKey(t.col, t.row), placed.uid);
    }
  }
  return map;
}

export interface PlaceCheck {
  ok: boolean;
  reason: PlaceFail | null; // 첫 번째 실패 사유
  tiles: TilePos[]; // footprint 전체
  bad: TilePos[]; // 문제가 있는 타일
}

export function CheckPlacement(
  save: SaveState,
  decor_id: string,
  col: number,
  row: number,
  rotation: Rotation,
  ignore_uid: string | null = null,
  occupancy: Map<number, string> | null = null,
): PlaceCheck {
  const def = DECOR_MAP[decor_id];
  if (!def) {
    return { ok: false, reason: 'bounds', tiles: [], bad: [] };
  }
  const occ = occupancy ?? BuildOccupancy(save, ignore_uid);
  const tiles = GetFootprintTiles(def, col, row, rotation);
  const bad: TilePos[] = [];
  let reason: PlaceFail | null = null;
  const base_z = GetTileZ(col, row);
  const Fail = (t: TilePos, why: PlaceFail) => {
    bad.push(t);
    reason = reason ?? why;
  };
  for (const t of tiles) {
    if (t.col < 0 || t.row < 0 || t.col >= MAP_COL_COUNT || t.row >= MAP_ROW_COUNT) {
      Fail(t, 'bounds');
    } else if (!PLACEABLE_TERRAIN.has(GetTile(t.col, t.row))) {
      Fail(t, 'terrain');
    } else if (STATIC_BLOCKED.has(TileKey(t.col, t.row))) {
      Fail(t, 'blocked');
    } else if (occ.has(TileKey(t.col, t.row))) {
      Fail(t, 'occupied');
    } else if (Math.abs(GetTileZ(t.col, t.row) - base_z) > 0.001) {
      Fail(t, 'slope');
    }
  }
  return { ok: bad.length === 0, reason, tiles, bad };
}

/** 타일 위에 배치된 데코 찾기 */
export function FindDecorAt(save: SaveState, tile: TilePos): PlacedDecor | null {
  const uid = BuildOccupancy(save).get(TileKey(tile.col, tile.row));
  return uid ? (save.placed_decorations.find((p) => p.uid === uid) ?? null) : null;
}

export function IsDecorTile(save: SaveState, tile: TilePos): boolean {
  return BuildOccupancy(save).has(TileKey(tile.col, tile.row));
}

/** 꾸미기 모드 편집 상태 (main 이 관리, 렌더러·HUD 는 읽기만) */
export interface DecorEditState {
  active: boolean; // 꾸미기 모드 여부
  placing: {
    decor_id: string;
    uid: string | null; // null = 보관함에서 새로 배치, 값 = 기존 데코 이동
    col: number;
    row: number;
    rotation: Rotation;
  } | null;
  selected_uid: string | null; // 선택된 배치 데코
}

/** 배치·선택한 데코를 둘러싼 원 위의 조작 아이콘 (회전 / 이동 / 완료 / 회수) */
export type DecorHandle = 'rotate' | 'move' | 'confirm' | 'retrieve';

export function CreateDecorUid(now: number): string {
  return `d${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}
