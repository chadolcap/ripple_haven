import { DECOR_BALANCE, DECOR_EXTRA_BALANCE, DECOR_SELL_REFUND_RATIO } from '../config/balance';
import type { BonusTarget, BonusType, DecorDef } from '../core/types';

/**
 * 꾸미기 데코/시설 카탈로그
 * - footprint : rotation 0 기준 점유 타일 수 (w = col 방향, h = row 방향). 90° 회전하면 w↔h
 * - cost·bonus_value 숫자는 config/balance.ts 의 DECOR_BALANCE
 * - bonus_*   : 배치된 동안 적용되는 패시브 보너스. 같은 종류는 합산되고 GAME_CONFIG.bonus 상한까지만 적용
 * - 그림      : public/assets/props/decor_{id}.png (원본 그림 = render/props.ts)
 * ※ 이전 버전의 lantern / flower_bed / fish_statue / bench id 는 그대로 유지한다 (fish_statue = 주인공 석상, 세이브 호환)
 * ※ tent_mint 는 꾸미기 정리(2026-12-03)로 빠졌다 — 갖고 있던 세이브는 balance.ts 의 REMOVED_DECOR_REFUND 만큼 환불
 */
export const DECOR_DEFS: DecorDef[] = [
  // 채집·낚시 — 속도(텐트) < 가치 < 희귀
  { id: 'tent_blue', name: '파랑 텐트', desc: '시원한 텐트에서 쉬고 나면 채집 손이 빨라져요.', cost: DECOR_BALANCE.tent_blue.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.tent_blue.bonus_value, bonus_target: 'gathering' },
  { id: 'tent_orange', name: '주황 텐트', desc: '모닥불처럼 따뜻한 텐트에서 쉬면 낚시가 빨라져요.', cost: DECOR_BALANCE.tent_orange.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.tent_orange.bonus_value, bonus_target: 'fishing' },
  { id: 'flower_bed', name: '꽃 화단', desc: '꽃을 가꾸는 솜씨가 늘어 채집물이 더 비싸게 팔려요.', cost: DECOR_BALANCE.flower_bed.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.flower_bed.bonus_value, bonus_target: 'gathering' },
  { id: 'fish_trap', name: '대나무 통발', desc: '통발로 싱싱하게 보관해 물고기를 더 비싸게 팔아요.', cost: DECOR_BALANCE.fish_trap.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.fish_trap.bonus_value, bonus_target: 'fishing' },
  { id: 'signpost', name: '안내 표지판', desc: '숨은 길을 알려 줘 희귀한 채집물을 더 자주 찾아요.', cost: DECOR_BALANCE.signpost.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.signpost.bonus_value, bonus_target: 'gathering' },
  { id: 'sandcastle', name: '모래성', desc: '바닷속 친구들이 구경 와서 희귀 어종이 더 잘 물어요.', cost: DECOR_BALANCE.sandcastle.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.sandcastle.bonus_value, bonus_target: 'fishing' },
  // 벌목 — 벌목장(2,000 G)을 연 뒤의 목표
  { id: 'tent_yellow', name: '노랑 텐트', desc: '햇살 같은 텐트에서 푹 쉬면 도끼질이 빨라져요.', cost: DECOR_BALANCE.tent_yellow.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.tent_yellow.bonus_value, bonus_target: 'chopping' },
  { id: 'bench', name: '통나무 벤치', desc: '나무꾼이 쉬어 가며 좋은 목재만 골라 와요.', cost: DECOR_BALANCE.bench.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.bench.bonus_value, bonus_target: 'chopping' },
  { id: 'mailbox', name: '우체통', desc: '숲속 소식이 모여들어 귀한 목재를 더 자주 찾아요.', cost: DECOR_BALANCE.mailbox.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.mailbox.bonus_value, bonus_target: 'chopping' },
  // 전체 대상
  { id: 'lantern', name: '캠핑 랜턴', desc: '밤에도 환해서 모든 작업이 빨라져요.', cost: DECOR_BALANCE.lantern.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.lantern.bonus_value, bonus_target: 'all' },
  { id: 'hammock', name: '나무 그늘 해먹', desc: '푹 쉬고 나면 흥정 솜씨가 좋아져 무엇이든 비싸게 팔아요.', cost: DECOR_BALANCE.hammock.cost, footprint: { w: 2, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.hammock.bonus_value, bonus_target: 'all', side_back: true }, // 해먹은 앞·뒤가 같고, 옆으로 돌린 모양(기둥이 반대 대각선)을 _back 그림으로 쓴다
  { id: 'bait_booth', name: '미끼 부스', desc: '좋은 미끼와 도구로 모든 희귀 확률이 올라요.', cost: DECOR_BALANCE.bait_booth.cost, footprint: { w: 1, h: 1 }, bonus_type: 'luck', bonus_value: DECOR_BALANCE.bait_booth.bonus_value, bonus_target: 'all' },
  { id: 'fish_statue', name: '주인공 석상', desc: '섬을 가꾼 주인공을 기리는 석상. 시간은 줄고 판매가·희귀는 모두 올라요.', cost: DECOR_BALANCE.fish_statue.cost, footprint: { w: 1, h: 1 }, bonus_type: 'speed', bonus_value: DECOR_BALANCE.fish_statue.bonus_value, bonus_target: 'all', extra_bonuses: [{ type: 'value', value: DECOR_EXTRA_BALANCE.fish_statue.value! }, { type: 'luck', value: DECOR_EXTRA_BALANCE.fish_statue.luck! }] },
  // 거북이 보부상 장식 (2026-12-03) — 보부상 상점에서만 산다. 보너스 없는 순수 장식 (bonus_* 는 형식만 맞춘 값)
  { id: 'fence', name: '나무 울타리', desc: '섬 둘레를 아기자기하게 꾸며 주는 울타리예요.', cost: DECOR_BALANCE.fence.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.fence.bonus_value, bonus_target: 'all', peddler: true, front_only: true }, // 앞뒤가 같아 _back 없이 앞면·앞면 반전만 쓴다 (2026-12-07)
  // 모서리 울타리 (2026-12-07): 좌·우로 늘어선 울타리를 모서리에서 잇는다. 앞·뒤는 반전으로 만들 수 없어 앞·뒤·옆 3장을 쓴다 (four_sprites)
  { id: 'fence_corner', name: '모서리 울타리', desc: '울타리가 꺾이는 모서리를 이어 줘요. 돌리면 ㄴ자·ㄱ자로 바뀌어요.', cost: DECOR_BALANCE.fence_corner.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.fence_corner.bonus_value, bonus_target: 'all', peddler: true, four_sprites: true },
  { id: 'bush_small', name: '작은 수풀', desc: '동글동글한 풀숲. 빈자리를 초록으로 채워요.', cost: DECOR_BALANCE.bush_small.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.bush_small.bonus_value, bonus_target: 'all', peddler: true },
  { id: 'flower_tree', name: '귤나무', desc: '주황빛 귤이 주렁주렁 열린 나무. 상큼한 향이 퍼져요.', cost: DECOR_BALANCE.flower_tree.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.flower_tree.bonus_value, bonus_target: 'all', peddler: true },
  { id: 'apple_tree', name: '사과나무', desc: '빨간 사과가 주렁주렁 열린 나무예요.', cost: DECOR_BALANCE.apple_tree.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.apple_tree.bonus_value, bonus_target: 'all', peddler: true },
  // 모닥불 (2026-12-08): 처음 맵에 있던 고정 소품을 보부상 장식으로 옮겼다. 둥근 모양이라 앞면 1장으로 4방향 (불꽃은 renderer 에서 흔들어 그림)
  { id: 'campfire', name: '모닥불', desc: '타닥타닥 불꽃이 흔들리는 모닥불. 캠프장 분위기가 살아나요.', cost: DECOR_BALANCE.campfire.cost, footprint: { w: 1, h: 1 }, bonus_type: 'value', bonus_value: DECOR_BALANCE.campfire.bonus_value, bonus_target: 'all', peddler: true, front_only: true },
];

export const DECOR_MAP: Record<string, DecorDef> = Object.fromEntries(DECOR_DEFS.map((def) => [def.id, def]));

/** 보너스 표시 정보 (UI 아이콘 = icons/ui/bonus_{type}.png)
 * - 용어 통일 (2026-12-09): 업그레이드 표·꾸미기·도감 모두 「시간 −N% · 판매가 +N% · 희귀 +N%」 (speed 는 줄어드는 값이라 − 로 표시, FormatBonusPct) */
export const BONUS_INFO: Record<BonusType, { label: string; color: string }> = {
  speed: { label: '시간', color: '#36a9d6' },
  value: { label: '판매가', color: '#e0a21b' },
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
