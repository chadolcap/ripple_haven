import type { SpotKind } from '../core/types';
import { SPOT_BALANCE, TAP_BALANCE } from './balance';

/**
 * 스팟 진행 설정 — 소요 시간·해금 비용 숫자는 config/balance.ts 의 SPOT_BALANCE
 * - spot_type     : 'fishing'(물가·부두) | 'gathering'(해변·숲·바위 등) | 'chopping'(벌목 — 나무 베기)
 * - base_duration : 1회 소요 시간(초). 업그레이드·데코·도감 보너스가 곱해진다
 * - loot_pool_id  : data/lootPools.ts 의 드롭 풀 id
 * - is_unlocked   : 처음부터 열려 있는지 (false 면 unlock_cost 골드로 해금)
 * 위치·이름·도우미 동물 같은 맵 배치 정보는 data/spots.ts 에 있다.
 */
export interface SpotConfig {
  spot_type: SpotKind;
  base_duration: number;
  loot_pool_id: string;
  is_unlocked: boolean;
  unlock_cost: number;
}

// 시작 낚시터 교환: 나무 부두(dock)가 처음 드롭 풀 pool_pond(부두 연안 물고기 — 2026-12-09 민물 어종을 바다 어종으로 교체)를, 해안 절벽(pond)이 pool_dock(바다 물고기)을 쓴다
export const SPOT_CONFIG: Record<string, SpotConfig> = {
  pond: { spot_type: 'fishing', base_duration: SPOT_BALANCE.pond.duration, loot_pool_id: 'pool_dock', is_unlocked: SPOT_BALANCE.pond.unlock_cost <= 0, unlock_cost: SPOT_BALANCE.pond.unlock_cost },
  dock: { spot_type: 'fishing', base_duration: SPOT_BALANCE.dock.duration, loot_pool_id: 'pool_pond', is_unlocked: SPOT_BALANCE.dock.unlock_cost <= 0, unlock_cost: SPOT_BALANCE.dock.unlock_cost },
  beach: { spot_type: 'fishing', base_duration: SPOT_BALANCE.beach.duration, loot_pool_id: 'pool_beach', is_unlocked: SPOT_BALANCE.beach.unlock_cost <= 0, unlock_cost: SPOT_BALANCE.beach.unlock_cost },
  flower_bush: { spot_type: 'gathering', base_duration: SPOT_BALANCE.flower_bush.duration, loot_pool_id: 'pool_flower', is_unlocked: SPOT_BALANCE.flower_bush.unlock_cost <= 0, unlock_cost: SPOT_BALANCE.flower_bush.unlock_cost },
  rocky_shore: { spot_type: 'gathering', base_duration: SPOT_BALANCE.rocky_shore.duration, loot_pool_id: 'pool_rocky', is_unlocked: SPOT_BALANCE.rocky_shore.unlock_cost <= 0, unlock_cost: SPOT_BALANCE.rocky_shore.unlock_cost },
  lumber: { spot_type: 'chopping', base_duration: SPOT_BALANCE.lumber.duration, loot_pool_id: 'pool_lumber', is_unlocked: SPOT_BALANCE.lumber.unlock_cost <= 0, unlock_cost: SPOT_BALANCE.lumber.unlock_cost },
  pine_forest: { spot_type: 'gathering', base_duration: SPOT_BALANCE.pine_forest.duration, loot_pool_id: 'pool_forest', is_unlocked: SPOT_BALANCE.pine_forest.unlock_cost <= 0, unlock_cost: SPOT_BALANCE.pine_forest.unlock_cost },
};

/** 스팟 진행 / 수동 조작 관련 공통 설정 */
export const SPOT_RULES = {
  max_step_sec: 1, // 한 프레임에 누적할 최대 dt (프레임 끊김·탭 복귀 시 튐 방지)
  catchup_step_sec: 0.5, // 짧은 자리 비움(오프라인 정산 기준 미만) 보충 시 시뮬레이션 간격
  tap_cooldown_ms: 120, // 같은 스팟 연타 무시 간격 (중복 입력·중복 지급 방지)
  instant_finish_ratio: TAP_BALANCE.instant_finish_ratio, // 남은 시간이 전체의 이 비율 이하일 때 탭하면 즉시 완료
};
