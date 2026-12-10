import { GAME_CONFIG } from '../config/gameConfig';
import { SPOT_RULES } from '../config/spotConfig';
import type { HelperSpecies, SaveState, ShopType, SpotDef, SpotState, UpgradeId } from '../core/types';
import { DECOR_MAP, DECOR_SELL_REFUND } from '../data/decor';
import { FEED_MAP } from '../data/feeds';
import { SPOT_DEFS, SPOT_MAP } from '../data/spots';
import { ClaimAllRewards, ClaimReward, GetAlmanacProgress, type AlmanacReward } from './almanacSystem';
import { GetSpotLuck } from './bonusSystem';
import { CheckPlacement, CreateDecorUid, GetDecorLockSpot, PLACE_FAIL_TEXT, type Rotation } from './decorSystem';
import { AddFeedToStorage, ConsumeWork, FeedHelper, GetSpotHelper, IsHelperAsleep, MoveToBag, MoveToFeedStorage, StartHelperWork, type FeedFrom, type FeedResult } from './helperSystem';
import { GetBagFree, SellAllAtShop, SellItems, SyncBagCapacity, type SellResult } from './inventorySystem';
import { GrantItem, RollSpotLoot } from './lootSystem';
import { CreateDefaultSave } from './save';
import { ApplyTapBoost, GetSpotDuration, IsSpotFinished, StartSpot } from './spotSystem';
import { GetAutoDelaySec, GetAutoSlots, GetUpgradeCost, GetUpgradeLockSpot, UPGRADE_MAP, UpgradeLockText } from './upgradeSystem';

/** 게임 → 연출/UI 로 전달되는 이벤트 (매 프레임 DrainEvents 로 소비) */
export type GameEvent =
  | { type: 'start'; spot_id: string; auto: boolean }
  | { type: 'boost'; spot_id: string; seconds: number; instant: boolean }
  | { type: 'ready'; spot_id: string }
  | { type: 'loot'; spot_id: string; item_id: string; gold: number; stored: number; auto: boolean; is_new: boolean } // gold = 가방이 가득 차 바로 판 골드
  | { type: 'unlock'; spot_id: string }
  | { type: 'upgrade'; upgrade_id: UpgradeId; level: number }
  | { type: 'helper'; spot_id: string; on: boolean }
  | { type: 'milestone'; milestone_id: string } // 도감 보상(마일스톤·세트)이 「수령 가능」이 됨
  | { type: 'reward_claim'; reward_ids: string[] } // 도감 보상 수령 → 보너스 적용
  | { type: 'decor'; action: 'buy' | 'place' | 'move' | 'rotate' | 'retrieve' | 'sell'; decor_id: string; uid: string | null }
  | { type: 'toast'; text: string; tone: 'info' | 'warn' | 'good' }
  // 12차: 가방 · 생선가게 · 잡화점
  | { type: 'bag_full'; gold: number } // 가방이 가득 차 넘친 아이템을 할인가로 판매 (자주 나지 않게 간격을 둔다)
  | { type: 'shop_sell'; shop: ShopType; gold: number; count: number; multiplier: number; event_bonus: number }
  // 동물 도우미 일하는 시간 · 먹이 (2026-12-04)
  | { type: 'helper_sleep'; helper: HelperSpecies; spot_id: string } // 일하는 시간을 다 써서 잠듦
  | { type: 'helper_feed'; helper: HelperSpecies; id: string; work_sec: number }; // 먹이를 먹고 깨어남

/** 동물 도우미 이름. icon 은 PNG 생성용 원본 이모지 (화면은 icons/ui/helper_{동물}.png 사용) */
export const HELPER_NAME: Record<SpotDef['helper'], { name: string; icon: string }> = {
  bear: { name: '곰', icon: '🐻' },
  rabbit: { name: '토끼', icon: '🐰' },
  squirrel: { name: '다람쥐', icon: '🐿️' },
  fox: { name: '여우', icon: '🦊' },
  dog: { name: '강아지', icon: '🐶' },
  penguin: { name: '펭귄', icon: '🐧' },
  hippo: { name: '하마', icon: '🦛' },
};

