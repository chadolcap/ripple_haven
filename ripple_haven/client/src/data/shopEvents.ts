/**
 * 상점 고가 이벤트 — 기본 일정 (12차)
 *
 * 지금은 이 파일의 값을 쓴다. 나중에 서버 관리자 모드에서 DB 로 관리하게 되면
 * 같은 모양(ShopEventDef)의 JSON 을 API 로 내려 주고, main 에서 소스만 ApiScheduleSource 로 바꾸면 된다.
 * (services/eventSchedule.ts 의 소스·검증·계산 로직은 그대로)
 *
 * 필드 설명은 services/eventSchedule.ts 의 ShopEventDef 참고. 시각은 기기 현지 시각 'HH:MM'.
 */
export const DEFAULT_SHOP_EVENTS: unknown[] = [
  {
    id: 'daily_fish_1400',
    shopType: 'fish',
    title: '생선가게 고가 매입',
    startTime: '14:00',
    endTime: '14:20',
    priceMultiplier: 1.5,
    enabled: true,
    // date·weekdays·startDate·endDate 가 모두 없으면 매일 반복
  },
  {
    id: 'daily_general_1500',
    shopType: 'general',
    title: '잡화점 고가 매입',
    startTime: '15:00',
    endTime: '15:20',
    priceMultiplier: 2,
    enabled: true,
  },
];
