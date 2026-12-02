import type { AlmanacEntry, AlmanacMilestone, BonusTarget, BonusType, ItemCategory, SaveState } from '../core/types';
import { ALMANAC_MILESTONES, ALMANAC_SETS } from '../data/almanac';
import { ITEM_DEFS, ITEM_MAP } from '../data/items';

/**
 * 도감 시스템
 *   획득 → RecordAcquire (discovered / count / first_acquired_at 기록) → 수집률·세트 달성
 *   → 「수령 가능」 → ClaimReward (claimed_rewards 기록) → 보너스 영구 적용 (bonusSystem)
 */

const EMPTY_ENTRY: Readonly<AlmanacEntry> = { discovered: false, count: 0, first_acquired_at: 0, last_acquired_at: 0, seen: true };

/** 도감 기록 조회 (기록이 없으면 빈 기록 — 세이브에는 추가하지 않음) */
export function GetAlmanacEntry(save: SaveState, item_id: string): Readonly<AlmanacEntry> {
  return save.almanac[item_id] ?? EMPTY_ENTRY;
}

export function IsDiscovered(save: SaveState, item_id: string): boolean {
  return save.almanac[item_id]?.discovered === true;
}

/** 새로 발견했지만 아직 도감에서 확인하지 않은 아이템 수 (NEW 배지) */
export function CountUnseen(save: SaveState): number {
  let n = 0;
  for (const item of ITEM_DEFS) {
    const e = save.almanac[item.id];
    if (e?.discovered && e.seen === false) {
      n++;
    }
  }
  return n;
}

export function IsUnseen(save: SaveState, item_id: string): boolean {
  const e = save.almanac[item_id];
  return !!e?.discovered && e.seen === false;
}

/** 도감에서 확인 → NEW 배지 해제 */
export function MarkSeen(save: SaveState, item_id: string): boolean {
  const e = save.almanac[item_id];
  if (e?.discovered && e.seen === false) {
    e.seen = true;
    return true;
  }
  return false;
}

export function MarkAllSeen(save: SaveState): number {
  let n = 0;
  for (const id of Object.keys(save.almanac)) {
    if (MarkSeen(save, id)) {
      n++;
    }
  }
  return n;
}

