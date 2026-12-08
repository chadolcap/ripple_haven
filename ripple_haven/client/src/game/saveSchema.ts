import { GAME_CONFIG } from '../config/gameConfig';
import { HELPER_ENERGY_BALANCE, REMOVED_DECOR_REFUND } from '../config/balance';
import type { AlmanacEntry, EventNoticeState, HelperSpecies, HelperState, OfflineReport, PlacedDecor, SaveState, ShopRecord, ShopType, SpotPhase, SpotState, UpgradeId } from '../core/types';
import { ALMANAC_MILESTONES } from '../data/almanac';
import { DECOR_MAP } from '../data/decor';
import { FEED_MAP, IsEdibleItem } from '../data/feeds';
import { ITEM_MAP } from '../data/items';
import { SHOP_TYPES, ShopForCategory } from '../data/stations';
import { SPOT_DEFS } from '../data/spots';
import { UPGRADE_DEFS } from '../data/upgrades';
import { ALMANAC_REWARD_MAP, IsRewardReached } from './almanacSystem';
import { BuildOccupancy, CheckPlacement } from './decorSystem';
import { CreateDefaultSpotHelpers, CreateHelpers, HELPER_ORDER, IsHelperSpecies } from './helperSystem';
import { CreateShopState, SyncBagCapacity } from './inventorySystem';
import { CalcBagCapacity } from './upgradeSystem';
import { CreateSpotState } from './spotSystem';

/**
 * 세이브 스키마 — 기본값 생성 + 버전 마이그레이션 + 값 검증 (LocalStorage 에 접근하지 않는 순수 로직)
 *
 * 버전 이력
 *   v1: items / discovered / decor
 *   v2: almanac(items+discovered 통합) / placed_decorations / decor_inventory, 스팟 elapsed·wait
 *   v3: pending_offline (받지 않은 오프라인 보상)
 *   v4: almanac 항목에 last_acquired_at(최근 획득), seen(NEW 배지 확인 여부)
 *   v5: claimed_rewards (도감 마일스톤·세트 보상 수령 기록 — 달성 후 「받기」 해야 적용)
 *   v6: inventory(가방) / bagCapacity / npcShopState(판매점) / sushiShopState(스시 식당)
 *   v7: 스시 식당 제거, 판매점을 생선가게·잡화점으로 → shopState{fish, general} / eventNotice(오늘의 이벤트 알림 확인)
 *       v6 의 판매 기록은 품목 분류에 따라 두 상점으로 나누고, 조리 중·완성된 스시 접시는 기본가로 골드 정산
 *       수령물은 골드 대신 가방으로. 기존 세이브는 빈 가방·식당 Lv.1 로 시작 (골드·도감·업그레이드는 유지)
 *   v8: helpers(동물별 일하는 시간) / spot_helpers(스팟 → 동물 배정표) / feed_storage(먹이 보관함)
 *       기존 세이브에서 자동이 켜져 있던 스팟의 동물은 기본 일하는 시간(3시간)을 받은 채로 시작 (바로 잠들지 않게)
 * 어떤 버전이 들어와도 MigrateSave 가 현재 버전 구조로 병합한다. 누락 필드는 기본값.
 */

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
    pending_offline: null,
    claimed_rewards: {},
    inventory: {},
    bagCapacity: CalcBagCapacity(0),
    shopState: CreateShopState(),
    eventNotice: { seen_date: '' },
    helpers: CreateHelpers(),
    spot_helpers: CreateDefaultSpotHelpers(),
    feed_storage: {},
    legend_pity: {},
    created_at: now,
    last_saved_at: now,
  };
}

// ── 값 검증 유틸 ──

/** 유한한 숫자만 통과, 아니면 fallback (NaN·Infinity·문자열 방어) */
export function SafeNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** 0 이상의 유한한 숫자 */
function SafeNonNegative(v: unknown, fallback: number = 0): number {
  return Math.max(0, SafeNumber(v, fallback));
}

function SafeCountMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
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