export class Game {
  save: SaveState;
  private events: GameEvent[] = [];
  private last_tap_at: Record<string, number> = {}; // 스팟별 마지막 탭 시각 (연타·중복 입력 무시)
  private last_bag_full_at = 0; // 「가방 가득」 알림 간격
  private bag_full_gold = 0; // 알림 사이에 넘쳐서 판 골드 합

  constructor(save: SaveState) {
    this.save = save;
  }

  // ── 조회 ──

  GetSpot(id: string): SpotState {
    return this.save.spots[id];
  }

  GetAutoUsage(): { used: number; total: number } {
    let used = 0;
    for (const def of SPOT_DEFS) {
      if (this.save.spots[def.id]?.auto) {
        used++;
      }
    }
    return { used, total: GetAutoSlots(this.save) };
  }

  GetCollection(): { found: number; total: number } {
    const progress = GetAlmanacProgress(this.save);
    return { found: progress.found, total: progress.total };
  }

  GetDecorCount(decor_id: string): { owned: number; placed: number } {
    const placed = this.save.placed_decorations.filter((p) => p.decor_id === decor_id).length;
    return { owned: this.save.decor_inventory[decor_id] ?? 0, placed };
  }

  DrainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private Emit(ev: GameEvent): void {
    this.events.push(ev);
  }

  // ── 플레이어 행동 ──

  /**
   * 스팟 탭: 상태에 따라 즉시 시작(캐스팅·채집) / 잔여 시간 단축(짧으면 즉시 완료) / 즉시 수령
   * - 같은 스팟을 tap_cooldown_ms 안에 다시 누르면 무시 (더블 입력·멀티 터치로 인한 중복 처리 방지)
   * - 자동 도우미가 일하는 스팟도 수동 조작 가능. 수령하면 자동 사이클이 바로 이어진다
   * @returns 실제로 처리했는지
   */
  TapSpot(id: string, now: number): boolean {
    const def = SPOT_MAP[id];
    const st = this.save.spots[id];
    if (!def || !st || !st.unlocked) {
      return false;
    }
    if (now - (this.last_tap_at[id] ?? 0) < SPOT_RULES.tap_cooldown_ms) {
      return false;
    }
    this.last_tap_at[id] = now;
    switch (st.phase) {
      case 'IDLE':
        StartSpot(st, def, this.save, now);
        this.Emit({ type: 'start', spot_id: id, auto: false });
        break;
      case 'WORKING': {
        const boost = ApplyTapBoost(st, GAME_CONFIG.spot.tap_boost_ratio);
        this.Emit({ type: 'boost', spot_id: id, seconds: boost.seconds, instant: boost.instant });
        if (IsSpotFinished(st)) {
          this.Finish(def, st, now, 0);
        }
        break;
      }
      case 'COLLECTED':
        if (this.Claim(def, st, now, false) && st.auto && !IsHelperAsleep(this.save, GetSpotHelper(this.save, id))) {
          StartSpot(st, def, this.save, now);
        }
        break;
    }
    return true;
  }

  UnlockSpot(id: string): boolean {
    const def = SPOT_MAP[id];
    const st = this.save.spots[id];
    if (!def || !st || st.unlocked) {
      return false;
    }
    if (this.save.gold < def.unlock_cost) {
      this.Emit({ type: 'toast', text: '골드가 부족해요', tone: 'warn' });
      return false;
    }
    this.save.gold -= def.unlock_cost;
    st.unlocked = true;
    this.Emit({ type: 'unlock', spot_id: id });
    this.AutoAssignSlots();
    return true;
  }

