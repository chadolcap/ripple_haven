import { ALMANAC_REWARD_VALUE as V } from '../config/balance';
import type { AlmanacMilestone, AlmanacSet } from '../core/types';

/**
 * 도감 수집 마일스톤 (보너스 값은 config/balance.ts 의 ALMANAC_REWARD_VALUE)
 * - category 범위의 수집률이 ratio 이상이 되면 「수령 가능」 → 수령하면 보너스가 영구 적용된다 (v5)
 * - 비율 기준이라 아이템이 추가되어도 그대로 동작한다
 */
export const ALMANAC_MILESTONES: AlmanacMilestone[] = [
  { id: 'all_25', name: '초보 수집가', category: 'all', ratio: 0.25, bonus_type: 'value', bonus_value: V.all_25, bonus_target: 'all' },
  { id: 'all_50', name: '꼼꼼한 관찰자', category: 'all', ratio: 0.5, bonus_type: 'luck', bonus_value: V.all_50, bonus_target: 'all' },
  { id: 'fish_all', name: '물고기 박사', category: 'fish', ratio: 1, bonus_type: 'luck', bonus_value: V.fish_all, bonus_target: 'fishing' },
  { id: 'gather_all', name: '숲과 바다의 친구', category: 'gather', ratio: 1, bonus_type: 'luck', bonus_value: V.gather_all, bonus_target: 'gathering' },
  { id: 'wood_all', name: '숲지기 나무꾼', category: 'wood', ratio: 1, bonus_type: 'luck', bonus_value: V.wood_all, bonus_target: 'chopping' },
  { id: 'all_75', name: '섬의 기록가', category: 'all', ratio: 0.75, bonus_type: 'speed', bonus_value: V.all_75, bonus_target: 'all' },
  { id: 'all_100', name: '쉼터의 전설', category: 'all', ratio: 1, bonus_type: 'value', bonus_value: V.all_100, bonus_target: 'all' },
];

/**
 * 테마별 세트 수집 보상
 * - items 를 모두 발견하면 「수령 가능」. 한 아이템이 여러 세트에 들어가도 된다
 * - id 는 세이브(claimed_rewards)에 기록되므로 마일스톤 id 와 겹치지 않게 'set_' 으로 시작한다
 */
export const ALMANAC_SETS: AlmanacSet[] = [
  { id: 'set_beach', name: '모래사장 산책', theme: '해변', items: ['crab', 'flatfish', 'shell', 'starfish'], bonus_type: 'value', bonus_value: V.set_beach, bonus_target: 'all' },
  { id: 'set_rock', name: '바위틈 보물', theme: '바위', items: ['pebble', 'feather', 'crystal_pebble'], bonus_type: 'speed', bonus_value: V.set_rock, bonus_target: 'gathering' },
  { id: 'set_forest', name: '숲속 버섯길', theme: '숲', items: ['acorn', 'mushroom', 'snail', 'stag_beetle', 'rainbow_mushroom'], bonus_type: 'luck', bonus_value: V.set_forest, bonus_target: 'gathering' },
  { id: 'set_meadow', name: '꽃밭의 손님', theme: '꽃밭', items: ['wildflower', 'clover', 'ladybug', 'butterfly'], bonus_type: 'value', bonus_value: V.set_meadow, bonus_target: 'gathering' },
  { id: 'set_river', name: '부두의 물고기 친구들', theme: '어종 · 연안', items: ['minnow', 'crucian', 'shrimp', 'trout', 'golden_carp'], bonus_type: 'speed', bonus_value: V.set_river, bonus_target: 'fishing' },
  { id: 'set_woodcutter', name: '나무꾼의 보물', theme: '벌목', items: ['log', 'resin', 'bird_nest', 'amber'], bonus_type: 'speed', bonus_value: V.set_woodcutter, bonus_target: 'chopping' },
  { id: 'set_sea', name: '먼바다 이야기', theme: '어종 · 바다', items: ['mackerel', 'salmon', 'pufferfish', 'squid', 'octopus', 'whale_shark'], bonus_type: 'value', bonus_value: V.set_sea, bonus_target: 'fishing' },
];