/**
 * 세이브로 볼 수 있는 객체인지 (백업 복원 시 엉뚱한 JSON 을 거르기 위한 최소 조건)
 * - 객체이고, gold 가 숫자이며, spots 또는 upgrades 객체가 있어야 한다
 */
export function IsSaveLike(raw: unknown): raw is RawSave {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return false;
  }
  const r = raw as Record<string, unknown>;
  const has_obj = (k: string) => !!r[k] && typeof r[k] === 'object';
  return typeof r.gold === 'number' && (has_obj('spots') || has_obj('upgrades'));
}

/** 도감: v2 almanac 을 검증하거나, 없으면 v1 의 items + discovered 로 만든다 */
function NormalizeAlmanac(raw: RawSave): Record<string, AlmanacEntry> {
  const out: Record<string, AlmanacEntry> = {};
  if (raw.almanac && typeof raw.almanac === 'object') {
    for (const [id, entry] of Object.entries(raw.almanac as Record<string, Partial<AlmanacEntry>>)) {
      if (!ITEM_MAP[id] || !entry || typeof entry !== 'object') {
        continue;
      }
      const count = Math.floor(SafeNonNegative(entry.count));
      const discovered = entry.discovered === true || count > 0;
      const first = discovered ? SafeNonNegative(entry.first_acquired_at) : 0;
      out[id] = {
        discovered,
        count,
        first_acquired_at: first,
        // v3 이하에는 없던 필드: 최근 획득은 최초 획득으로, 이미 발견한 항목은 확인한 것으로 간주
        last_acquired_at: discovered ? Math.max(first, SafeNonNegative(entry.last_acquired_at)) : 0,
        seen: discovered ? entry.seen !== false : true,
      };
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
    const count = Math.floor(Math.max(0, counts[id] ?? 0));
    const first = Math.max(0, firsts[id] ?? 0);
    if (count > 0 || first > 0) {
      out[id] = { discovered: true, count, first_acquired_at: first, last_acquired_at: first, seen: true };
    }
  }
  return out;
}

/**
 * 데코: 배치 목록과 보관함을 검증한다.
 * - 알 수 없는 데코 id 는 버림 (꾸미기 목록에서 빠진 데코는 REMOVED_DECOR_REFUND 만큼 골드로 환불)
 * - 맵 변경 등으로 더 이상 놓을 수 없는(겹침·물 위) 데코는 보관함으로 돌려보냄
 */
function NormalizeDecor(raw: RawSave, out: SaveState): void {
  const inventory: Record<string, number> = {};
  let refund = 0; // 목록에서 빠진 데코(REMOVED_DECOR_REFUND) 환불액 — 세이브에서 사라지므로 한 번만 돌려준다
  for (const [id, count] of Object.entries(SafeCountMap(raw.decor_inventory))) {
    if (DECOR_MAP[id] && count > 0) {
      inventory[id] = Math.floor(count);
    } else if (REMOVED_DECOR_REFUND[id] && count > 0) {
      refund += REMOVED_DECOR_REFUND[id] * Math.floor(count);
    }
  }
  out.decor_inventory = inventory;

  const list = Array.isArray(raw.placed_decorations) ? raw.placed_decorations : Array.isArray(raw.decor) ? raw.decor : [];
  const used_uids = new Set<string>();
  for (const item of list as Partial<PlacedDecor>[]) {
    if (!item || typeof item !== 'object' || typeof item.decor_id !== 'string' || !DECOR_MAP[item.decor_id]) {
      if (item && typeof item === 'object' && typeof item.decor_id === 'string' && REMOVED_DECOR_REFUND[item.decor_id]) {
        refund += REMOVED_DECOR_REFUND[item.decor_id];
      }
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
  out.gold += refund;
}

/**
 * 도감 보상 수령 기록 (v5)
 * - 정의에 없는 id, 숫자가 아니거나 0 이하인 값은 버린다
 * - v4 이하 세이브는 「달성 = 자동 적용」 이었으므로, 이미 달성한 마일스톤은 수령한 것으로 옮겨
 *   업데이트 후 보너스가 사라지지 않게 한다 (테마 세트는 v5 에서 새로 생겨 「수령 가능」으로 시작)
 */
function NormalizeClaimedRewards(raw: RawSave, out: SaveState, now: number): Record<string, number> {
  const claimed: Record<string, number> = {};
  for (const [id, at] of Object.entries(SafeCountMap(raw.claimed_rewards))) {
    if (ALMANAC_REWARD_MAP[id] && at > 0) {
      claimed[id] = at;
    }
  }
  if (SafeNumber(raw.version, 1) < 5) {
    // out.almanac 은 이미 검증·이관이 끝난 상태
    for (const m of ALMANAC_MILESTONES) {
      if (!claimed[m.id] && IsRewardReached(out, m.id)) {
        claimed[m.id] = now;
      }
    }
  }
  return claimed;
}

/** 가방 재고 (v6): 알 수 없는 아이템·0 이하 수량은 버리고 정수로 */
function NormalizeInventory(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, count] of Object.entries(SafeCountMap(v))) {
    if (ITEM_MAP[id] && count >= 1) {
      out[id] = Math.floor(count);
    }
  }
  return out;
}

function NormalizeShopRecord(v: unknown): ShopRecord {
  const r = (v && typeof v === 'object' ? v : {}) as Partial<ShopRecord>;
  const sold: Record<string, number> = {};
  for (const [id, n] of Object.entries(SafeCountMap(r.sold_by_item))) {
    if (ITEM_MAP[id] && n > 0) {
      sold[id] = Math.floor(n);
    }
  }
  return {
    total_sales: Math.floor(SafeNonNegative(r.total_sales)),
    items_sold: Math.floor(SafeNonNegative(r.items_sold)),
    sold_by_item: sold,
    last_sold_at: SafeNonNegative(r.last_sold_at),
    event_sales: Math.floor(SafeNonNegative(r.event_sales)),
  };
}

/**
 * 상점 판매 기록 (v7). v6 의 npcShopState(판매점 하나)는 품목 분류로 생선가게·잡화점에 나눈다.
 * 골드 합계는 품목별 기본값 비율로 나눈다 (v6 에는 품목별 골드 기록이 없어서)
 */
function NormalizeShopState(raw: RawSave): Record<ShopType, ShopRecord> {
  const out = CreateShopState();
  const cur = (raw as { shopState?: unknown }).shopState;
  if (cur && typeof cur === 'object') {
    for (const shop of SHOP_TYPES) {
      out[shop] = NormalizeShopRecord((cur as Record<string, unknown>)[shop]);
    }
    return out;
  }
  const legacy = NormalizeShopRecord((raw as { npcShopState?: unknown }).npcShopState);
  if (legacy.items_sold <= 0 && legacy.total_sales <= 0) {
    return out;
  }
  const weight: Record<ShopType, number> = { fish: 0, general: 0 };
  for (const [id, n] of Object.entries(legacy.sold_by_item)) {
    const shop = ShopForCategory(ITEM_MAP[id].category);
    out[shop].sold_by_item[id] = n;
    out[shop].items_sold += n;
    weight[shop] += n * ITEM_MAP[id].base_value;
  }
  const total_w = weight.fish + weight.general;
  for (const shop of SHOP_TYPES) {
    out[shop].total_sales = total_w > 0 ? Math.round((legacy.total_sales * weight[shop]) / total_w) : shop === 'fish' ? legacy.total_sales : 0;
    out[shop].last_sold_at = out[shop].items_sold > 0 ? legacy.last_sold_at : 0;
  }
  return out;
}

function NormalizeEventNotice(v: unknown): EventNoticeState {
  const r = (v && typeof v === 'object' ? v : {}) as Partial<EventNoticeState>;
  return { seen_date: typeof r.seen_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.seen_date) ? r.seen_date : '' };
}