  ToggleAuto(id: string, now: number): void {
    const def = SPOT_MAP[id];
    const st = this.save.spots[id];
    if (!def || !st || !st.unlocked) {
      return;
    }
    if (st.auto) {
      st.auto = false;
      this.Emit({ type: 'helper', spot_id: id, on: false });
      return;
    }
    const usage = this.GetAutoUsage();
    if (usage.total <= 0) {
      this.Emit({ type: 'toast', text: '「동물 도우미」 업그레이드로 자동 슬롯을 열어주세요', tone: 'warn' });
      return;
    }
    if (usage.used >= usage.total) {
      this.Emit({ type: 'toast', text: `자동 슬롯이 가득 찼어요 (${usage.used}/${usage.total})`, tone: 'warn' });
      return;
    }
    st.auto = true;
    const helper = GetSpotHelper(this.save, id);
    StartHelperWork(this.save, helper); // 처음 일을 시작하는 동물은 기본 일하는 시간을 받는다
    if (st.phase === 'IDLE' && !IsHelperAsleep(this.save, helper)) {
      StartSpot(st, def, this.save, now);
    }
    this.Emit({ type: 'helper', spot_id: id, on: true });
  }

  BuyUpgrade(id: UpgradeId): boolean {
    const def = UPGRADE_MAP[id];
    const level = this.save.upgrades[id] ?? 0;
    if (!def || level >= def.max_level) {
      return false;
    }
    const lock_spot = GetUpgradeLockSpot(this.save, id);
    if (lock_spot) {
      this.Emit({ type: 'toast', text: UpgradeLockText(lock_spot), tone: 'warn' }); // 적용되는 스팟이 하나도 열리지 않음 (2026-12-08)
      return false;
    }
    const cost = GetUpgradeCost(def, level);
    if (this.save.gold < cost) {
      this.Emit({ type: 'toast', text: '골드가 부족해요', tone: 'warn' });
      return false;
    }
    this.save.gold -= cost;
    this.save.upgrades[id] = level + 1;
    this.Emit({ type: 'upgrade', upgrade_id: id, level: level + 1 });
    if (id === 'auto') {
      this.AutoAssignSlots();
    } else if (id === 'bag') {
      SyncBagCapacity(this.save);
    }
    return true;
  }

  // ── 상점 (12차) ──

  /**
   * 상점에 판다 — list 가 null 이면 그 상점이 사들이는 품목 전부.
   * multiplier: 지금 그 상점의 이벤트 배율 (시계·일정은 게임 밖 EventScheduleService 가 계산해 넘긴다)
   */
  SellToShop(shop: ShopType, list: Record<string, number> | null, multiplier: number, now: number): SellResult {
    const result = list ? SellItems(this.save, shop, list, multiplier, now) : SellAllAtShop(this.save, shop, multiplier, now);
    if (result.count > 0) {
      this.Emit({ type: 'shop_sell', shop, gold: result.gold, count: result.count, multiplier, event_bonus: result.event_bonus });
    } else if (result.rejected > 0) {
      this.Emit({ type: 'toast', text: shop === 'fish' ? '생선가게는 어종만 사요' : '잡화점은 채집물만 사요', tone: 'warn' });
    }
    return result;
  }

  // ── 도감 보상 ──

  /** 도감 보상 수령. reward_id 가 null 이면 수령 가능한 보상을 모두 받는다 */
  ClaimAlmanacReward(reward_id: string | null, now: number): AlmanacReward[] {
    let got: AlmanacReward[];
    if (reward_id) {
      const one = ClaimReward(this.save, reward_id, now);
      got = one ? [one] : [];
    } else {
      got = ClaimAllRewards(this.save, now);
    }
    if (got.length > 0) {
      this.RescaleWorkingSpots();
      this.Emit({ type: 'reward_claim', reward_ids: got.map((r) => r.id) });
    }
    return got;
  }

  /**
   * 속도 보너스가 바뀌면 진행 중인 회차에도 바로 반영한다.
   * 진행 비율은 유지하고 소요 시간만 새 값으로 바꾼다 (가치·희귀는 지급·굴림 시점에 계산되어 자동 반영)
   */
  private RescaleWorkingSpots(): void {
    for (const def of SPOT_DEFS) {
      const st = this.save.spots[def.id];
      if (!st || st.phase !== 'WORKING' || st.duration <= 0) {
        continue;
      }
      const next = GetSpotDuration(def, this.save);
      if (Math.abs(next - st.duration) < 1e-6) {
        continue;
      }
      const ratio = Math.min(1, st.elapsed / st.duration);
      st.duration = next;
      st.elapsed = ratio * next;
    }
  }

