import type { AlmanacMilestone, LootEntry, SaveState } from '../core/types';
import { ITEM_MAP } from '../data/items';
import { RecordAcquire } from './almanacSystem';

/**
 * 드롭 테이블에서 아이템 하나를 가중치 확률로 뽑는다.
 * - entry.weight 가 없으면 아이템의 unlock_weight 를 쓴다
 * - luck > 0 이면 일반 등급이 아닌 아이템의 가중치가 (1 + luck) 배가 된다 (데코·도감 희귀 보너스)
 */
export function RollLoot(table: LootEntry[], luck: number = 0, rng: () => number = Math.random): string {
  let total = 0;
  const weights = table.map((entry) => {
    const item = ITEM_MAP[entry.item_id];
    const base = entry.weight ?? item?.unlock_weight ?? 0;
    const w = item && item.rarity !== 'common' ? base * (1 + luck) : base;
    total += w;
    return w;
  });
  let pick = rng() * total;
  for (let i = 0; i < table.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      return table[i].item_id;
    }
  }
  return table[table.length - 1].item_id;
}

export function GetItemValue(item_id: string, value_mul: number): number {
  const item = ITEM_MAP[item_id];
  if (!item) {
    return 0;
  }
  return Math.max(1, Math.round(item.base_value * value_mul));
}

export interface GrantResult {
  gold: number;
  is_new: boolean;
  new_milestones: AlmanacMilestone[];
}

/** 아이템을 세이브에 지급 (도감 기록: discovered / count / first_acquired_at + 골드 환산) */
export function GrantItem(save: SaveState, item_id: string, count: number, value_mul: number, now: number): GrantResult {
  if (count <= 0 || !ITEM_MAP[item_id]) {
    return { gold: 0, is_new: false, new_milestones: [] };
  }
  const { is_new, new_milestones } = RecordAcquire(save, item_id, count, now);
  const gold = GetItemValue(item_id, value_mul) * count;
  save.gold += gold;
  save.total_earned += gold;
  return { gold, is_new, new_milestones };
}
