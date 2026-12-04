import { FEED_BALANCE } from '../config/balance';
import type { FeedDef } from '../core/types';
import { ITEM_MAP } from './items';

/**
 * 동물 도우미 먹이 (2026-12-04)
 * - 아이템 먹이: 낚시·채집·벌목으로 얻은 아이템 중 먹을 수 있는 것 (EDIBLE_ITEMS). 일하는 시간은 등급으로 정한다
 * - 보부상 먹이: 거북이 보부상이 머무는 동안 골드로 산다 (FEED_DEFS). 가장 오래 일한다
 * 가격·시간 수치는 config/balance.ts 의 HELPER_ENERGY_BALANCE · FEED_BALANCE
 */

export const FEED_DEFS: FeedDef[] = [
  { id: 'turtle_feed', name: '거북이 특제 사료', desc: '바다 건너 온 든든한 사료. 하루 종일 힘이 나요.', cost: FEED_BALANCE.turtle_feed.cost, work_sec: FEED_BALANCE.turtle_feed.work_sec, icon: 'turtle_feed' },
];

export const FEED_MAP: Record<string, FeedDef> = Object.fromEntries(FEED_DEFS.map((f) => [f.id, f]));

/**
 * 먹이로 줄 수 있는 아이템 — 어종(전설 제외) + 식물·벌레류 채집물 + 솔방울
 * 조약돌·조개·깃털·불가사리·목재·보석류·전설은 먹지 않는다
 */
export const EDIBLE_ITEMS: ReadonlySet<string> = new Set([
  // 어종
  'minnow', 'crucian', 'shrimp', 'mackerel', 'flatfish', 'crab', 'trout', 'salmon', 'pufferfish', 'squid', 'golden_carp', 'octopus',
  // 채집물
  'wildflower', 'acorn', 'mushroom', 'snail', 'clover', 'ladybug', 'butterfly', 'stag_beetle',
  // 목재
  'pinecone',
]);

export function IsEdibleItem(item_id: string): boolean {
  const item = ITEM_MAP[item_id];
  return !!item && item.rarity !== 'legendary' && EDIBLE_ITEMS.has(item_id);
}
