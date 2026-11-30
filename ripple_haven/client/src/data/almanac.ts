import type { AlmanacMilestone } from '../core/types';

/**
 * 도감 수집 마일스톤
 * - category 범위의 수집률이 ratio 이상이 되면 보너스가 영구 적용된다 (별도 수령 없음)
 * - 비율 기준이라 아이템이 추가되어도 그대로 동작한다
 */
export const ALMANAC_MILESTONES: AlmanacMilestone[] = [
  { id: 'all_25', name: '초보 수집가', category: 'all', ratio: 0.25, bonus_type: 'value', bonus_value: 0.05, bonus_target: 'all' },
  { id: 'all_50', name: '꼼꼼한 관찰자', category: 'all', ratio: 0.5, bonus_type: 'luck', bonus_value: 0.1, bonus_target: 'all' },
  { id: 'fish_all', name: '물고기 박사', category: 'fish', ratio: 1, bonus_type: 'luck', bonus_value: 0.15, bonus_target: 'fishing' },
  { id: 'gather_all', name: '숲과 바다의 친구', category: 'gather', ratio: 1, bonus_type: 'luck', bonus_value: 0.15, bonus_target: 'gathering' },
  { id: 'all_75', name: '섬의 기록가', category: 'all', ratio: 0.75, bonus_type: 'speed', bonus_value: 0.05, bonus_target: 'all' },
  { id: 'all_100', name: '쉼터의 전설', category: 'all', ratio: 1, bonus_type: 'value', bonus_value: 0.25, bonus_target: 'all' },
];
