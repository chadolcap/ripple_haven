/**
 * 개발·밸런스 확인용 디버그 설정
 *
 * 개발 서버(npm run dev)에서만 켜진다. 프로덕션 빌드(npm run build)에서는 import.meta.env.DEV 가 false 라
 * 아래 기능이 모두 꺼지고, 관련 코드도 번들에서 빠진다.
 *
 * URL 파라미터 (적용 후 주소창에서 지워져 새로고침해도 반복되지 않는다)
 *   ?speed=10   스팟 진행 시간 배속 (1 ~ max_time_scale)
 *   ?gold=5000  접속할 때 골드 지급
 *   ?event=fish 상점 이벤트 강제 진행 (fish | general | all), ?eventMul=2 로 배율 (기본 1.5)
 *   ?clock=14:05 이벤트 계산용 가상의 현재 시각 (일정이 맞는지 시간대별로 확인)
 *   ?coords=1   모든 바닥 칸에 「col,row」 좌표 표시 (?coords=0 끔, 키보드 C 로도 켜고 끔, 새로고침해도 유지)
 *
 * 브라우저 콘솔
 *   rh_debug.speed(10)    배속 변경 (1 = 원래 속도)
 *   rh_debug.gold(5000)   골드 지급
 *   rh_debug.skip(600)    600초 진행을 즉시 시뮬레이션 (자동 도우미가 있는 스팟만 진행)
 *   rh_debug.report()     현재 성장 상태 표 (골드·업그레이드·배율·도감)
 *   rh_debug.sfx('rare')  효과음 재생 (화면을 한 번 누른 뒤), rh_debug.audio() 오디오 상태
 *   rh_debug.fill(30)     열린 스팟의 드롭 풀에서 아이템 30개를 가방에 넣기 (상점 확인용, 도감에도 기록됨)
 *   rh_debug.event('fish', 2)  이벤트 강제 진행 ('all' = 두 상점, null = 해제)
 *   rh_debug.clock('14:05')    이벤트 계산용 가상 시각 (null = 실제 시각)
 *   rh_debug.notice()          오늘의 이벤트 알림 다시 보기
 *   rh_debug.coords()          칸 좌표 표시 켜기/끄기 (true/false 로 지정 가능) — 수정 요청 위치를 좌표로 말할 때 (개발 서버에서는 기본 켬)
 *
 * 긴 시간의 성장 곡선은 브라우저 대신 `npm run simulate` 로 확인한다 (scripts/simulate.mjs).
 */
import type { ShopType } from '../core/types';

export const DEBUG_ENABLED: boolean = import.meta.env.DEV;

export const DEBUG_CONFIG = {
  max_time_scale: 50, // 배속 상한 (너무 크면 자동 사이클이 프레임마다 여러 번 돌아 표시가 튄다)
  max_skip_sec: 24 * 3600, // skip() 한 번에 진행할 수 있는 최대 시간
};

export interface DebugParams {
  time_scale: number;
  grant_gold: number;
  force_event: ShopType[]; // 이벤트를 강제로 켤 상점
  event_multiplier: number;
  event_clock: string | null; // 'HH:MM'
}

/** URL 의 ?speed= / ?gold= / ?event= / ?eventMul= / ?clock= 을 읽는다. 디버그가 꺼져 있으면 항상 기본값 */
export function ReadDebugParams(search: string): DebugParams {
  const out: DebugParams = { time_scale: 1, grant_gold: 0, force_event: [], event_multiplier: 1.5, event_clock: null };
  if (!DEBUG_ENABLED) {
    return out;
  }
  const q = new URLSearchParams(search);
  const speed = Number(q.get('speed'));
  if (Number.isFinite(speed) && speed > 0) {
    out.time_scale = ClampTimeScale(speed);
  }
  const gold = Number(q.get('gold'));
  if (Number.isFinite(gold) && gold > 0) {
    out.grant_gold = Math.floor(gold);
  }
  const event = q.get('event');
  out.force_event = event === 'all' ? ['fish', 'general'] : event === 'fish' || event === 'general' ? [event] : [];
  const mul = Number(q.get('eventMul'));
  if (Number.isFinite(mul) && mul > 1 && mul <= 10) {
    out.event_multiplier = mul;
  }
  const clock = q.get('clock');
  out.event_clock = clock && /^([01]\d|2[0-3]):[0-5]\d$/.test(clock) ? clock : null;
  return out;
}

export function ClampTimeScale(v: number): number {
  return Math.max(1, Math.min(DEBUG_CONFIG.max_time_scale, v));
}
