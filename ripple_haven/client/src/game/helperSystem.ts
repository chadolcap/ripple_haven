import { HELPER_ENERGY_BALANCE } from '../config/balance';
import type { HelperSpecies, HelperState, Rarity, SaveState } from '../core/types';
import { FEED_DEFS, FEED_MAP, IsEdibleItem } from '../data/feeds';
import { ITEM_DEFS, ITEM_MAP } from '../data/items';
import { SPOT_DEFS, SPOT_MAP } from '../data/spots';
import { AddToBag, GetBagFree, RemoveFromBag } from './inventorySystem';

/**
 * 동물 도우미 일하는 시간 · 먹이 (2026-12-04)
 * - 일하는 시간은 스팟이 아니라 동물(save.helpers)에 붙는다. 자동이 켜진 스팟에 배정되어 일하는 동안만 줄어든다
 * - 다 쓰면 잠든다(work_left_sec = 0). 잠든 동물에게만 먹이 1개를 주어 깨운다 (겹쳐 쌓지 않음)
 * - 스팟 → 동물 배정은 save.spot_helpers. 지금은 스팟마다 기본 동물이지만, 나중에 골라 배치할 수 있게 분리해 둔다
 * - 먹이 보관함(save.feed_storage): 가방에서 먹이로 쓸 아이템을 미리 옮겨 두거나(용량 제한), 보부상 사료를 담는다
 */

/** 화면에 보여 줄 동물 순서 (스팟이 열리는 순서) */
export const HELPER_ORDER: HelperSpecies[] = ['rabbit', 'squirrel', 'hippo', 'penguin', 'bear', 'dog', 'fox'];

export function IsHelperSpecies(v: unknown): v is HelperSpecies {
  return typeof v === 'string' && (HELPER_ORDER as string[]).includes(v);
}

export function CreateHelperState(): HelperState {
  return { work_left_sec: 0, started: false, fed_count: 0 };
}

export function CreateHelpers(): Record<HelperSpecies, HelperState> {
  const out = {} as Record<HelperSpecies, HelperState>;
  for (const h of HELPER_ORDER) {
    out[h] = CreateHelperState();
  }
  return out;
}

/** 기본 배정표: 스팟마다 정해진 동물 (data/spots.ts 의 helper) */
export function CreateDefaultSpotHelpers(): Record<string, HelperSpecies> {
  const out: Record<string, HelperSpecies> = {};
  for (const def of SPOT_DEFS) {
    out[def.id] = def.helper;
  }
  return out;
}

// ── 배정 ──

/** 그 스팟에서 일하는 동물 */
export function GetSpotHelper(save: SaveState, spot_id: string): HelperSpecies {
  return save.spot_helpers?.[spot_id] ?? SPOT_MAP[spot_id]?.helper ?? 'rabbit';
}

/** 그 동물이 배정된 스팟 (없으면 null) */
export function GetHelperSpot(save: SaveState, helper: HelperSpecies): string | null {
  for (const def of SPOT_DEFS) {
    if (GetSpotHelper(save, def.id) === helper) {
      return def.id;
    }
  }
  return null;
}

/** 나중에 쓸 것: 그 동물을 이 스팟에 배치할 수 있는지 (한 동물은 한 스팟에만) */
export function CanAssignHelper(save: SaveState, spot_id: string, helper: HelperSpecies): boolean {
  if (!SPOT_MAP[spot_id] || !IsHelperSpecies(helper)) {
    return false;
  }
  const at = GetHelperSpot(save, helper);
  return at === null || at === spot_id;
}

// ── 일하는 시간 ──

export function GetHelperState(save: SaveState, helper: HelperSpecies): HelperState {
  if (!save.helpers[helper]) {
    save.helpers[helper] = CreateHelperState();
  }
  return save.helpers[helper];
}

/** 잠들었는지 (일을 시작한 적이 있고 남은 시간이 없음) */
export function IsHelperAsleep(save: SaveState, helper: HelperSpecies): boolean {
  const h = GetHelperState(save, helper);
  return h.started && h.work_left_sec <= 0;
}

