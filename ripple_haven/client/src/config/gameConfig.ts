import { BONUS_CAPS, ECONOMY_BALANCE, OFFLINE_BALANCE, TAP_BALANCE } from './balance';

/**
 * 게임 전역 설정값
 * - 표시/조작/저장/오프라인 관련 수치는 이 파일에서만 조정한다.
 * - 성장 속도·비용·확률 같은 밸런스 수치는 config/balance.ts 에 있다 (여기서는 그 값을 참조만 한다).
 */
export const GAME_CONFIG = {
  // 게임 버전 — 좌측 상단 제목 아래에 「ver 0.1」로 표시 (사용자가 「ver = X」로 요청하면 이 값만 바꾼다)
  version: '0.2',

  // 아이소메트릭 타일 (2:1 비율)
  tile: {
    width: 64,
    height: 32,
    elev_step: 18, // 높이(z) 1단계당 화면상 픽셀
  },

  camera: {
    min_zoom: 0.45,
    max_zoom: 2.6,
    fit_padding: 12,
    fit_max_zoom: 1.7,
  },

  input: {
    drag_threshold: 8, // 이 거리(px) 이상 움직이면 탭이 아니라 드래그로 판단
    wheel_zoom_speed: 0.0015,
  },

  spot: {
    tap_boost_ratio: TAP_BALANCE.boost_ratio, // 진행 중 탭 시 전체 소요 시간 대비 단축 비율
    marker_radius: 17, // 스팟 마커 반지름(화면 px) — 21 에서 20% 축소 (안쪽 아이콘도 같은 비율)
    marker_hit_radius: 30, // 마커 터치 판정 반지름(화면 px)
    card_auto_close_ms: 10_000, // 스팟 정보 카드를 사용자가 닫지 않으면 이 시간 뒤 자동으로 닫는다 (카드를 누르면 다시 셈)
  },

  caretaker: {
    move_speed: 3.2, // 타일/초
    home_tile: { col: 7, row: 8 },
  },

  // 거북이 보부상 (2026-12-03) — 가끔 바다에서 찾아와 장식 전용 꾸미기를 판다 (game/peddler.ts)
  peddler: {
    first_visit_sec: 40, // 접속 후 첫 방문까지
    interval_min_sec: 180, // 떠난 뒤 다음 방문까지 (최소 3분 ~ 최대 5분 사이 무작위)
    interval_max_sec: 300,
    stay_sec: 120, // 머무는 시간 (이때만 상점이 열린다)
    hold_max_sec: 90, // 상점 창을 보고 있으면 떠나기를 이만큼까지 미룬다
    wander_every_sec: 14, // 머무는 동안 근처 칸으로 옮겨 가는 간격
    crawl_speed: 0.45, // 땅에서 기어가는 속도 (타일/초)
    swim_speed: 1.1, // 물에서 헤엄치는 속도 (타일/초)
  },

  save: {
    key: 'ripple_haven_save_v1', // 키는 유지 (구버전 세이브를 그대로 읽어 마이그레이션)
    version: 9, // v9: 도구 손질·흥정 솜씨 분리 (낚싯대·채집망·도끼, 생선가게·잡화점 흥정), v2: almanac / placed_decorations / decor_inventory, v3: pending_offline, v4: 도감 seen·last_acquired_at, v5: claimed_rewards, v6: 가방, v7: 생선가게·잡화점·이벤트 알림 (스시 식당 제거), v8: 동물 도우미 일하는 시간·배정표·먹이 보관함
    autosave_interval_ms: 5000,
    backup_key: 'ripple_haven_auto_backup', // 자동 백업 슬롯 (초기화·복원 직전, 주기적)
    corrupt_key: 'ripple_haven_corrupt', // 읽지 못한 원본 세이브 보관
    backup_interval_ms: 10 * 60 * 1000, // 주기적 자동 백업 간격
    clock_skew_tolerance_sec: 60, // 마지막 저장 시각이 이만큼 미래면 기기 시계가 뒤로 간 것으로 판단
  },

  offline: {
    max_hours: OFFLINE_BALANCE.max_hours, // 오프라인 보상 기본 최대 인정 시간 (업그레이드 「쉼터 정비」·데코로 늘어남)
    efficiency: OFFLINE_BALANCE.efficiency, // 오프라인 효율 (1.0 = 접속 중과 동일)
    min_seconds: 30, // 이 시간 미만 이탈은 오프라인 보상 계산 생략
    simulate_cap: 400, // 스팟당 실제 확률 굴림 최대 횟수 (초과분은 비율 환산)
  },

  economy: {
    start_gold: ECONOMY_BALANCE.start_gold,
  },

  // 데코 + 도감 마일스톤 보너스 합산 상한 (스팟 종류별로 적용)
  bonus: BONUS_CAPS, // 값은 config/balance.ts

  render: {
    max_dpr: 2,
  },
} as const;