/** v6 스시 식당 메뉴 기본가 — 제거하면서 조리 중·완성 접시를 골드로 정산할 때만 쓴다 */
const LEGACY_SUSHI_PRICE: Record<string, number> = {
  basic_nigiri: 18,
  flower_inari: 11,
  ebi_gunkan: 28,
  saba_bou: 26,
  salmon_nigiri: 60,
  forest_maki: 26,
  omakase: 160,
};

/** v6 → v7: 재료를 이미 꺼낸(조리 중·완성) 스시 접시를 기본가로 돌려준다 */
function LegacySushiRefund(raw: RawSave): number {
  const st = (raw as { sushiShopState?: unknown }).sushiShopState as
    | { counter?: { menu_id?: unknown; phase?: unknown }; auto_slots?: { cook?: { menu_id?: unknown; phase?: unknown } }[] }
    | undefined;
  if (!st || typeof st !== 'object') {
    return 0;
  }
  const cooks = [st.counter, ...(Array.isArray(st.auto_slots) ? st.auto_slots.map((sl) => sl?.cook) : [])];
  let gold = 0;
  for (const c of cooks) {
    if (c && (c.phase === 'cooking' || c.phase === 'ready') && typeof c.menu_id === 'string') {
      gold += LEGACY_SUSHI_PRICE[c.menu_id] ?? 0;
    }
  }
  return gold;
}

