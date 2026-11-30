import type { AlmanacEntry, AlmanacMilestone, ItemCategory, SaveState } from '../core/types';
import { ALMANAC_MILESTONES } from '../data/almanac';
import { ITEM_DEFS, ITEM_MAP } from '../data/items';

/**
 * 도감 시스템
 *   획득 → RecordAcquire (discovered / count / first_acquired_at 기록) → 수집률 → 마일스톤 보너스
 */

const EMPTY_ENTRY: Readonly<AlmanacEntry> = { discovered: false, count: 0, first_acquired_at: 0 };

/** 도감 기록 조회 (기록이 없으면 빈 기록 — 세이브에는 추가하지 않음) */
export function GetAlmanacEntry(save: SaveState, item_id: string): Readonly<AlmanacEntry> {
  return save.almanac[item_id] ?? EMPTY_ENTRY;
}

export function IsDiscovered(save: SaveState, item_id: string): boolean {
  return save.almanac[item_id]?.discovered === true;
}

export interface AlmanacProgress {
  found: number;
  total: number;
  ratio: number;
}

export function GetAlmanacProgress(save: SaveState, category: ItemCategory | 'all' = 'all'): AlmanacProgress {
  let found = 0;
  let total = 0;
  for (const item of ITEM_DEFS) {
    if (category !== 'all' && item.category !== category) {
      continue;
    }
    total++;
    if (IsDiscovered(save, item.id)) {
      found++;
    }
  }
  return { found, total, ratio: total > 0 ? found / total : 0 };
}

export function IsMilestoneReached(save: SaveState, m: AlmanacMilestone): boolean {
  return GetAlmanacProgress(save, m.category).ratio >= m.ratio - 1e-9;
}

export function GetReachedMilestones(save: SaveState): AlmanacMilestone[] {
  return ALMANAC_MILESTONES.filter((m) => IsMilestoneReached(save, m));
}

export interface AcquireResult {
  is_new: boolean;
  new_milestones: AlmanacMilestone[]; // 이번 획득으로 새로 달성한 마일스톤
}

/** 아이템 획득을 도감에 기록한다 */
export function RecordAcquire(save: SaveState, item_id: string, count: number, now: number): AcquireResult {
  if (count <= 0 || !ITEM_MAP[item_id]) {
    return { is_new: false, new_milestones: [] };
  }
  let entry = save.almanac[item_id];
  if (!entry) {
    entry = { discovered: false, count: 0, first_acquired_at: 0 };
    save.almanac[item_id] = entry;
  }
  const is_new = !entry.discovered;
  // 수집률은 새 발견일 때만 바뀌므로 그때만 마일스톤을 비교한다
  const before = is_new ? new Set(GetReachedMilestones(save).map((m) => m.id)) : null;
  entry.count += count;
  if (is_new) {
    entry.discovered = true;
    entry.first_acquired_at = now;
  }
  const new_milestones = before ? GetReachedMilestones(save).filter((m) => !before.has(m.id)) : [];
  return { is_new, new_milestones };
}
