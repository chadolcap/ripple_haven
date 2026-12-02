/**
 * 기기별 환경 설정 — 소리·연출 밀도
 *
 * 게임 세이브와 별도 키에 저장한다. 세이브 초기화·백업 복원과 상관없이 유지되고,
 * 저장소를 쓸 수 없는 환경에서는 기본값으로 동작한다.
 */

/** 연출 밀도 — full: 모든 연출 / reduced: 자동 획득 연출 줄임 / minimal: 직접 조작과 희귀 이상만 */
export type FxDensity = 'full' | 'reduced' | 'minimal';

export interface ClientSettings {
  sfx: boolean;
  music: boolean;
  volume: number; // 0~1
  fx_density: FxDensity;
}

export const SETTINGS_KEY = 'ripple_haven_settings';

export const VOLUME_STEPS = [
  { label: '작게', value: 0.35 },
  { label: '보통', value: 0.7 },
  { label: '크게', value: 1 },
];

export const FX_DENSITY_LABEL: Record<FxDensity, string> = {
  full: '전부',
  reduced: '줄임',
  minimal: '최소',
};

export function DefaultSettings(): ClientSettings {
  return { sfx: true, music: true, volume: 0.7, fx_density: 'full' };
}

export function LoadSettings(): ClientSettings {
  const out = DefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return out;
    }
    const v = JSON.parse(raw) as Partial<ClientSettings>;
    if (typeof v.sfx === 'boolean') {
      out.sfx = v.sfx;
    }
    if (typeof v.music === 'boolean') {
      out.music = v.music;
    }
    if (typeof v.volume === 'number' && Number.isFinite(v.volume)) {
      out.volume = Math.max(0, Math.min(1, v.volume));
    }
    if (v.fx_density === 'full' || v.fx_density === 'reduced' || v.fx_density === 'minimal') {
      out.fx_density = v.fx_density;
    }
  } catch {
    // 읽지 못하면 기본값
  }
  return out;
}

export function SaveSettings(s: ClientSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // 저장소를 쓸 수 없으면 이번 실행 동안만 유지
  }
}
