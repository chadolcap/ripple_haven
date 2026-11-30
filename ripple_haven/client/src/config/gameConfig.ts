/**
 * 게임 전역 설정값
 * - 표시/조작/저장/오프라인 관련 수치는 이 파일에서만 조정한다.
 * - 아이템·스팟·업그레이드 밸런스는 src/data/ 폴더를 수정한다.
 */
export const GAME_CONFIG = {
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
    tap_boost_ratio: 0.15, // 진행 중 탭 시 전체 소요 시간 대비 단축 비율
    marker_radius: 21, // 스팟 마커 반지름(화면 px)
    marker_hit_radius: 30, // 마커 터치 판정 반지름(화면 px)
  },

  caretaker: {
    move_speed: 3.2, // 타일/초
    home_tile: { col: 7, row: 8 },
  },

  save: {
    key: 'ripple_haven_save_v1', // 키는 유지 (구버전 세이브를 그대로 읽어 마이그레이션)
    version: 2, // v2: almanac / placed_decorations / decor_inventory 추가
    autosave_interval_ms: 5000,
  },

  offline: {
    max_hours: 8, // 오프라인 보상 최대 인정 시간
    efficiency: 0.8, // 오프라인 효율 (1.0 = 접속 중과 동일)
    min_seconds: 30, // 이 시간 미만 이탈은 오프라인 보상 계산 생략
    simulate_cap: 400, // 스팟당 실제 확률 굴림 최대 횟수 (초과분은 비율 환산)
  },

  economy: {
    start_gold: 0,
  },

  // 데코 + 도감 마일스톤 보너스 합산 상한 (스팟 종류별로 적용)
  bonus: {
    max_speed: 0.4, // 소요 시간 최대 40% 감소
    max_value: 1.5, // 판매 가치 최대 +150%
    max_luck: 1.5, // 희귀 이상 가중치 최대 +150%
  },

  render: {
    max_dpr: 2,
  },
} as const;