/**
 * 받지 않은 오프라인 보상 검증 (v3). 형식이 이상하면 버린다
 * - v6: 아이템은 받기 때 가방으로, gold 는 스시 식당 수익 (v7 부터 새 보상의 gold 는 0, v6 에서 받지 않은 식당 수익은 그대로 지급)
 * - v5 이하에서 넘어온 보상(legacy)은 gold 가 아이템 판매가 합이었으므로, 이중 지급되지 않게 gold 를 0 으로 두고
 *   아이템만 가방으로 받는다 (생선가게·잡화점에서 같은 값에 팔 수 있다)
 */
export function NormalizeOfflineReport(v: unknown, legacy: boolean = false): OfflineReport | null {
  if (!v || typeof v !== 'object') {
    return null;
  }
  const r = v as Partial<OfflineReport>;
  const items: Record<string, number> = {};
  const item_gold: Record<string, number> = {};
  for (const [id, count] of Object.entries(SafeCountMap(r.items))) {
    if (ITEM_MAP[id] && count > 0) {
      items[id] = Math.floor(count);
      item_gold[id] = Math.floor(SafeNonNegative((r.item_gold ?? {})[id]));
    }
  }
  const gold = legacy ? 0 : Math.floor(SafeNonNegative(r.gold));
  if (Object.keys(items).length === 0 && gold <= 0) {
    return null;
  }
  return {
    elapsed_sec: SafeNonNegative(r.elapsed_sec),
    capped_sec: SafeNonNegative(r.capped_sec),
    effective_sec: SafeNonNegative(r.effective_sec),
    cap_hours: SafeNonNegative(r.cap_hours, GAME_CONFIG.offline.max_hours),
    gold,
    items,
    item_gold,
    cycles: Math.floor(SafeNonNegative(r.cycles)),
    spot_count: Math.floor(SafeNonNegative(r.spot_count)),
    computed_at: SafeNonNegative(r.computed_at),
  };
}

/**
 * 동물 도우미 (v8): 일하는 시간 · 배정표 · 먹이 보관함
 * - helpers 가 없던 세이브(v7 이하)는 자동이 켜져 있던 스팟의 동물에게 기본 일하는 시간을 준다
 * - 배정표는 올바른 동물이고 한 동물이 한 스팟에만 있을 때만 쓰고, 아니면 기본값
 * - 먹이 보관함은 먹을 수 있는 아이템·보부상 사료만, 아이템 먹이는 용량까지만 남긴다
 */
