import { ITEM_VALUE, RARITY_WEIGHT } from '../config/balance';
import type { ItemDef, Rarity } from '../core/types';

/** 등급 표시 정보 */
export const RARITY_INFO: Record<Rarity, { label: string; color: string; order: number }> = {
  common: { label: '일반', color: '#7f9a62', order: 0 },
  rare: { label: '희귀', color: '#3d8fd6', order: 1 },
  epic: { label: '에픽', color: '#a25bd6', order: 2 },
  legendary: { label: '전설', color: '#ec9a17', order: 3 },
};

/** 등급별 기본 출현 가중치 (드롭 테이블에서 weight 를 생략한 아이템에 쓰인다) — config/balance.ts */
const W = RARITY_WEIGHT;

/**
 * 도감 아이템 목록
 * - category   : 'fish'(어종) | 'gather'(채집물) | 'wood'(목재) — 도감 분류
 * - spot_type  : 얻을 수 있는 스팟 종류 ('fishing' | 'gathering' | 'chopping')
 * - base_value : 기본 판매가(골드, config/balance.ts 의 ITEM_VALUE). 업그레이드·데코·도감 보너스 배율이 곱해진다
 * - weight     : 기본 출현 가중치. 드롭 풀(data/lootPools.ts)에서 weight 로 덮어쓸 수 있다
 * - icon_key   : 아이콘 PNG 이름 (public/assets/icons/items/{icon_key}.png)
 * - icon       : PNG 생성 도구가 임시 아이콘을 만들 때 쓰는 원본 이모지
 * - color      : 도감 카드 강조색
 */
