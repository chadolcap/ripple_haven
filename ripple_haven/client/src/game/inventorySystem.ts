import { BAG_BALANCE } from '../config/balance';
import type { SaveState, ShopRecord, ShopType } from '../core/types';
import { ITEM_MAP } from '../data/items';
import { ShopForCategory } from '../data/stations';
import { GetSpotValueMul } from './bonusSystem';
import { GetItemValue } from './lootSystem';
import { CalcBagCapacity, GetUpgradeLevel } from './upgradeSystem';

/**
 * 가방 · 생선가게 · 잡화점 (12차) — 세이브를 직접 다루는 순수 로직 (UI·연출·시계 없음)
 * - 수령한 아이템은 골드 대신 가방(save.inventory)에 들어간다
 * - 가방 용량은 아이템 총 수량 기준. 넘치는 아이템은 평소 단가 × overflow_sell_ratio 로 즉시 판매 (이벤트 배율 없음)
 * - 생선가게는 어종만, 잡화점은 채집물만 사들인다
 * - 판매 단가 = 아이템 기본값 × 가치 배율(흥정 솜씨·꾸미기·도감) × 이벤트 배율(호출하는 쪽이 넘긴다)
 */

export function CreateShopRecord(): ShopRecord {
  return { total_sales: 0, items_sold: 0, sold_by_item: {}, last_sold_at: 0, event_sales: 0 };
}

export function CreateShopState(): Record<ShopType, ShopRecord> {
  return { fish: CreateShopRecord(), general: CreateShopRecord() };
}

/** 「큰 가방」 레벨로 용량을 다시 계산해 세이브에 맞춘다 (업그레이드·로드 직후) */
export function SyncBagCapacity(save: SaveState): number {
  save.bagCapacity = CalcBagCapacity(GetUpgradeLevel(save, 'bag'));
  return save.bagCapacity;
}

export function GetBagCount(save: SaveState): number {
  let n = 0;
  for (const count of Object.values(save.inventory)) {
    n += count;
  }
  return n;
}

export function GetBagFree(save: SaveState): number {
  return Math.max(0, save.bagCapacity - GetBagCount(save));
}

/** 이 아이템을 사들이는 상점 */
export function GetItemShop(item_id: string): ShopType | null {
  const item = ITEM_MAP[item_id];
  return item ? ShopForCategory(item.category) : null;
}

export function IsShopItem(shop: ShopType, item_id: string): boolean {
  // 분류 → 상점 규칙은 ShopForCategory 하나로 정한다 (잡화점은 채집물·목재를 함께 산다)
  return GetItemShop(item_id) === shop;
}

/** 가방에서 이 상점이 사들이는 품목만 (수량 > 0) */
export function GetShopItems(save: SaveState, shop: ShopType): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(save.inventory)) {
    if (n > 0 && IsShopItem(shop, id)) {
      out[id] = n;
    }
  }
  return out;
}

/** 평소 단가 (이벤트 배율 제외) */
export function GetBasePrice(save: SaveState, item_id: string): number {
  const item = ITEM_MAP[item_id];
  return item ? GetItemValue(item_id, GetSpotValueMul(save, item.spot_type)) : 0;
}

/** 판매 단가 = 평소 단가 × 이벤트 배율 (반올림, 최소 1) */
export function GetSellPrice(save: SaveState, item_id: string, multiplier: number = 1): number {
  const base = GetBasePrice(save, item_id);
  return base > 0 ? Math.max(1, Math.round(base * Math.max(1, multiplier))) : 0;
}

/** 가방이 가득 차 넘친 아이템 1개의 즉시 판매가 (평소 단가 기준) */
export function GetOverflowPrice(save: SaveState, item_id: string): number {
  return Math.max(1, Math.floor(GetBasePrice(save, item_id) * BAG_BALANCE.overflow_sell_ratio));
}

/** 가방 안 상점 품목을 모두 팔면 받을 골드 */
export function GetShopValue(save: SaveState, shop: ShopType, multiplier: number = 1): number {
  let sum = 0;
  for (const [id, n] of Object.entries(GetShopItems(save, shop))) {
    sum += GetSellPrice(save, id, multiplier) * n;
  }
  return sum;
}