function NormalizeHelpers(raw: RawSave, out: SaveState): void {
  const raw_helpers = (raw as { helpers?: unknown }).helpers;
  if (raw_helpers && typeof raw_helpers === 'object' && !Array.isArray(raw_helpers)) {
    for (const h of HELPER_ORDER) {
      const saved = (raw_helpers as Record<string, Partial<HelperState> | undefined>)[h];
      if (!saved || typeof saved !== 'object') {
        continue;
      }
      out.helpers[h] = {
        work_left_sec: SafeNonNegative(saved.work_left_sec),
        started: saved.started === true,
        fed_count: Math.floor(SafeNonNegative(saved.fed_count)),
      };
    }
  }

  const raw_assign = (raw as { spot_helpers?: unknown }).spot_helpers;
  if (raw_assign && typeof raw_assign === 'object' && !Array.isArray(raw_assign)) {
    const used = new Set<HelperSpecies>();
    const next: Record<string, HelperSpecies> = {};
    let ok = true;
    for (const def of SPOT_DEFS) {
      const v = (raw_assign as Record<string, unknown>)[def.id];
      const helper = IsHelperSpecies(v) ? v : def.helper;
      if (used.has(helper)) {
        ok = false;
        break;
      }
      used.add(helper);
      next[def.id] = helper;
    }
    if (ok) {
      out.spot_helpers = next;
    }
  }

  // v7 이하: 일하고 있던 동물은 기본 일하는 시간을 받은 상태로
  if (!raw_helpers || typeof raw_helpers !== 'object') {
    for (const def of SPOT_DEFS) {
      if (out.spots[def.id]?.auto) {
        const h = out.helpers[out.spot_helpers[def.id] ?? def.helper];
        h.started = true;
        h.work_left_sec = HELPER_ENERGY_BALANCE.start_sec;
      }
    }
  }

  let item_room = HELPER_ENERGY_BALANCE.storage_capacity;
  for (const [id, count] of Object.entries(SafeCountMap((raw as { feed_storage?: unknown }).feed_storage))) {
    let n = Math.floor(count);
    if (n <= 0) {
      continue;
    }
    if (FEED_MAP[id]) {
      out.feed_storage[id] = n;
    } else if (IsEdibleItem(id) && item_room > 0) {
      n = Math.min(n, item_room);
      item_room -= n;
      out.feed_storage[id] = n;
    }
  }
}

/**
 * 임의의 원본(JSON.parse 결과)을 현재 버전 세이브로 변환한다.
 * - 새로 추가된 스팟/업그레이드/필드는 기본값으로 채움
 * - 삭제된 스팟·아이템·데코는 무시, 잘못된 값(NaN·음수·문자열)은 기본값으로 대체
 * @returns 세이브로 볼 수 없는 데이터면 null
 */
