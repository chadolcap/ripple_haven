import { PITY_BALANCE } from '../config/balance';
import type { LootEntry, SaveState, SpotDef } from '../core/types';
import { ITEM_MAP } from '../data/items';
import { IsDiscovered, RecordAcquire, type AlmanacReward } from './almanacSystem';
import { AddToBag } from './inventorySystem';

/**
 * 드롭 테이블에서 아이템 하나를 가중치 확률로 뽑는다.
 * - entry.weight 가 없으면 아이템의 weight 를 쓴다
 * - luck > 0 이면 일반 등급이 아닌 아이템의 가중치가 (1 + luck) 배가 된다 (데코·도감 희귀 보너스)
 */
export function RollLoot(table: LootEntry[], luck: number = 0, rng: () => number = Math.random): string {
  let total = 0;
  const weights = table.map((entry) => {
    const item = ITEM_MAP[entry.item_id];
    const base = entry.weight ?? item?.weight ?? 0;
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

/**
 * 스팟 획득물 굴림 + 전설 천장 (2026-12-07)
 * - 그 스팟의 전설 중 도감에 없는 것이 있으면, 못 얻은 횟수를 save.legend_pity 에 센다
 * - PITY_BALANCE.legendary_rolls 번째에는 그 전설로 확정하고 횟수를 0 으로 돌린다
 * - 전설을 모두 얻은 스팟은 세지 않는다 (천장은 도감 완성 시간의 운 편차를 줄이는 장치)
 */
export function RollSpotLoot(save: SaveState, def: SpotDef, luck: number, rng: () => number = Math.random): string {
  const missing = def.loot_table.find((e) => ITEM_MAP[e.item_id]?.rarity === 'legendary' && !IsDiscovered(save, e.item_id));
  if (!missing) {
    delete save.legend_pity[def.id];
    return RollLoot(def.loot_table, luck, rng);
  }
  const count = (save.legend_pity[def.id] ?? 0) + 1;
  const item_id = count >= PITY_BALANCE.legendary_rolls ? missing.item_id : RollLoot(def.loot_table, luck, rng);
  if (ITEM_MAP[item_id]?.rarity === 'legendary') {
    delete save.legend_pity[def.id];
  } else {
    save.legend_pity[def.id] = count;
  }
  return item_id;
}

/** 드롭 풀의 아이템별 확률 (0~1). RollLoot 와 같은 가중치 규칙 — 도감 상세의 출현 확률 표시용 */
export function GetDropChances(table: LootEntry[], luck: number = 0): Record<string, number> {
  let total = 0;
  const weights = table.map((entry) => {
    const item = ITEM_MAP[entry.item_id];
    const base = entry.weight ?? item?.weight ?? 0;
    const w = item && item.rarity !== 'common' ? base * (1 + luck) : base;
    total += w;
    return w;
  });
  const out: Record<string, number> = {};
  table.forEach((entry, i) => {
    out[entry.item_id] = (out[entry.item_id] ?? 0) + (total > 0 ? weights[i] / total : 0);
  });
  return out;
}

export function GetItemValue(item_id: string, value_mul: number): number {
  const item = ITEM_MAP[item_id];
  if (!item) {
    return 0;
  }
  return Math.max(1, Math.round(item.base_value * value_mul));
}

export interface GrantResult {
  gold: number; // 가방이 가득 차 바로 판 골드 (가방에 들어갔으면 0)
  stored: number; // 가방에 들어간 수
  overflow: number; // 가방이 가득 차 바로 판 수
  is_new: boolean;
  new_milestones: AlmanacReward[]; // 새로 「수령 가능」이 된 도감 보상
}

/**
 * 아이템 지급 (12차) — 도감 기록(discovered / count / first_acquired_at) 후 가방에 넣는다.
 * 골드는 생선가게·잡화점에서 팔아 번다. 가방이 가득 차면 넘친 것만 평소 단가의 일부로 바로 판다.
 */
export function GrantItem(save: SaveState, item_id: string, count: number, now: number): GrantResult {
  if (count <= 0 || !ITEM_MAP[item_id]) {
    return { gold: 0, stored: 0, overflow: 0, is_new: false, new_milestones: [] };
  }
  const { is_new, new_milestones } = RecordAcquire(save, item_id, count, now);
  const add = AddToBag(save, item_id, count, now);
  return { gold: add.overflow_gold, stored: add.stored, overflow: add.overflow, is_new, new_milestones };
}