function RecordSale(save: SaveState, shop: ShopType, item_id: string, count: number, gold: number, event_gold: number, now: number): void {
  const rec = save.shopState[shop];
  rec.total_sales += gold;
  rec.items_sold += count;
  rec.sold_by_item[item_id] = (rec.sold_by_item[item_id] ?? 0) + count;
  rec.last_sold_at = now;
  rec.event_sales += event_gold;
  save.gold += gold;
  save.total_earned += gold;
}

export interface AddResult {
  stored: number; // 가방에 들어간 수
  overflow: number; // 자리가 없어 바로 판 수
  overflow_gold: number; // 넘친 아이템 판매 골드
}

/** 가방에 넣는다. 자리가 모자라면 남는 것은 할인가로 바로 판다 (그 아이템을 사들이는 상점의 기록에 남긴다) */
export function AddToBag(save: SaveState, item_id: string, count: number, now: number): AddResult {
  const shop = GetItemShop(item_id);
  if (count <= 0 || !shop) {
    return { stored: 0, overflow: 0, overflow_gold: 0 };
  }
  const stored = Math.min(count, GetBagFree(save));
  if (stored > 0) {
    save.inventory[item_id] = (save.inventory[item_id] ?? 0) + stored;
  }
  const overflow = count - stored;
  let overflow_gold = 0;
  if (overflow > 0) {
    overflow_gold = GetOverflowPrice(save, item_id) * overflow;
    RecordSale(save, shop, item_id, overflow, overflow_gold, 0, now);
  }
  return { stored, overflow, overflow_gold };
}

/** 가방에서 꺼낸다 (실제로 꺼낸 수를 돌려준다). 0 이 되면 항목을 지운다 */
export function RemoveFromBag(save: SaveState, item_id: string, count: number): number {
  const have = save.inventory[item_id] ?? 0;
  const take = Math.max(0, Math.min(have, Math.floor(count)));
  if (take <= 0) {
    return 0;
  }
  if (have - take <= 0) {
    delete save.inventory[item_id];
  } else {
    save.inventory[item_id] = have - take;
  }
  return take;
}

export interface SellResult {
  shop: ShopType;
  gold: number;
  count: number;
  event_bonus: number; // 이벤트 배율로 더 받은 골드
  items: Record<string, number>; // 실제로 판 아이템별 수
  rejected: number; // 이 상점이 사지 않는 품목이라 팔지 못한 수
}

/**
 * 상점에 판다. 그 상점이 사들이는 품목만 팔고, 수량이 가방보다 많으면 가진 만큼만 판다.
 * 가방에서 먼저 빼고 골드를 주므로 같은 요청이 두 번 와도 두 번 지급되지 않는다.
 */
export function SellItems(save: SaveState, shop: ShopType, list: Record<string, number>, multiplier: number, now: number): SellResult {
  const out: SellResult = { shop, gold: 0, count: 0, event_bonus: 0, items: {}, rejected: 0 };
  for (const [item_id, want] of Object.entries(list)) {
    if (!IsShopItem(shop, item_id)) {
      out.rejected += Math.max(0, Math.floor(want));
      continue;
    }
    const price = GetSellPrice(save, item_id, multiplier);
    const base = GetBasePrice(save, item_id);
    const took = RemoveFromBag(save, item_id, want);
    if (took <= 0 || price <= 0) {
      continue;
    }
    const gold = price * took;
    const bonus = Math.max(0, (price - base) * took);
    RecordSale(save, shop, item_id, took, gold, bonus, now);
    out.gold += gold;
    out.count += took;
    out.event_bonus += bonus;
    out.items[item_id] = took;
  }
  return out;
}

/** 이 상점이 사들이는 품목 전부 판매 */
export function SellAllAtShop(save: SaveState, shop: ShopType, multiplier: number, now: number): SellResult {
  return SellItems(save, shop, GetShopItems(save, shop), multiplier, now);
}
