import type { BonusTarget, BonusType, DecorDef } from '../core/types';

/**
 * 꾸미기 데코/시설 카탈로그
 * - footprint : rotation 0 기준 점유 타일 수 (w = col 방향, h = row 방향). 90° 회전하면 w↔h
 * - bonus_*   : 배치된 동안 적용되는 패시브 보너스. 같은 종류는 합산되고 GAME_CONFIG.bonus 상한까지만 적용
 * - 그림      : public/assets/props/decor_{id}.png (원본 그림 = render/props.ts)
 * ※ 이전 버전의 lantern / flower_bed / fish_statue / bench / tent_mint id 는 그대로 유지한다
 */
export const DECOR_DEFS: DecorDef[] = [
  { id: 'bench', name: '통나무 벤치', desc: '쉬어 가는 손님들이 늘어 값을 후하게 쳐 줘요.', cost: 80, footprint: { w: 2, h: 1 }, bonus_type: 'value', bonus_value: 0.04, bonus_target: 'all' },
  { id: 'lantern', name: '캠핑 랜턴', desc: '밤에도 환해서 작업이 빨라져요.', cost: 120, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: 0.03, bonus_target: 'all' },
  { id: 'flower_bed', name: '꽃 화단', desc: '벌레와 나비가 모여들어 희귀 채집물이 늘어요.', cost: 150, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: 0.08, bonus_target: 'gathering' },
  { id: 'signpost', name: '안내 표지판', desc: '길을 헤매지 않아 채집이 빨라져요.', cost: 180, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: 0.05, bonus_target: 'gathering' },
  { id: 'fish_trap', name: '대나무 통발', desc: '물고기가 저절로 모여 낚시가 빨라져요.', cost: 260, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: 0.06, bonus_target: 'fishing' },
  { id: 'tent_mint', name: '민트 텐트', desc: '푹 쉬고 나면 감정 솜씨가 좋아져요.', cost: 350, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: 0.07, bonus_target: 'all' },
  { id: 'fish_statue', name: '물고기 석상', desc: '행운을 부르는 석상. 모든 희귀 확률이 올라요.', cost: 450, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: 0.06, bonus_target: 'all' },
  { id: 'bait_booth', name: '미끼 부스', desc: '좋은 미끼로 희귀 어종이 훨씬 잘 물어요.', cost: 700, footprint: { w: 2, h: 2 }, bonus_type: 'luck', bonus_value: 0.15, bonus_target: 'fishing' },
];

export const DECOR_MAP: Record<string, DecorDef> = Object.fromEntries(DECOR_DEFS.map((def) => [def.id, def]));

/** 보너스 표시 정보 (UI 아이콘 = icons/ui/bonus_{type}.png) */
export const BONUS_INFO: Record<BonusType, { label: string; color: string }> = {
  speed: { label: '속도', color: '#36a9d6' },
  value: { label: '가치', color: '#e0a21b' },
  luck: { label: '희귀', color: '#a25bd6' },
};

export const BONUS_TARGET_LABEL: Record<BonusTarget, string> = {
  all: '전체',
  fishing: '낚시',
  gathering: '채집',
};

/** 회수(보관함으로 되돌리기)는 무료. 보관함에서 판매하면 구매가의 이 비율을 돌려받는다 */
export const DECOR_SELL_REFUND = 0.5;
