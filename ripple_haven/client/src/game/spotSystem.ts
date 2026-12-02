import { SPOT_RULES } from '../config/spotConfig';
import { Clamp } from '../core/iso';
import type { SaveState, SpotDef, SpotState } from '../core/types';
import { GetFinalStats } from './bonusSystem';

/**
 * 스팟 상태 머신 (deltaTime 누적 방식)
 *   IDLE ──탭/자동──▶ WORKING(elapsed += dt) ──elapsed ≥ duration──▶ COLLECTED(wait += dt)
 *        ◀──────── 탭 수령 / 자동 수령(wait ≥ 자동 수령 대기) ────────┘ (자동이면 즉시 다음 WORKING)
 * 스팟마다 숫자 두 개(elapsed, wait)만 누적하므로 타이머가 중복 생성될 수 없다.
 */

export function CreateSpotState(def: SpotDef): SpotState {
  return {
    id: def.id,
    unlocked: def.is_unlocked,
    phase: 'IDLE',
    started_at: 0,
    duration: 0,
    elapsed: 0,
    ready_at: 0,
    wait: 0,
    pending_item_id: null,
    auto: false,
  };
}

/** 업그레이드 + 데코·도감 속도 보너스가 반영된 1회 소요 시간(초) */
export function GetSpotDuration(def: SpotDef, save: SaveState): number {
  return Math.max(0.5, def.base_duration * GetFinalStats(save, def.kind).duration_mul);
}

/** 새 회차 시작. carry = 이전 단계에서 넘친 시간(초) — 자동 사이클이 끊김 없이 이어지도록 */
export function StartSpot(st: SpotState, def: SpotDef, save: SaveState, now: number, carry: number = 0): void {
  st.phase = 'WORKING';
  st.started_at = now;
  st.duration = GetSpotDuration(def, save);
  st.elapsed = Clamp(carry, 0, st.duration);
  st.ready_at = 0;
  st.wait = 0;
  st.pending_item_id = null;
}

export interface TapBoostResult {
  seconds: number; // 실제로 줄어든 시간
  instant: boolean; // 즉시 완료되었는지
}

/** 진행 중 탭: 전체 시간의 ratio 만큼 단축. 남은 시간이 짧으면 즉시 완료 */
export function ApplyTapBoost(st: SpotState, ratio: number): TapBoostResult {
  const remain = Math.max(0, st.duration - st.elapsed);
  const cut = st.duration * ratio;
  if (remain <= Math.max(cut, st.duration * SPOT_RULES.instant_finish_ratio)) {
    st.elapsed = st.duration;
    return { seconds: remain, instant: true };
  }
  st.elapsed += cut;
  return { seconds: cut, instant: false };
}

export function IsSpotFinished(st: SpotState): boolean {
  return st.phase === 'WORKING' && st.elapsed >= st.duration;
}

export function GetSpotProgress(st: SpotState): number {
  if (st.phase === 'COLLECTED') {
    return 1;
  }
  if (st.phase !== 'WORKING' || st.duration <= 0) {
    return 0;
  }
  return Clamp(st.elapsed / st.duration, 0, 1);
}

export function GetSpotRemainingSec(st: SpotState): number {
  if (st.phase !== 'WORKING') {
    return 0;
  }
  return Math.max(0, st.duration - st.elapsed);
}