export const ITEM_DEFS: ItemDef[] = [
  // ── 어종 ──
  // 2026-12-09: 바다 위 섬 설정에 맞춰 민물 어종 5종의 이름·설명만 바다 어종으로 교체 (id·등급·가격·확률은 그대로 → 세이브 호환)
  //   피라미→멸치, 붕어→망둥어, 민물새우→꽃새우, 송어→참돔, 황금잉어→황금돔
  { id: 'minnow', name: '멸치', category: 'fish', spot_type: 'fishing', rarity: 'common', base_value: ITEM_VALUE.minnow, weight: W.common, icon: '🐟', icon_key: 'minnow', color: '#9fc7d8', description: '부두 아래를 떼 지어 반짝이며 헤엄치는 작은 물고기.' },
  { id: 'crucian', name: '망둥어', category: 'fish', spot_type: 'fishing', rarity: 'common', base_value: ITEM_VALUE.crucian, weight: W.common, icon: '🐟', icon_key: 'crucian', color: '#c9b27a', description: '나무 부두 기둥 사이를 톡톡 뛰어다니는 눈 큰 망둥어.' },
  { id: 'shrimp', name: '꽃새우', category: 'fish', spot_type: 'fishing', rarity: 'common', base_value: ITEM_VALUE.shrimp, weight: W.common, icon: '🦐', icon_key: 'shrimp', color: '#f2a58e', description: '돌 틈에 숨어 사는 분홍빛 바다 새우.' },
  { id: 'mackerel', name: '고등어', category: 'fish', spot_type: 'fishing', rarity: 'common', base_value: ITEM_VALUE.mackerel, weight: W.common, icon: '🐟', icon_key: 'mackerel', color: '#7fa6c9', description: '등에 파란 물결무늬가 있는 바다 물고기.' },
  { id: 'flatfish', name: '가자미', category: 'fish', spot_type: 'fishing', rarity: 'common', base_value: ITEM_VALUE.flatfish, weight: W.common, icon: '🐟', icon_key: 'flatfish', color: '#c7ae8c', description: '모래 바닥에 납작 엎드려 숨는 물고기.' },
  { id: 'crab', name: '꽃게', category: 'fish', spot_type: 'fishing', rarity: 'common', base_value: ITEM_VALUE.crab, weight: W.common, icon: '🦀', icon_key: 'crab', color: '#ef8a6a', description: '모래사장을 옆으로 총총 걷는 꽃게.' },
  { id: 'trout', name: '참돔', category: 'fish', spot_type: 'fishing', rarity: 'rare', base_value: ITEM_VALUE.trout, weight: W.rare, icon: '🐠', icon_key: 'trout', color: '#e6a3b5', description: '붉은 몸에 파란 점이 반짝이는 바다의 귀족.' },
  { id: 'salmon', name: '연어', category: 'fish', spot_type: 'fishing', rarity: 'rare', base_value: ITEM_VALUE.salmon, weight: W.rare, icon: '🐠', icon_key: 'salmon', color: '#f2a07a', description: '먼 바다에서 돌아온 힘센 연어.' },
  { id: 'pufferfish', name: '복어', category: 'fish', spot_type: 'fishing', rarity: 'rare', base_value: ITEM_VALUE.pufferfish, weight: W.rare, icon: '🐡', icon_key: 'pufferfish', color: '#f3d36b', description: '놀라면 동그랗게 부풀어 오른다.' },
  { id: 'squid', name: '한치', category: 'fish', spot_type: 'fishing', rarity: 'rare', base_value: ITEM_VALUE.squid, weight: W.rare, icon: '🦑', icon_key: 'squid', color: '#e7b9d9', description: '밤바다 불빛을 따라 모여드는 투명한 오징어.' },
  { id: 'golden_carp', name: '황금돔', category: 'fish', spot_type: 'fishing', rarity: 'epic', base_value: ITEM_VALUE.golden_carp, weight: W.epic, icon: '🐠', icon_key: 'golden_carp', color: '#f5c542', description: '나무 부두의 전설로 전해지는 금빛 돔.' },
  { id: 'octopus', name: '꼬마문어', category: 'fish', spot_type: 'fishing', rarity: 'epic', base_value: ITEM_VALUE.octopus, weight: W.epic, icon: '🐙', icon_key: 'octopus', color: '#e38aa8', description: '부두 기둥에 매달려 노는 장난꾸러기.' },
  { id: 'whale_shark', name: '고래상어', category: 'fish', spot_type: 'fishing', rarity: 'legendary', base_value: ITEM_VALUE.whale_shark, weight: W.legendary, icon: '🦈', icon_key: 'whale_shark', color: '#7d9fc4', description: '아주 가끔 섬 근처를 지나가는 온순한 거인.' },

  // ── 채집물 ──
  { id: 'wildflower', name: '들꽃', category: 'gather', spot_type: 'gathering', rarity: 'common', base_value: ITEM_VALUE.wildflower, weight: W.common, icon: '🌼', icon_key: 'wildflower', color: '#f7d65c', description: '바람에 살랑이는 노란 들꽃.' },
  { id: 'pebble', name: '조약돌', category: 'gather', spot_type: 'gathering', rarity: 'common', base_value: ITEM_VALUE.pebble, weight: W.common, icon: '🪨', icon_key: 'pebble', color: '#b9b2a6', description: '파도에 깎여 매끈해진 돌멩이.' },
  { id: 'shell', name: '조개껍데기', category: 'gather', spot_type: 'gathering', rarity: 'common', base_value: ITEM_VALUE.shell, weight: W.common, icon: '🐚', icon_key: 'shell', color: '#f6c3b4', description: '귀에 대면 파도 소리가 들린다.' },
  { id: 'acorn', name: '도토리', category: 'gather', spot_type: 'gathering', rarity: 'common', base_value: ITEM_VALUE.acorn, weight: W.common, icon: '🌰', icon_key: 'acorn', color: '#c99566', description: '다람쥐들이 가장 좋아하는 간식.' },
  { id: 'mushroom', name: '숲 버섯', category: 'gather', spot_type: 'gathering', rarity: 'common', base_value: ITEM_VALUE.mushroom, weight: W.common, icon: '🍄', icon_key: 'mushroom', color: '#e9897a', description: '나무 그늘 아래 옹기종기 자라는 버섯.' },
  { id: 'snail', name: '달팽이', category: 'gather', spot_type: 'gathering', rarity: 'common', base_value: ITEM_VALUE.snail, weight: W.common, icon: '🐌', icon_key: 'snail', color: '#d8c08a', description: '비 갠 아침 잎사귀 위를 느릿느릿 산책한다.' },
  { id: 'clover', name: '네잎클로버', category: 'gather', spot_type: 'gathering', rarity: 'rare', base_value: ITEM_VALUE.clover, weight: W.rare, icon: '🍀', icon_key: 'clover', color: '#8fd16a', description: '찾으면 하루 종일 기분이 좋아진다.' },
  { id: 'ladybug', name: '무당벌레', category: 'gather', spot_type: 'gathering', rarity: 'rare', base_value: ITEM_VALUE.ladybug, weight: W.rare, icon: '🐞', icon_key: 'ladybug', color: '#ef6b5b', description: '빨간 등에 까만 점 일곱 개.' },
  { id: 'butterfly', name: '나비', category: 'gather', spot_type: 'gathering', rarity: 'rare', base_value: ITEM_VALUE.butterfly, weight: W.rare, icon: '🦋', icon_key: 'butterfly', color: '#9fb8f0', description: '꽃 덤불 사이를 팔랑이는 보랏빛 나비.' },
  { id: 'starfish', name: '불가사리', category: 'gather', spot_type: 'gathering', rarity: 'rare', base_value: ITEM_VALUE.starfish, weight: W.rare, icon: '⭐', icon_key: 'starfish', color: '#f7b955', description: '썰물 때 모래 위에 남겨진 별.' },
  { id: 'feather', name: '갈매기 깃털', category: 'gather', spot_type: 'gathering', rarity: 'rare', base_value: ITEM_VALUE.feather, weight: W.rare, icon: '🪶', icon_key: 'feather', color: '#c7d7e2', description: '바닷바람에 실려 바위 틈에 걸린 하얀 깃털.' },
  { id: 'stag_beetle', name: '사슴벌레', category: 'gather', spot_type: 'gathering', rarity: 'epic', base_value: ITEM_VALUE.stag_beetle, weight: W.epic, icon: '🪲', icon_key: 'stag_beetle', color: '#9a7a5a', description: '멋진 큰턱을 가진 숲의 기사.' },
  { id: 'crystal_pebble', name: '수정 조약돌', category: 'gather', spot_type: 'gathering', rarity: 'epic', base_value: ITEM_VALUE.crystal_pebble, weight: W.epic, icon: '💎', icon_key: 'crystal_pebble', color: '#9fd8ef', description: '햇빛을 받으면 무지개빛으로 빛난다.' },
  { id: 'rainbow_mushroom', name: '무지개 버섯', category: 'gather', spot_type: 'gathering', rarity: 'legendary', base_value: ITEM_VALUE.rainbow_mushroom, weight: W.legendary, icon: '🌈', icon_key: 'rainbow_mushroom', color: '#f0a8d0', description: '비 온 뒤 숲 깊은 곳에서만 자라는 신비한 버섯.' },
  // ── 목재 (벌목 — 잡화점에서 판매) ──
  { id: 'twig', name: '나뭇가지', category: 'wood', spot_type: 'chopping', rarity: 'common', base_value: ITEM_VALUE.twig, weight: W.common, icon: '🌿', icon_key: 'twig', color: '#b48a5a', description: '도끼질 한 번에 우수수 떨어지는 잔가지. 불쏘시개로 딱 좋다.' },
  { id: 'pinecone', name: '솔방울', category: 'wood', spot_type: 'chopping', rarity: 'common', base_value: ITEM_VALUE.pinecone, weight: W.common, icon: '🌰', icon_key: 'pinecone', color: '#a8754a', description: '소나무가 흔들릴 때 툭 떨어지는 동글동글한 솔방울.' },
  { id: 'log', name: '통나무', category: 'wood', spot_type: 'chopping', rarity: 'common', base_value: ITEM_VALUE.log, weight: W.common, icon: '🪵', icon_key: 'log', color: '#9c6b3f', description: '나이테가 또렷한 튼튼한 통나무.' },
  { id: 'resin', name: '송진', category: 'wood', spot_type: 'chopping', rarity: 'rare', base_value: ITEM_VALUE.resin, weight: W.rare, icon: '🍯', icon_key: 'resin', color: '#e8b04a', description: '소나무 상처에서 배어 나온 끈적하고 향긋한 진.' },
  { id: 'bird_nest', name: '빈 새 둥지', category: 'wood', spot_type: 'chopping', rarity: 'rare', base_value: ITEM_VALUE.bird_nest, weight: W.rare, icon: '🪺', icon_key: 'bird_nest', color: '#c9a36e', description: '새들이 떠난 뒤 가지 사이에 남은 포근한 둥지.' },
  { id: 'amber', name: '호박 보석', category: 'wood', spot_type: 'chopping', rarity: 'epic', base_value: ITEM_VALUE.amber, weight: W.epic, icon: '🔶', icon_key: 'amber', color: '#f0a03c', description: '오래된 송진이 굳어 생긴 금빛 보석. 안에 작은 잎이 갇혀 있다.' },
  { id: 'golden_ring', name: '황금 나이테', category: 'wood', spot_type: 'chopping', rarity: 'legendary', base_value: ITEM_VALUE.golden_ring, weight: W.legendary, icon: '🌕', icon_key: 'golden_ring', color: '#f5c542', description: '천 년을 산 나무에서만 나온다는 금빛으로 빛나는 나이테 조각.' },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEM_DEFS.map((item) => [item.id, item]));