  // ── 꾸미기 ──

  /** 데코 구매 → 보관함 +1 */
  BuyDecor(decor_id: string): boolean {
    const def = DECOR_MAP[decor_id];
    if (!def) {
      return false;
    }
    const lock_spot = GetDecorLockSpot(this.save, def);
    if (lock_spot) {
      this.Emit({ type: 'toast', text: UpgradeLockText(lock_spot), tone: 'warn' }); // 보너스가 적용되는 스팟이 하나도 열리지 않음 (2026-12-09)
      return false;
    }
    if (this.save.gold < def.cost) {
      this.Emit({ type: 'toast', text: '골드가 부족해요', tone: 'warn' });
      return false;
    }
    this.save.gold -= def.cost;
    this.save.decor_inventory[decor_id] = (this.save.decor_inventory[decor_id] ?? 0) + 1;
    this.Emit({ type: 'decor', action: 'buy', decor_id, uid: null });
    return true;
  }

  /** 보관함의 데코를 맵에 배치 */
  PlaceDecor(decor_id: string, col: number, row: number, rotation: Rotation, now: number): string | null {
    if ((this.save.decor_inventory[decor_id] ?? 0) <= 0) {
      return null;
    }
    const check = CheckPlacement(this.save, decor_id, col, row, rotation);
    if (!check.ok) {
      this.Emit({ type: 'toast', text: PLACE_FAIL_TEXT[check.reason ?? 'blocked'], tone: 'warn' });
      return null;
    }
    this.save.decor_inventory[decor_id] -= 1;
    if (this.save.decor_inventory[decor_id] <= 0) {
      delete this.save.decor_inventory[decor_id];
    }
    const uid = CreateDecorUid(now);
    this.save.placed_decorations.push({ uid, decor_id, col, row, rotation });
    this.Emit({ type: 'decor', action: 'place', decor_id, uid });
    return uid;
  }

  /** 배치된 데코의 위치 / 방향 변경 (자기 자신은 점유 검사에서 제외) */
  MoveDecor(uid: string, col: number, row: number, rotation: Rotation): boolean {
    const placed = this.save.placed_decorations.find((p) => p.uid === uid);
    if (!placed) {
      return false;
    }
    const check = CheckPlacement(this.save, placed.decor_id, col, row, rotation, uid);
    if (!check.ok) {
      this.Emit({ type: 'toast', text: PLACE_FAIL_TEXT[check.reason ?? 'blocked'], tone: 'warn' });
      return false;
    }
    const rotated_only = placed.col === col && placed.row === row && placed.rotation !== rotation;
    placed.col = col;
    placed.row = row;
    placed.rotation = rotation;
    this.Emit({ type: 'decor', action: rotated_only ? 'rotate' : 'move', decor_id: placed.decor_id, uid });
    return true;
  }

  /** 배치된 데코를 보관함으로 회수 (무료) */
  RetrieveDecor(uid: string): boolean {
    const idx = this.save.placed_decorations.findIndex((p) => p.uid === uid);
    if (idx < 0) {
      return false;
    }
    const [placed] = this.save.placed_decorations.splice(idx, 1);
    this.save.decor_inventory[placed.decor_id] = (this.save.decor_inventory[placed.decor_id] ?? 0) + 1;
    this.Emit({ type: 'decor', action: 'retrieve', decor_id: placed.decor_id, uid });
    return true;
  }

