/**
 * 핵심 데이터 스키마
 * - *Def  : 정적 데이터(밸런스 파일에서 정의, 저장하지 않음)
 * - *State: 런타임/세이브 데이터
 */

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ItemCategory = 'fish' | 'gather';
export type SpotKind = 'fishing' | 'gathering';
export type HelperSpecies = 'bear' | 'rabbit' | 'squirrel' | 'fox' | 'deer';
export type UpgradeId = 'tool' | 'value' | 'auto';

/** 보너스 종류: speed = 소요 시간 감소, value = 판매 가치 증가, luck = 희귀 이상 등급 가중치 증가 */
export type BonusType = 'speed' | 'value' | 'luck';
/** 보너스 적용 대상 스팟 종류 */
export type BonusTarget = 'all' | SpotKind;

export interface TilePos {
  col: number;
  row: number;
}

/** 도감 아이템 (어종 / 채집물) */
export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  base_value: number; // 기본 판매 가치(골드)
  unlock_weight: number; // 기본 출현 가중치 (드롭 테이블에서 weight 를 생략하면 이 값 사용)
  icon: string; // PNG 생성용 원본 이모지 (화면은 icons/items/{id}.png 사용)
  color: string; // 도감 카드 배경 강조색
  description: string;
}

export interface LootEntry {
  item_id: string;
  weight?: number; // 스팟별 가중치. 생략하면 ItemDef.unlock_weight
}

/** 낚시/채집 스팟 */
export interface SpotDef {
  id: string;
  name: string;
  kind: SpotKind;
  tile: TilePos; // 상호작용·마커 위치 (낚시는 찌가 떨어지는 물 타일)
  stand_tile: TilePos; // 운영자·도우미가 서는 타일
  base_duration: number; // 1회 소요 시간(초)
  loot_table: LootEntry[];
  unlock_cost: number; // 0 이면 처음부터 열림
  helper: HelperSpecies; // 자동 슬롯 배정 시 등장하는 동물 도우미
}

/** 업그레이드 */
export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: string;
  desc: string;
  base_cost: number;
  cost_growth: number; // 레벨당 비용 배율
  max_level: number;
}

/** 꾸미기 데코/시설 — 화면 그림은 props/decor_{id}.png */
export interface DecorDef {
  id: string;
  name: string;
  desc: string;
  cost: number;
  footprint: { w: number; h: number }; // rotation 0 기준 (w = col 방향, h = row 방향)
  bonus_type: BonusType;
  bonus_value: number; // 예: 0.05 = 5%
  bonus_target: BonusTarget;
}

/** 맵에 배치된 데코. (col,row) = footprint 의 가장 위쪽(최소 col,row) 타일 */
export interface PlacedDecor {
  uid: string;
  decor_id: string;
  col: number;
  row: number;
  rotation: 0 | 1 | 2 | 3; // 90° 단위. 홀수면 footprint w↔h 교환 + 스프라이트 좌우 반전
}

/** 도감 기록 */
export interface AlmanacEntry {
  discovered: boolean;
  count: number; // 누적 획득 수
  first_acquired_at: number; // 최초 획득 시각(ms), 미발견이면 0
}

/** 도감 수집 마일스톤 — 수집률이 ratio 이상이면 보너스가 영구 적용된다 */
export interface AlmanacMilestone {
  id: string;
  name: string;
  category: ItemCategory | 'all'; // 수집률 계산 범위
  ratio: number; // 0~1
  bonus_type: BonusType;
  bonus_value: number;
  bonus_target: BonusTarget;
}

export type SpotPhase = 'IDLE' | 'WORKING' | 'COLLECTED';

/** 스팟 진행 상태 — 모두 타임스탬프 기반이라 재접속해도 이어진다 */
export interface SpotState {
  id: string;
  unlocked: boolean;
  phase: SpotPhase;
  started_at: number; // WORKING 시작 시각(ms)
  duration: number; // 이번 회차 소요 시간(초)
  ready_at: number; // COLLECTED 진입 시각(ms)
  pending_item_id: string | null; // 수령 대기 중인 획득물
  auto: boolean; // 자동 도우미 배정 여부
}

/** LocalStorage 세이브 데이터 */
export interface SaveState {
  version: number;
  gold: number;
  total_earned: number;
  almanac: Record<string, AlmanacEntry>; // 아이템별 도감 기록 (v2, 구 items/discovered 통합)
  upgrades: Record<UpgradeId, number>;
  spots: Record<string, SpotState>;
  placed_decorations: PlacedDecor[]; // 배치된 데코 (v2, 구 decor)
  decor_inventory: Record<string, number>; // 보관함: 데코별 미배치 보유 수
  created_at: number;
  last_saved_at: number;
}

/** 오프라인 보상 요약 */
export interface OfflineReport {
  elapsed_sec: number; // 실제 경과
  capped_sec: number; // 상한 적용 후
  effective_sec: number; // 효율 적용 후
  gold: number;
  items: Record<string, number>;
  cycles: number;
  spot_count: number; // 오프라인 동안 일한 자동 스팟 수
  milestones: string[]; // 오프라인 동안 새로 달성한 도감 마일스톤 id
}
