import { GAME_CONFIG } from '../config/gameConfig';
import type { AlmanacEntry, PlacedDecor, SaveState, SpotPhase, UpgradeId } from '../core/types';
import { DECOR_MAP } from '../data/decor';
import { ITEM_MAP } from '../data/items';
import { SPOT_DEFS } from '../data/spots';
import { UPGRADE_DEFS } from '../data/upgrades';
import { BuildOccupancy, CheckPlacement } from './decorSystem';
import { CreateSpotState } from './spotSystem';

/** LocalStorage 세이브 / 로드 / 초기화 */

export function CreateDefaultSave(now: number): SaveState {
  const spots: SaveState['spots'] = {};
  for (const def of SPOT_DEFS) {
    spots[def.id] = CreateSpotState(def);
  }
  const upgrades = {} as Record<UpgradeId, number>;
  for (const def of UPGRADE_DEFS) {
    upgrades[def.id] = 0;
  }
  return {
    version: GAME_CONFIG.save.version,
    gold: GAME_CONFIG.economy.start_gold,
    total_earned: 0,
    almanac: {},
    upgrades,
    spots,
    placed_decorations: [],
    decor_inventory: {},
    created_at: now,
    last_saved_at: now,
  };
}

function SafeNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function SafeCountMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') {
    for (const [key, value] of Object.entries(v as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        out[key] = value;
      }
    }
  }
  return out;
}

const VALID_PHASES: SpotPhase[] = ['IDLE', 'WORKING', 'COLLECTED'];

/** v1 세이브에만 있던 필드 (마이그레이션 입력용) */
interface LegacySaveV1 {
  items?: Record<string, number>; // 아이템별 누적 획득 수
  discovered?: Record<string, number>; // 아이템별 최초 획득 시각
  decor?: PlacedDecor[]; // 꾸미기 배치 (v1 에서는 항상 빈 배열)
}

type RawSave = Partial<SaveState> & LegacySaveV1;

/** 도감: v2 almanac 을 검증하거나, 없으면 v1 의 items + discovered 로 만든다 */
function NormalizeAlmanac(raw: RawSave): Record<string, AlmanacEntry> {
  const out: Record<string, AlmanacEntry> = {};
  if (raw.almanac && typeof raw.almanac === 'object') {
    for (const [id, entry] of Object.entries(raw.almanac as Record<string, Partial<AlmanacEntry>>)) {
      if (!ITEM_MAP[id] || !entry || typeof entry !== 'object') {
        continue;
      }
      const count = Math.max(0, Math.floor(SafeNumber(entry.count, 0)));
      const discovered = entry.discovered === true || count > 0;
      out[id] = { discovered, count, first_acquired_at: discovered ? SafeNumber(entry.first_acquired_at, 0) : 0 };
    }
    return out;
  }
  // v1 → v2 마이그레이션
  const counts = SafeCountMap(raw.items);
  const firsts = SafeCountMap(raw.discovered);
  for (const id of new Set([...Object.keys(counts), ...Object.keys(firsts)])) {
    if (!ITEM_MAP[id]) {
      continue;
    }
    const count = Math.max(0, Math.floor(counts[id] ?? 0));
    const first = firsts[id] ?? 0;
    if (count > 0 || first > 0) {
      out[id] = { discovered: true, count, first_acquired_at: first };
    }
  }
  return out;
}

/**
 * 데코: 배치 목록과 보관함을 검증한다.
 * - 알 수 없는 데코 id 는 버림
 * - 맵 변경 등으로 더 이상 놓을 수 없는(겹침·물 위) 데코는 보관함으로 돌려보냄
 */