  /** 보관함의 데코 1개 판매 (구매가 일부 환급) */
  SellDecor(decor_id: string): number {
    const def = DECOR_MAP[decor_id];
    if (!def || (this.save.decor_inventory[decor_id] ?? 0) <= 0) {
      return 0;
    }
    this.save.decor_inventory[decor_id] -= 1;
    if (this.save.decor_inventory[decor_id] <= 0) {
      delete this.save.decor_inventory[decor_id];
    }
    const refund = Math.floor(def.cost * DECOR_SELL_REFUND);
    this.save.gold += refund;
    this.Emit({ type: 'decor', action: 'sell', decor_id, uid: null });
    return refund;
  }

  // ── 동물 도우미 먹이 (2026-12-04) ──

  /** 잠든 동물에게 먹이 1개 (보관함 또는 가방에서) */
  FeedHelper(helper: HelperSpecies, from: FeedFrom, id: string): FeedResult {
    const result = FeedHelper(this.save, helper, from, id);
    if (result.ok) {
      this.Emit({ type: 'helper_feed', helper, id, work_sec: result.work_sec });
    } else if (result.reason === 'awake') {
      this.Emit({ type: 'toast', text: '아직 깨어 있어요. 잠들면 먹이를 줄 수 있어요', tone: 'info' });
    }
    return result;
  }

  /** 보부상 사료 구매 → 먹이 보관함 (보부상이 머무는지는 main 이 확인한다) */
  BuyFeed(feed_id: string): boolean {
    const def = FEED_MAP[feed_id];
    if (!def) {
      return false;
    }
    if (this.save.gold < def.cost) {
      this.Emit({ type: 'toast', text: '골드가 부족해요', tone: 'warn' });
      return false;
    }
    this.save.gold -= def.cost;
    AddFeedToStorage(this.save, feed_id, 1);
    return true;
  }

  /** 가방 ↔ 먹이 보관함 옮기기. 실제로 옮긴 수를 돌려준다 */
  MoveFeed(item_id: string, count: number, to: 'storage' | 'bag', now: number): number {
    return to === 'storage' ? MoveToFeedStorage(this.save, item_id, count) : MoveToBag(this.save, item_id, count, now);
  }

  Reset(now: number): void {
    this.ReplaceSave(CreateDefaultSave(now));
  }

  /** 세이브 통째로 교체 (초기화·백업 복원). 남아 있던 이벤트·입력 기록도 함께 비운다 */
  ReplaceSave(save: SaveState): void {
    this.save = save;
    this.events = [];
    this.last_tap_at = {};
    this.bag_full_gold = 0;
    this.last_bag_full_at = 0;
  }

  /** 가방 빈칸 (HUD·마커 표시용) */
  GetBagFree(): number {
    return GetBagFree(this.save);
  }

  // ── 매 프레임 갱신 ──

  /**
   * 스팟 진행 (deltaTime 누적)
   * @param dt 지난 프레임 이후 경과(초). SPOT_RULES.max_step_sec 로 잘라 프레임 튐을 막는다
   */
  Update(now: number, dt: number): void {
    const step = Math.max(0, Math.min(dt, SPOT_RULES.max_step_sec));
    const delay = GetAutoDelaySec(this.save);
    for (const def of SPOT_DEFS) {
      const st = this.save.spots[def.id];
      if (!st || !st.unlocked) {
        continue;
      }
      if (st.phase === 'WORKING') {
        st.elapsed += step;
        if (IsSpotFinished(st)) {
          this.Finish(def, st, now, st.elapsed - st.duration);
        }
      } else if (st.phase === 'COLLECTED') {
        st.wait += step;
      }
      if (st.auto) {
        // 동물이 일하는 동안만 일하는 시간이 줄고, 다 쓰면 잠들어 자동 수령·시작을 멈춘다 (진행 중인 회차는 그대로 끝난다)
        const helper = GetSpotHelper(this.save, def.id);
        StartHelperWork(this.save, helper);
        if (IsHelperAsleep(this.save, helper)) {
          continue;
        }
        if (ConsumeWork(this.save, helper, step)) {
          this.Emit({ type: 'helper_sleep', helper, spot_id: def.id });
          continue;
        }
        if (st.phase === 'COLLECTED' && st.wait >= delay) {
          // 자동 수령 후 넘친 시간을 다음 회차로 넘겨 사이클이 끊기지 않게 한다
          const carry = st.wait - delay;
          if (this.Claim(def, st, now, true)) {
            StartSpot(st, def, this.save, now, carry);
          }
        } else if (st.phase === 'IDLE') {
          StartSpot(st, def, this.save, now);
          this.Emit({ type: 'start', spot_id: def.id, auto: true });
        }
      }
    }
    this.FlushBagFull(now);
  }

