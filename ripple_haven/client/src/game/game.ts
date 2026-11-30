import { GAME_CONFIG } from '../config/gameConfig';
import type { SaveState, SpotDef, SpotState, UpgradeId } from '../core/types';
import { DECOR_MAP, DECOR_SELL_REFUND } from '../data/decor';
import { SPOT_DEFS, SPOT_MAP } from '../data/spots';
import { GetAlmanacProgress } from './almanacSystem';
import { GetSpotLuck, GetSpotValueMul } from './bonusSystem';
import { CheckPlacement, CreateDecorUid, PLACE_FAIL_TEXT, type Rotation } from './decorSystem';
import { GrantItem, RollLoot } from './lootSystem';
import { CreateDefaultSave } from './save';
import { ApplyTapBoost, IsSpotFinished, StartSpot } from './spotSystem';
import { GetAutoDelaySec, GetAutoSlots, GetUpgradeCost, UPGRADE_MAP } from './upgradeSystem';

/** 게임 → 연출/UI 로 전달되는 이벤트 (매 프레임 DrainEvents 로 소비) */
export type GameEvent =
  | { type: 'start'; spot_id: string }
  | { type: 'boost'; spot_id: string; seconds: number }
  | { type: 'ready'; spot_id: string }
  | { type: 'loot'; spot_id: string; item_id: string; gold: number; auto: boolean; is_new: boolean }
  | { type: 'unlock'; spot_id: string }
  | { type: 'upgrade'; upgrade_id: UpgradeId; level: number }
  | { type: 'helper'; spot_id: string; on: boolean }
  | { type: 'milestone'; milestone_id: string }
  | { type: 'decor'; action: 'buy' | 'place' | 'move' | 'rotate' | 'retrieve' | 'sell'; decor_id: string; uid: string | null }
  | { type: 'toast'; text: string; tone: 'info' | 'warn' | 'good' };

/** 동물 도우미 이름. icon 은 PNG 생성용 원본 이모지 (화면은 icons/ui/helper_{동물}.png 사용) */
export const HELPER_NAME: Record<SpotDef['helper'], { name: string; icon: string }> = {
  bear: { name: '곰', icon: '🐻' },
  rabbit: { name: '토끼', icon: '🐰' },
  squirrel: { name: '다람쥐', icon: '🐿️' },
  fox: { name: '여우', icon: '🦊' },
  deer: { name: '사슴', icon: '🦌' },
};

export class Game {
  save: SaveState;
  private events: GameEvent[] = [];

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

  /** 스팟 탭: 상태에 따라 시작 / 단축 / 수령 */
  TapSpot(id: string, now: number): void {
    const def = SPOT_MAP[id];
    const st = this.save.spots[id];
    if (!def || !st || !st.unlocked) {
      return;
    }
    switch (st.phase) {
      case 'IDLE':
        StartSpot(st, def, this.save, now);
        this.Emit({ type: 'start', spot_id: id });
        break;
      case 'WORKING': {
        const ratio = GAME_CONFIG.spot.tap_boost_ratio;
        ApplyTapBoost(st, ratio);
        this.Emit({ type: 'boost', spot_id: id, seconds: st.duration * ratio });
        break;
      }
      case 'COLLECTED':
        this.Claim(def, st, now, false);
        if (st.auto) {
          StartSpot(st, def, this.save, now);
        }
        break;
    }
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
    if (st.phase === 'IDLE') {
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
    }
    return true;
  }

  // ── 꾸미기 ──

  /** 데코 구매 → 보관함 +1 */
  BuyDecor(decor_id: string): boolean {
    const def = DECOR_MAP[decor_id];
    if (!def) {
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

  Reset(now: number): void {
    this.save = CreateDefaultSave(now);
    this.events = [];
  }

  // ── 매 프레임 갱신 ──

  Update(now: number): void {
    const delay_ms = GetAutoDelaySec(this.save) * 1000;
    for (const def of SPOT_DEFS) {
      const st = this.save.spots[def.id];
      if (!st || !st.unlocked) {
        continue;
      }
      if (IsSpotFinished(st, now)) {
        st.phase = 'COLLECTED';
        st.ready_at = now;
        st.pending_item_id = RollLoot(def.loot_table, GetSpotLuck(this.save, def.kind));
        this.Emit({ type: 'ready', spot_id: def.id });
      }
      if (st.auto) {
        if (st.phase === 'COLLECTED' && now >= st.ready_at + delay_ms) {
          this.Claim(def, st, now, true);
          StartSpot(st, def, this.save, now);
        } else if (st.phase === 'IDLE') {
          StartSpot(st, def, this.save, now);
        }
      }
    }
  }

  // ── 내부 ──

  private Claim(def: SpotDef, st: SpotState, now: number, auto: boolean): void {
    const item_id = st.pending_item_id ?? RollLoot(def.loot_table, GetSpotLuck(this.save, def.kind));
    const result = GrantItem(this.save, item_id, 1, GetSpotValueMul(this.save, def.kind), now);
    st.phase = 'IDLE';
    st.pending_item_id = null;
    st.ready_at = 0;
    this.Emit({ type: 'loot', spot_id: def.id, item_id, gold: result.gold, auto, is_new: result.is_new });
    for (const m of result.new_milestones) {
      this.Emit({ type: 'milestone', milestone_id: m.id });
    }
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
        if (st.phase === 'IDLE') {
          StartSpot(st, def, this.save, now);
        }
        this.Emit({ type: 'helper', spot_id: def.id, on: true });
        free--;
      }
    }
  }
}