export function MigrateSave(input: unknown, now: number): SaveState | null {
  if (!IsSaveLike(input)) {
    return null;
  }
  const raw = input;
  const base = CreateDefaultSave(now);
  const created_at = SafeNonNegative(raw.created_at, now);
  const out: SaveState = {
    ...base,
    gold: Math.floor(SafeNonNegative(raw.gold, base.gold)),
    total_earned: Math.floor(SafeNonNegative(raw.total_earned)),
    almanac: NormalizeAlmanac(raw),
    pending_offline: NormalizeOfflineReport(raw.pending_offline, SafeNumber(raw.version, 1) < 6),
    inventory: NormalizeInventory(raw.inventory),
    shopState: NormalizeShopState(raw),
    eventNotice: NormalizeEventNotice((raw as { eventNotice?: unknown }).eventNotice),
    created_at: created_at > 0 ? created_at : now,
    // 0·음수·비정상 값이면 지금으로 (오프라인 보상이 터무니없이 계산되지 않도록)
    last_saved_at: SafeNumber(raw.last_saved_at, 0) > 0 ? SafeNumber(raw.last_saved_at, now) : now,
  };

  const raw_upgrades = { ...((raw.upgrades ?? {}) as Partial<Record<UpgradeId | 'tool' | 'value', number>>) };
  // v9 (2026-12-08): 도구 손질(tool) → 낚싯대·채집망·도끼, 흥정 솜씨(value) → 생선가게·잡화점 흥정으로 분리.
  //   예전 레벨을 나뉜 업그레이드 모두에 그대로 이어 준다 (이미 모든 스팟·상점에 듣던 효과를 잃지 않도록)
  for (const [old_id, new_ids] of [['tool', ['rod', 'net', 'axe']], ['value', ['haggle_fish', 'haggle_general']]] as const) {
    const old_lv = raw_upgrades[old_id];
    if (old_lv !== undefined) {
      for (const id of new_ids) {
        raw_upgrades[id] ??= old_lv;
      }
    }
  }
  for (const def of UPGRADE_DEFS) {
    const lv = Math.floor(SafeNumber(raw_upgrades[def.id], 0));
    out.upgrades[def.id] = Math.max(0, Math.min(def.max_level, lv));
  }

  const raw_spots = (raw.spots ?? {}) as SaveState['spots'];
  for (const def of SPOT_DEFS) {
    const saved = raw_spots[def.id];
    if (!saved || typeof saved !== 'object') {
      continue;
    }
    const st = out.spots[def.id];
    st.unlocked = def.is_unlocked || saved.unlocked === true;
    st.phase = VALID_PHASES.includes(saved.phase) ? saved.phase : 'IDLE';
    st.started_at = SafeNumber(saved.started_at, 0);
    st.duration = SafeNonNegative(saved.duration);
    st.ready_at = SafeNumber(saved.ready_at, 0);
    // 진행도: elapsed / wait 가 없던 이전 세이브(타임스탬프 방식)는 저장 시점 기준으로 환산.
    // 저장 이후 흐른 시간은 오프라인 정산 / 짧은 보충(Catchup)이 채운다
    const saved_at = out.last_saved_at;
    const raw_elapsed = (saved as Partial<SpotState>).elapsed;
    const raw_wait = (saved as Partial<SpotState>).wait;
    st.elapsed = typeof raw_elapsed === 'number' && Number.isFinite(raw_elapsed)
      ? raw_elapsed
      : st.started_at > 0 ? (saved_at - st.started_at) / 1000 : 0;
    st.elapsed = Math.max(0, Math.min(st.elapsed, st.duration));
    st.wait = typeof raw_wait === 'number' && Number.isFinite(raw_wait)
      ? Math.max(0, raw_wait)
      : st.ready_at > 0 ? Math.max(0, (saved_at - st.ready_at) / 1000) : 0;
    st.pending_item_id = typeof saved.pending_item_id === 'string' ? saved.pending_item_id : null;
    st.auto = saved.auto === true && st.unlocked;
    if (st.phase === 'COLLECTED' && (!st.pending_item_id || !ITEM_MAP[st.pending_item_id])) {
      st.phase = 'IDLE';
      st.pending_item_id = null;
    }
    if (st.phase === 'WORKING' && st.duration <= 0) {
      st.phase = 'IDLE';
    }
    if (!st.unlocked) {
      st.phase = 'IDLE';
    }
  }
  // 벌목장 통합: 잠시 있던 「소나무 1~7」(lumber, lumber_2~7) 중 하나라도 열었다면 벌목장(lumber)을 연 상태로
  if (out.spots.lumber && !out.spots.lumber.unlocked && Object.entries(raw_spots).some(([id, s]) => /^lumber_\d+$/.test(id) && s?.unlocked === true)) {
    out.spots.lumber.unlocked = true;
  }
  NormalizeDecor(raw, out);
  NormalizeHelpers(raw, out);
  // 전설 천장 횟수 (v8 안에서 추가한 선택 항목 — 없던 세이브는 0 부터)
  for (const [id, n] of Object.entries(SafeCountMap((raw as { legend_pity?: unknown }).legend_pity))) {
    if (out.spots[id] && n > 0) {
      out.legend_pity[id] = Math.floor(n);
    }
  }
  out.claimed_rewards = NormalizeClaimedRewards(raw, out, now);
  SyncBagCapacity(out); // 용량은 저장값이 아니라 「큰 가방」 레벨로 다시 계산 (조작·이전 값 무시)
  if (SafeNumber(raw.version, 1) === 6) {
    const refund = LegacySushiRefund(raw);
    out.gold += refund;
    out.total_earned += refund;
  }
  return out;
}