/** "25 / 27 (92.6%)" 형식 */
export function FormatProgress(p: { found: number; total: number }): string {
  const pct = p.total > 0 ? (p.found / p.total) * 100 : 0;
  return `${p.found} / ${p.total} (${Number.isInteger(pct) ? pct : pct.toFixed(1)}%)`;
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

// ── 도감 보상 (마일스톤 + 테마 세트) ──

export type AlmanacRewardKind = 'milestone' | 'set';

/** 마일스톤·세트를 같은 형태로 다루기 위한 보상 정의 */
export interface AlmanacReward {
  id: string;
  kind: AlmanacRewardKind;
  name: string;
  bonus_type: BonusType;
  bonus_value: number;
  bonus_target: BonusTarget;
}

export const ALMANAC_REWARDS: AlmanacReward[] = [
  ...ALMANAC_MILESTONES.map((m): AlmanacReward => ({ id: m.id, kind: 'milestone', name: m.name, bonus_type: m.bonus_type, bonus_value: m.bonus_value, bonus_target: m.bonus_target })),
  ...ALMANAC_SETS.map((s): AlmanacReward => ({ id: s.id, kind: 'set', name: s.name, bonus_type: s.bonus_type, bonus_value: s.bonus_value, bonus_target: s.bonus_target })),
];

export const ALMANAC_REWARD_MAP: Record<string, AlmanacReward> = Object.fromEntries(ALMANAC_REWARDS.map((r) => [r.id, r]));
const MILESTONE_MAP = Object.fromEntries(ALMANAC_MILESTONES.map((m) => [m.id, m]));
const SET_MAP = Object.fromEntries(ALMANAC_SETS.map((s) => [s.id, s]));

export interface RewardProgress {
  found: number;
  need: number;
}

/** 보상 달성 진행도 — 마일스톤은 범위 수집 수, 세트는 구성 아이템 발견 수 */
export function GetRewardProgress(save: SaveState, reward_id: string): RewardProgress {
  const m = MILESTONE_MAP[reward_id];
  if (m) {
    const p = GetAlmanacProgress(save, m.category);
    return { found: p.found, need: Math.ceil(p.total * m.ratio - 1e-9) };
  }
  const set = SET_MAP[reward_id];
  if (set) {
    const items = set.items.filter((id) => ITEM_MAP[id]);
    return { found: items.filter((id) => IsDiscovered(save, id)).length, need: items.length };
  }
  return { found: 0, need: 0 };
}

export function IsRewardReached(save: SaveState, reward_id: string): boolean {
  const p = GetRewardProgress(save, reward_id);
  return p.need > 0 && p.found >= p.need;
}

export function IsRewardClaimed(save: SaveState, reward_id: string): boolean {
  return (save.claimed_rewards[reward_id] ?? 0) > 0;
}

/** locked: 미달성 · claimable: 달성했지만 아직 안 받음 · claimed: 받아서 적용 중 */
export type RewardState = 'locked' | 'claimable' | 'claimed';

export function GetRewardState(save: SaveState, reward_id: string): RewardState {
  if (IsRewardClaimed(save, reward_id)) {
    return 'claimed';
  }
  return IsRewardReached(save, reward_id) ? 'claimable' : 'locked';
}

export function GetClaimableRewards(save: SaveState): AlmanacReward[] {
  return ALMANAC_REWARDS.filter((r) => GetRewardState(save, r.id) === 'claimable');
}

export function CountClaimable(save: SaveState): number {
  return GetClaimableRewards(save).length;
}

/** 달성했지만 아직 받지 않은 보상 1개 수령. 미달성·이미 수령·없는 id 면 null (연타해도 1회) */
export function ClaimReward(save: SaveState, reward_id: string, now: number): AlmanacReward | null {
  const reward = ALMANAC_REWARD_MAP[reward_id];
  if (!reward || GetRewardState(save, reward_id) !== 'claimable') {
    return null;
  }
  save.claimed_rewards[reward_id] = Math.max(1, now);
  return reward;
}

export function ClaimAllRewards(save: SaveState, now: number): AlmanacReward[] {
  const out: AlmanacReward[] = [];
  for (const r of GetClaimableRewards(save)) {
    const got = ClaimReward(save, r.id, now);
    if (got) {
      out.push(got);
    }
  }
  return out;
}

/** 수령해서 보너스가 적용되는 보상 목록 (정의에서 사라진 id 는 무시) */
export function GetClaimedRewards(save: SaveState): AlmanacReward[] {
  return ALMANAC_REWARDS.filter((r) => IsRewardClaimed(save, r.id));
}

function GetReachedRewardIds(save: SaveState): Set<string> {
  return new Set(ALMANAC_REWARDS.filter((r) => IsRewardReached(save, r.id)).map((r) => r.id));
}

export interface AcquireResult {
  is_new: boolean;
  new_milestones: AlmanacReward[]; // 이번 획득으로 새로 「수령 가능」이 된 보상 (마일스톤 + 세트)
}

/** 아이템 획득을 도감에 기록한다 */
export function RecordAcquire(save: SaveState, item_id: string, count: number, now: number): AcquireResult {
  if (count <= 0 || !ITEM_MAP[item_id]) {
    return { is_new: false, new_milestones: [] };
  }
  let entry = save.almanac[item_id];
  if (!entry) {
    entry = { discovered: false, count: 0, first_acquired_at: 0, last_acquired_at: 0, seen: true };
    save.almanac[item_id] = entry;
  }
  const is_new = !entry.discovered;
  // 수집률·세트 달성은 새 발견일 때만 바뀌므로 그때만 비교한다
  const before = is_new ? GetReachedRewardIds(save) : null;
  entry.count += count;
  entry.last_acquired_at = now;
  if (is_new) {
    entry.discovered = true;
    entry.first_acquired_at = now;
    entry.seen = false; // 도감에서 확인할 때까지 NEW 배지
  }
  const new_milestones = before
    ? ALMANAC_REWARDS.filter((r) => !before.has(r.id) && GetRewardState(save, r.id) === 'claimable')
    : [];
  return { is_new, new_milestones };
}