function NormalizeDecor(raw: RawSave, out: SaveState): void {
  const inventory: Record<string, number> = {};
  for (const [id, count] of Object.entries(SafeCountMap(raw.decor_inventory))) {
    if (DECOR_MAP[id] && count > 0) {
      inventory[id] = Math.floor(count);
    }
  }
  out.decor_inventory = inventory;

  const list = Array.isArray(raw.placed_decorations) ? raw.placed_decorations : Array.isArray(raw.decor) ? raw.decor : [];
  const used_uids = new Set<string>();
  for (const item of list as Partial<PlacedDecor>[]) {
    if (!item || typeof item !== 'object' || typeof item.decor_id !== 'string' || !DECOR_MAP[item.decor_id]) {
      continue;
    }
    const placed: PlacedDecor = {
      uid: typeof item.uid === 'string' && item.uid && !used_uids.has(item.uid) ? item.uid : `m${used_uids.size}_${Date.now().toString(36)}`,
      decor_id: item.decor_id,
      col: Math.floor(SafeNumber(item.col, -1)),
      row: Math.floor(SafeNumber(item.row, -1)),
      rotation: ([0, 1, 2, 3] as const).includes(item.rotation as 0) ? (item.rotation as PlacedDecor['rotation']) : 0,
    };
    const check = CheckPlacement(out, placed.decor_id, placed.col, placed.row, placed.rotation, null, BuildOccupancy(out));
    if (check.ok) {
      out.placed_decorations.push(placed);
      used_uids.add(placed.uid);
    } else {
      inventory[placed.decor_id] = (inventory[placed.decor_id] ?? 0) + 1;
    }
  }
}

/**
 * 저장 데이터를 현재 데이터 정의에 맞게 정규화한다.
 * - 새로 추가된 스팟/업그레이드는 기본값으로 채움
 * - 삭제된 스팟은 무시, 잘못된 값은 기본값으로 대체
 * (버전 업 시 마이그레이션 로직도 여기에 추가)
 * - v1 → v2: items + discovered → almanac, decor → placed_decorations, decor_inventory 추가
 */
function NormalizeSave(raw: RawSave, now: number): SaveState {
  const base = CreateDefaultSave(now);
  const out: SaveState = {
    ...base,
    gold: Math.max(0, SafeNumber(raw.gold, base.gold)),
    total_earned: Math.max(0, SafeNumber(raw.total_earned, 0)),
    almanac: NormalizeAlmanac(raw),
    created_at: SafeNumber(raw.created_at, now),
    last_saved_at: SafeNumber(raw.last_saved_at, now),
  };

  const raw_upgrades = (raw.upgrades ?? {}) as Partial<Record<UpgradeId, number>>;
  for (const def of UPGRADE_DEFS) {
    const lv = Math.floor(SafeNumber(raw_upgrades[def.id], 0));
    out.upgrades[def.id] = Math.max(0, Math.min(def.max_level, lv));
  }

  const raw_spots = (raw.spots ?? {}) as SaveState['spots'];
  for (const def of SPOT_DEFS) {
    const saved = raw_spots[def.id];
    if (!saved) {
      continue;
    }
    const st = out.spots[def.id];
    st.unlocked = def.unlock_cost <= 0 || saved.unlocked === true;
    st.phase = VALID_PHASES.includes(saved.phase) ? saved.phase : 'IDLE';
    st.started_at = SafeNumber(saved.started_at, 0);
    st.duration = SafeNumber(saved.duration, 0);
    st.ready_at = SafeNumber(saved.ready_at, 0);
    st.pending_item_id = typeof saved.pending_item_id === 'string' ? saved.pending_item_id : null;
    st.auto = saved.auto === true && st.unlocked;
    if (st.phase === 'COLLECTED' && (!st.pending_item_id || !ITEM_MAP[st.pending_item_id])) {
      st.phase = 'IDLE';
      st.pending_item_id = null;
    }
  }
  NormalizeDecor(raw, out);
  return out;
}

export function LoadSave(now: number): SaveState {
  try {
    const raw = localStorage.getItem(GAME_CONFIG.save.key);
    if (!raw) {
      return CreateDefaultSave(now);
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return CreateDefaultSave(now);
    }
    return NormalizeSave(parsed as RawSave, now);
  } catch (err) {
    console.warn('[save] 세이브 로드 실패, 새 게임으로 시작합니다.', err);
    return CreateDefaultSave(now);
  }
}

export function WriteSave(save: SaveState, now: number): boolean {
  save.last_saved_at = now;
  try {
    localStorage.setItem(GAME_CONFIG.save.key, JSON.stringify(save));
    return true;
  } catch (err) {
    console.warn('[save] 저장 실패', err);
    return false;
  }
}

export function ClearSave(): void {
  try {
    localStorage.removeItem(GAME_CONFIG.save.key);
  } catch (err) {
    console.warn('[save] 삭제 실패', err);
  }
}
