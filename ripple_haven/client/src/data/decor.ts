import { DECOR_BALANCE, DECOR_SELL_REFUND_RATIO } from '../config/balance';
import type { BonusTarget, BonusType, DecorDef } from '../core/types';

/**
 * 꾸미기 데코/시설 카탈로그
 * - footprint : rotation 0 기준 점유 타일 수 (w = col 방향, h = row 방향). 90° 회전하면 w↔h
 * - cost·bonus_value 숫자는 config/balance.ts 의 DECOR_BALANCE
 * - bonus_*   : 배치된 동안 적용되는 패시브 보너스. 같은 종류는 합산되고 GAME_CONFIG.bonus 상한까지만 적용
 * - 그림      : public/assets/props/decor_{id}.png (원본 그림 = render/props.ts)
 * ※ 이전 버전의 lantern / flower_bed / fish_statue / bench / tent_mint id 는 그대로 유지한다
 */
export const DECOR_DEFS: DecorDef[] = [
  { id: 'bench', name: '통나무 벤치', desc: '쉬어 가는 손님들이 늘어 값을 후하게 쳐 줘요.', cost: DECOR_BALANCE.bench.cost, footprint: { w: 2, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.bench.bonus_value, bonus_target: 'all' },
  { id: 'lantern', name: '캠핑 랜턴', desc: '밤에도 환해서 작업이 빨라져요.', cost: DECOR_BALANCE.lantern.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.lantern.bonus_value, bonus_target: 'all' },
  { id: 'flower_bed', name: '꽃 화단', desc: '벌레와 나비가 모여들어 희귀 채집물이 늘어요.', cost: DECOR_BALANCE.flower_bed.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.flower_bed.bonus_value, bonus_target: 'gathering' },
  { id: 'signpost', name: '안내 표지판', desc: '길을 헤매지 않아 채집이 빨라져요.', cost: DECOR_BALANCE.signpost.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.signpost.bonus_value, bonus_target: 'gathering' },
  { id: 'fish_trap', name: '대나무 통발', desc: '물고기가 저절로 모여 낚시가 빨라져요.', cost: DECOR_BALANCE.fish_trap.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.fish_trap.bonus_value, bonus_target: 'fishing' },
  { id: 'tent_yellow', name: '노랑 텐트', desc: '햇살 같은 텐트에서 쉬면 채집물을 더 비싸게 팔아요.', cost: DECOR_BALANCE.tent_yellow.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.tent_yellow.bonus_value, bonus_target: 'gathering' },
  { id: 'tent_blue', name: '파랑 텐트', desc: '바닷가에서 푹 자고 나면 낚시가 빨라져요.', cost: DECOR_BALANCE.tent_blue.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.tent_blue.bonus_value, bonus_target: 'fishing' },
  { id: 'tent_mint', name: '민트 텐트', desc: '푹 쉬고 나면 흥정 솜씨가 좋아져요.', cost: DECOR_BALANCE.tent_mint.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.tent_mint.bonus_value, bonus_target: 'all' },
  { id: 'tent_orange', name: '주황 텐트', desc: '모닥불처럼 따뜻한 텐트가 행운을 불러요.', cost: DECOR_BALANCE.tent_orange.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.tent_orange.bonus_value, bonus_target: 'all' },
  { id: 'fish_statue', name: '물고기 석상', desc: '행운을 부르는 석상. 모든 희귀 확률이 올라요.', cost: DECOR_BALANCE.fish_statue.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.fish_statue.bonus_value, bonus_target: 'all' },
  { id: 'hammock', name: '나무 그늘 해먹', desc: '도우미들이 쉬어 가며 자리를 비운 동안 더 오래 일해요.', cost: DECOR_BALANCE.hammock.cost, footprint: { w: 2, h: 1 }, bonus_type: 'offline', bonus_value: DECOR_BALANCE.hammock.bonus_value, bonus_target: 'all' },
  { id: 'bait_booth', name: '미끼 부스', desc: '좋은 미끼로 희귀 어종이 훨씬 잘 물어요.', cost: DECOR_BALANCE.bait_booth.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.bait_booth.bonus_value, bonus_target: 'fishing' },
];

export const DECOR_MAP: Record<string, DecorDef> = Object.fromEntries(DECOR_DEFS.map((def) => [def.id, def]));

/** 보너스 표시 정보 (UI 아이콘 = icons/ui/bonus_{type}.png) */
export const BONUS_INFO: Record<BonusType, { label: string; color: string }> = {
  speed: { label: '속도', color: '#36a9d6' },
  value: { label: '가치', color: '#e0a21b' },
  luck: { label: '희귀', color: '#a25bd6' },
  offline: { label: '오프라인', color: '#5b6fd6' },
};

export const BONUS_TARGET_LABEL: Record<BonusTarget, string> = {
  all: '전체',
  fishing: '낚시',
  gathering: '채집',
  chopping: '벌목',
};

/** 회수(보관함으로 되돌리기)는 무료. 보관함에서 판매하면 구매가의 이 비율을 돌려받는다 */
export const DECOR_SELL_REFUND = DECOR_SELL_REFUND_RATIO;
