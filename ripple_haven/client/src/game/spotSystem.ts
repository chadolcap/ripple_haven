import { Clamp } from '../core/iso';
import type { SaveState, SpotDef, SpotState } from '../core/types';
import { GetBonusDurationMul } from './bonusSystem';
import { GetDurationMul } from './upgradeSystem';

/**
 * 스팟 상태 머신
 *   IDLE ──탭/자동──▶ WORKING ──시간 경과──▶ COLLECTED ──탭/자동 수령──▶ IDLE(자동이면 즉시 WORKING)
 */

export function CreateSpotState(def: SpotDef): SpotState {
  return {
    id: def.id,
    unlocked: def.unlock_cost <= 0,
    phase: 'IDLE',
    started_at: 0,
    duration: 0,
    ready_at: 0,
    pending_item_id: null,
    auto: false,
  };
}

/** 업그레이드 + 데코·도감 속도 보너스가 반영된 1회 소요 시간(초) */
export function GetSpotDuration(def: SpotDef, save: SaveState): number {
  return Math.max(0.5, def.base_duration * GetDurationMul(save) * GetBonusDurationMul(save, def.kind));
}

export function StartSpot(st: SpotState, def: SpotDef, save: SaveState, now: number): void {
  st.phase = 'WORKING';
  st.started_at = now;
  st.duration = GetSpotDuration(def, save);
  st.ready_at = 0;
  st.pending_item_id = null;
}

/** 진행 중 탭: 시작 시각을 앞당겨 남은 시간을 줄인다 */
export function ApplyTapBoost(st: SpotState, ratio: number): void {
  st.started_at -= st.duration * 1000 * ratio;
}

export function IsSpotFinished(st: SpotState, now: number): boolean {
  return st.phase === 'WORKING' && now >= st.started_at + st.duration * 1000;
}

export function GetSpotProgress(st: SpotState, now: number): number {
  if (st.phase === 'COLLECTED') {
    return 1;
  }
  if (st.phase !== 'WORKING' || st.duration <= 0) {
    return 0;
  }
  return Clamp((now - st.started_at) / (st.duration * 1000), 0, 1);
}

export function GetSpotRemainingSec(st: SpotState, now: number): number {
  if (st.phase !== 'WORKING') {
    return 0;
  }
  return Math.max(0, (st.started_at + st.duration * 1000 - now) / 1000);
}