/** 그 스팟의 동물이 깨어 있어 자동으로 일할 수 있는지 */
export function IsSpotHelperAwake(save: SaveState, spot_id: string): boolean {
  return !IsHelperAsleep(save, GetSpotHelper(save, spot_id));
}

/** 처음 일을 시작할 때 기본 일하는 시간을 한 번만 준다 */
export function StartHelperWork(save: SaveState, helper: HelperSpecies): void {
  const h = GetHelperState(save, helper);
  if (!h.started) {
    h.started = true;
    h.work_left_sec = HELPER_ENERGY_BALANCE.start_sec;
  }
}

/**
 * 일한 시간만큼 줄인다
 * @returns 이번에 막 잠들었는지
 */
export function ConsumeWork(save: SaveState, helper: HelperSpecies, sec: number): boolean {
  const h = GetHelperState(save, helper);
  if (!h.started || h.work_left_sec <= 0 || sec <= 0) {
    return false;
  }
  h.work_left_sec = Math.max(0, h.work_left_sec - sec);
  return h.work_left_sec <= 0;
}

/** 잠든 동물 수 (하단 「도우미」 배지) */
export function CountSleepingHelpers(save: SaveState): number {
  return HELPER_ORDER.filter((h) => IsHelperAsleep(save, h)).length;
}

// ── 먹이 ──

/** 아이템 먹이 1개의 일하는 시간 (먹을 수 없으면 0) */
export function GetItemFeedSec(item_id: string): number {
  if (!IsEdibleItem(item_id)) {
    return 0;
  }
  return HELPER_ENERGY_BALANCE.feed_sec[ITEM_MAP[item_id].rarity as Rarity] ?? 0;
}

/** 먹이(아이템 또는 보부상 사료) 1개의 일하는 시간 */
export function GetFeedSec(id: string): number {
  return FEED_MAP[id]?.work_sec ?? GetItemFeedSec(id);
}

export type FeedFrom = 'storage' | 'bag';
export type FeedFail = 'awake' | 'not_edible' | 'none';

export interface FeedResult {
  ok: boolean;
  reason: FeedFail | null;
  work_sec: number; // 받은 일하는 시간
}

/** 잠든 동물에게 먹이 1개 — from 의 곳(보관함 / 가방)에서 1개를 쓰고 일하는 시간을 채운다 */
export function FeedHelper(save: SaveState, helper: HelperSpecies, from: FeedFrom, id: string): FeedResult {
  if (!IsHelperAsleep(save, helper)) {
    return { ok: false, reason: 'awake', work_sec: 0 };
  }
  const sec = GetFeedSec(id);
  if (sec <= 0 || (from === 'bag' && FEED_MAP[id])) {
    return { ok: false, reason: 'not_edible', work_sec: 0 };
  }
  if (from === 'bag') {
    if (RemoveFromBag(save, id, 1) <= 0) {
      return { ok: false, reason: 'none', work_sec: 0 };
    }
  } else if (RemoveFromStorage(save, id, 1) <= 0) {
    return { ok: false, reason: 'none', work_sec: 0 };
  }
  const h = GetHelperState(save, helper);
  h.work_left_sec = sec;
  h.fed_count += 1;
  return { ok: true, reason: null, work_sec: sec };
}

// ── 먹이 보관함 ──

/** 보관함의 아이템 먹이 수 (보부상 사료는 용량에 넣지 않는다) */
export function GetFeedStorageItemCount(save: SaveState): number {
  let n = 0;
  for (const [id, count] of Object.entries(save.feed_storage)) {
    if (!FEED_MAP[id]) {
      n += count;
    }
  }
  return n;
}

export function GetFeedStorageFree(save: SaveState): number {
  return Math.max(0, HELPER_ENERGY_BALANCE.storage_capacity - GetFeedStorageItemCount(save));
}