  /** 가방이 가득 차 넘친 판매를 모아 일정 간격으로 한 번만 알린다 */
  private FlushBagFull(now: number): void {
    if (this.bag_full_gold > 0 && now - this.last_bag_full_at >= 15000) {
      this.Emit({ type: 'bag_full', gold: this.bag_full_gold });
      this.bag_full_gold = 0;
      this.last_bag_full_at = now;
    }
  }

  /**
   * 짧은 자리 비움(탭 전환·새로고침 등, 오프라인 정산 기준 미만)을 작은 간격으로 나눠 따라잡는다.
   * rAF 가 멈춘 동안 누락된 진행을 메우며, 한 번에 큰 dt 를 넣지 않아 자동 사이클이 정확히 이어진다.
   */
  Catchup(seconds: number, now: number): void {
    let left = Math.max(0, seconds);
    const step = SPOT_RULES.catchup_step_sec;
    let guard = 10000;
    while (left > 1e-6 && guard-- > 0) {
      const d = Math.min(step, left);
      this.Update(now, d);
      left -= d;
    }
  }

  // ── 내부 ──

  /** WORKING → COLLECTED. 획득물은 이때 확정 (overflow = 완료 후 넘친 시간) */
  private Finish(def: SpotDef, st: SpotState, now: number, overflow: number): void {
    if (st.phase !== 'WORKING') {
      return;
    }
    st.phase = 'COLLECTED';
    st.elapsed = st.duration;
    st.ready_at = now;
    st.wait = Math.max(0, overflow);
    st.pending_item_id = RollSpotLoot(this.save, def, GetSpotLuck(this.save, def.kind)); // 전설 천장 포함
    this.Emit({ type: 'ready', spot_id: def.id });
  }

  /** COLLECTED 일 때만 1회 지급하고 즉시 IDLE 로 바꾼다 (수동·자동이 겹쳐도 중복 지급 불가) */
  private Claim(def: SpotDef, st: SpotState, now: number, auto: boolean): boolean {
    if (st.phase !== 'COLLECTED') {
      return false;
    }
    const item_id = st.pending_item_id ?? RollSpotLoot(this.save, def, GetSpotLuck(this.save, def.kind));
    st.phase = 'IDLE';
    st.pending_item_id = null;
    st.ready_at = 0;
    st.wait = 0;
    st.elapsed = 0;
    const result = GrantItem(this.save, item_id, 1, now);
    this.Emit({ type: 'loot', spot_id: def.id, item_id, gold: result.gold, stored: result.stored, auto, is_new: result.is_new });
    if (result.overflow > 0) {
      this.bag_full_gold += result.gold;
    }
    for (const m of result.new_milestones) {
      this.Emit({ type: 'milestone', milestone_id: m.id });
    }
    return true;
  }

  /** 남는 자동 슬롯을 아직 도우미가 없는 열린 스팟에 순서대로 배정 */
  private AutoAssignSlots(): void {
    const usage = this.GetAutoUsage();
    let free = usage.total - usage.used;
    const now = Date.now();
    for (const def of SPOT_DEFS) {
      if (free <= 0) {
        break;
      }
      const st = this.save.spots[def.id];
      if (st.unlocked && !st.auto) {
        st.auto = true;
        const helper = GetSpotHelper(this.save, def.id);
        StartHelperWork(this.save, helper);
        if (st.phase === 'IDLE' && !IsHelperAsleep(this.save, helper)) {
          StartSpot(st, def, this.save, now);
        }
        this.Emit({ type: 'helper', spot_id: def.id, on: true });
        free--;
      }
    }
  }
}