function RemoveFromStorage(save: SaveState, id: string, count: number): number {
  const have = save.feed_storage[id] ?? 0;
  const take = Math.max(0, Math.min(have, Math.floor(count)));
  if (take <= 0) {
    return 0;
  }
  if (have - take <= 0) {
    delete save.feed_storage[id];
  } else {
    save.feed_storage[id] = have - take;
  }
  return take;
}

/** 보부상 사료를 보관함에 넣는다 (구매) */
export function AddFeedToStorage(save: SaveState, feed_id: string, count: number): void {
  if (FEED_MAP[feed_id] && count > 0) {
    save.feed_storage[feed_id] = (save.feed_storage[feed_id] ?? 0) + Math.floor(count);
  }
}

/**
 * 가방 → 먹이 보관함. 먹을 수 있는 아이템만, 보관함 빈칸만큼
 * @returns 실제로 옮긴 수
 */
export function MoveToFeedStorage(save: SaveState, item_id: string, count: number): number {
  if (!IsEdibleItem(item_id)) {
    return 0;
  }
  const n = Math.min(Math.floor(count), save.inventory[item_id] ?? 0, GetFeedStorageFree(save));
  if (n <= 0) {
    return 0;
  }
  const taken = RemoveFromBag(save, item_id, n);
  save.feed_storage[item_id] = (save.feed_storage[item_id] ?? 0) + taken;
  return taken;
}

/**
 * 먹이 보관함 → 가방. 가방 빈칸만큼 (넘쳐 팔리지 않게). 보부상 사료는 가방으로 보낼 수 없다
 * @returns 실제로 옮긴 수
 */
export function MoveToBag(save: SaveState, item_id: string, count: number, now: number): number {
  if (FEED_MAP[item_id] || !ITEM_MAP[item_id]) {
    return 0;
  }
  const n = Math.min(Math.floor(count), save.feed_storage[item_id] ?? 0, GetBagFree(save));
  if (n <= 0) {
    return 0;
  }
  const taken = RemoveFromStorage(save, item_id, n);
  AddToBag(save, item_id, taken, now);
  return taken;
}

/** 먹이 주기 창에 보여 줄 선택지 — 보관함 먼저, 그다음 가방. 각각 일하는 시간 순서 */
export interface FeedOption {
  from: FeedFrom;
  id: string;
  name: string;
  rarity: Rarity | null; // 보부상 사료는 null
  count: number;
  work_sec: number;
}

export function GetFeedOptions(save: SaveState): FeedOption[] {
  const out: FeedOption[] = [];
  const by_time = (a: FeedOption, b: FeedOption) => a.work_sec - b.work_sec || a.name.localeCompare(b.name);
  const storage: FeedOption[] = [];
  for (const item of ITEM_DEFS) {
    const n = save.feed_storage[item.id] ?? 0;
    if (n > 0 && IsEdibleItem(item.id)) {
      storage.push({ from: 'storage', id: item.id, name: item.name, rarity: item.rarity, count: n, work_sec: GetItemFeedSec(item.id) });
    }
  }
  for (const feed of FEED_DEFS) {
    const n = save.feed_storage[feed.id] ?? 0;
    if (n > 0) {
      storage.push({ from: 'storage', id: feed.id, name: feed.name, rarity: null, count: n, work_sec: feed.work_sec });
    }
  }
  const bag: FeedOption[] = [];
  for (const item of ITEM_DEFS) {
    const n = save.inventory[item.id] ?? 0;
    if (n > 0 && IsEdibleItem(item.id)) {
      bag.push({ from: 'bag', id: item.id, name: item.name, rarity: item.rarity, count: n, work_sec: GetItemFeedSec(item.id) });
    }
  }
  out.push(...storage.sort(by_time), ...bag.sort(by_time));
  return out;
}

/** 가방 속 먹을 수 있는 아이템 수 (도우미 패널 안내) */
export function CountEdibleInBag(save: SaveState): number {
  let n = 0;
  for (const [id, count] of Object.entries(save.inventory)) {
    if (IsEdibleItem(id)) {
      n += count;
    }
  }
  return n;
}
