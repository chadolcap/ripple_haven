/**
 * 사운드 엔진 — Web Audio API 합성음 (외부 음원 파일 없이 동작)
 *
 * - 게임 로직을 모른다. 바깥(main)이 게임 이벤트를 보고 Play('coin') 처럼 이름으로 부른다.
 * - 브라우저 자동재생 정책: 첫 사용자 입력(pointerdown / keydown) 때 AudioContext 를 만들고 resume 한다.
 *   그 전에 들어온 Play 는 조용히 무시된다.
 * - 효과음은 같은 소리가 너무 촘촘히 겹치지 않도록 소리별 최소 간격과 동시 재생 수를 제한한다.
 * - 배경음은 짧은 화음 진행을 반복하는 생성형 루프 (lookahead 스케줄링)
 */

export type SfxName =
  | 'cast' // 낚시 캐스팅
  | 'gather' // 채집 시작
  | 'chop' // 벌목 시작 (도끼가 나무에 박히는 「통」)
  | 'boost' // 탭 단축
  | 'instant' // 즉시 완료
  | 'ready' // 완료 (수령 대기)
  | 'coin' // 골드 획득
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'new_entry' // 도감 신규 발견
  | 'levelup'
  | 'unlock' // 스팟 해금
  | 'reward' // 도감 보상 달성·수령
  | 'decor' // 꾸미기 배치
  | 'ui' // 버튼
  | 'warn';

export interface SoundSettings {
  sfx: boolean;
  music: boolean;
  volume: number; // 0~1
}

interface Note {
  freq: number;
  t: number; // 시작 지연(초)
  dur: number;
  type?: OscillatorType;
  gain?: number;
  glide?: number; // 끝 주파수 배율 (1 = 그대로)
}

/** 소리별 최소 재생 간격(ms) — 자동 수령이 몰려도 귀가 아프지 않게 */
const MIN_INTERVAL_MS: Partial<Record<SfxName, number>> = {
  coin: 140,
  ready: 220,
  boost: 70,
  ui: 60,
  cast: 120,
  gather: 120,
  chop: 120,
};
const MAX_VOICES = 24; // 동시에 울리는 음 상한 (배경음 몫 포함)

// 음 이름 → 주파수 (A4 = 440Hz)
function Hz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx_bus: GainNode | null = null;
  private music_bus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last_play = new Map<SfxName, number>();
  private voices = 0;
  private settings: SoundSettings;
  private music_timer = 0;
  private music_next_t = 0;
  private music_step = 0;
  private unlocked = false;

  constructor(settings: SoundSettings) {
    this.settings = { ...settings };
  }

  /** 첫 사용자 입력에서 오디오를 켠다 (자동재생 정책). 한 번 켜지면 리스너를 지운다 */
  InstallUnlock(target: Window | Document): void {
    const unlock = () => {
      this.Unlock();
      if (this.unlocked) {
        target.removeEventListener('pointerdown', unlock, true);
        target.removeEventListener('keydown', unlock, true);
      }
    };
    target.addEventListener('pointerdown', unlock, true);
    target.addEventListener('keydown', unlock, true);
  }

  private Unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) {
          return; // Web Audio 를 지원하지 않는 환경 — 소리 없이 진행
        }
        this.ctx = new Ctor();
        this.BuildGraph();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.unlocked = true;
      this.UpdateMusic();
    } catch (err) {
      console.warn('[sound] 오디오를 시작하지 못했어요', err);
    }
  }

  private BuildGraph(): void {
    const ctx = this.ctx as AudioContext;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.sfx_bus = ctx.createGain();
    this.music_bus = ctx.createGain();
    this.sfx_bus.connect(this.master);
    this.music_bus.connect(this.master);
    this.master.connect(comp);
    comp.connect(ctx.destination);
    // 백색 소음 버퍼 (0.5초) — 물소리·바스락 소리에 재사용
    const len = Math.floor(ctx.sampleRate * 0.5);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.ApplyVolumes();
  }

  private ApplyVolumes(): void {
    if (!this.master || !this.sfx_bus || !this.music_bus || !this.ctx) {
      return;
    }
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.volume, t, 0.05);
    this.sfx_bus.gain.setTargetAtTime(this.settings.sfx ? 0.9 : 0, t, 0.05);
    this.music_bus.gain.setTargetAtTime(this.settings.music ? 0.32 : 0, t, 0.3);
  }

  SetSettings(next: SoundSettings): void {
    this.settings = { ...next };
    this.ApplyVolumes();
    this.UpdateMusic();
  }

  /** 상태 확인용 (디버그) */
  GetState(): { unlocked: boolean; context: string; voices: number; music: boolean } {
    return { unlocked: this.unlocked, context: this.ctx?.state ?? 'none', voices: this.voices, music: !!this.music_timer };
  }

  /** 탭이 숨으면 오디오를 멈춘다 (배터리·CPU 절약) */
  SetHidden(hidden: boolean): void {
    if (!this.ctx) {
      return;
    }
    if (hidden) {
      void this.ctx.suspend();
      this.StopMusic();
    } else if (this.unlocked) {
      void this.ctx.resume();
      this.UpdateMusic();
    }
  }

  // ── 효과음 ──

  Play(name: SfxName, pitch: number = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.settings.sfx || ctx.state !== 'running' || this.voices >= MAX_VOICES) {
      return;
    }
    const now_ms = performance.now();
    const min = MIN_INTERVAL_MS[name] ?? 40;
    if (now_ms - (this.last_play.get(name) ?? -1e9) < min) {
      return;
    }
    this.last_play.set(name, now_ms);
    const p = pitch;
    switch (name) {
      case 'cast':
        this.Noise(0, 0.22, 900, 3200, 0.22); // 휙
        this.Tones([{ freq: Hz(79) * p, t: 0.2, dur: 0.12, type: 'sine', gain: 0.25, glide: 0.6 }]); // 퐁 (찌가 물에)
        break;
      case 'gather':
        this.Noise(0, 0.16, 2500, 5000, 0.16); // 바스락
        this.Tones([{ freq: Hz(84) * p, t: 0.05, dur: 0.08, type: 'triangle', gain: 0.18 }]);
        break;
      case 'chop':
        this.Noise(0, 0.07, 700, 2200, 0.22); // 나무 결이 갈라지는 짧은 잡음
        this.Tones([
          { freq: Hz(45) * p, t: 0, dur: 0.12, type: 'triangle', gain: 0.3, glide: 0.7 }, // 둔탁한 「통」
          { freq: Hz(57) * p, t: 0.01, dur: 0.06, type: 'square', gain: 0.05 },
        ]);
        break;
      case 'boost':
        this.Tones([{ freq: Hz(88) * p, t: 0, dur: 0.05, type: 'triangle', gain: 0.16 }]);
        break;
      case 'instant':
        this.Tones([
          { freq: Hz(84) * p, t: 0, dur: 0.07, type: 'triangle', gain: 0.2 },
          { freq: Hz(91) * p, t: 0.06, dur: 0.12, type: 'triangle', gain: 0.2 },
        ]);
        break;
      case 'ready':
        this.Tones([{ freq: Hz(72) * p, t: 0, dur: 0.16, type: 'sine', gain: 0.22, glide: 1.7 }]); // 뽀글
        break;
      case 'coin':
        this.Tones([
          { freq: Hz(88) * p, t: 0, dur: 0.06, type: 'square', gain: 0.07 },
          { freq: Hz(95) * p, t: 0.055, dur: 0.16, type: 'square', gain: 0.07 },
        ]);
        break;
      case 'rare':
        this.Arp([79, 83, 86, 91], 0.06, 0.22, 'triangle', 0.18, p);
        break;
      case 'epic':
        this.Arp([76, 79, 83, 88, 91, 95], 0.055, 0.3, 'triangle', 0.18, p);
        this.Tones([{ freq: Hz(64) * p, t: 0, dur: 0.6, type: 'sine', gain: 0.16 }]);
        break;
      case 'legendary':
        this.Arp([72, 76, 79, 84, 88, 91, 96], 0.07, 0.45, 'triangle', 0.2, p);
        this.Tones([
          { freq: Hz(60) * p, t: 0, dur: 1.2, type: 'sine', gain: 0.18 },
          { freq: Hz(67) * p, t: 0, dur: 1.2, type: 'sine', gain: 0.12 },
        ]);
        break;
      case 'new_entry':
        this.Tones([
          { freq: Hz(91) * p, t: 0, dur: 0.5, type: 'sine', gain: 0.2 },
          { freq: Hz(98) * p, t: 0.09, dur: 0.6, type: 'sine', gain: 0.14 },
        ]); // 종소리
        break;
      case 'levelup':
        this.Arp([72, 76, 79, 84], 0.07, 0.2, 'square', 0.07, p);
        break;
      case 'unlock':
        this.Arp([67, 72, 76, 79, 84], 0.08, 0.3, 'triangle', 0.18, p);
        break;
      case 'reward':
        this.Arp([79, 84, 88, 91], 0.09, 0.4, 'triangle', 0.2, p);
        this.Tones([{ freq: Hz(67) * p, t: 0, dur: 0.8, type: 'sine', gain: 0.14 }]);
        break;
      case 'decor':
        this.Tones([{ freq: Hz(55) * p, t: 0, dur: 0.12, type: 'sine', gain: 0.3, glide: 0.7 }]); // 통
        this.Noise(0, 0.06, 400, 1200, 0.12);
        break;
      case 'ui':
        this.Tones([{ freq: Hz(86) * p, t: 0, dur: 0.035, type: 'sine', gain: 0.1 }]);
        break;
      case 'warn':
        this.Tones([
          { freq: Hz(57) * p, t: 0, dur: 0.1, type: 'triangle', gain: 0.18 },
          { freq: Hz(54) * p, t: 0.1, dur: 0.14, type: 'triangle', gain: 0.18 },
        ]);
        break;
    }
  }

  private Arp(notes: number[], step: number, dur: number, type: OscillatorType, gain: number, pitch: number): void {
    this.Tones(notes.map((n, i) => ({ freq: Hz(n) * pitch, t: i * step, dur, type, gain })));
  }

  /** 짧은 음 여러 개 (빠른 어택 + 지수 감쇠 엔벨로프) */
  private Tones(notes: Note[], bus: GainNode | null = this.sfx_bus): void {
    const ctx = this.ctx;
    if (!ctx || !bus) {
      return;
    }
    const base = ctx.currentTime + 0.005;
    for (const n of notes) {
      const t0 = base + n.t;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = n.type ?? 'sine';
      osc.frequency.setValueAtTime(n.freq, t0);
      if (n.glide && n.glide !== 1) {
        osc.frequency.exponentialRampToValueAtTime(n.freq * n.glide, t0 + n.dur);
      }
      const peak = n.gain ?? 0.2;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
      this.voices++;
      osc.onended = () => {
        this.voices--;
        g.disconnect();
      };
    }
  }

  /** 대역 통과 노이즈 (주파수가 from → to 로 이동) */
  private Noise(delay: number, dur: number, from: number, to: number, gain: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.sfx_bus) {
      return;
    }
    const t0 = ctx.currentTime + 0.005 + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(from, t0);
    bp.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfx_bus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
    this.voices++;
    src.onended = () => {
      this.voices--;
      g.disconnect();
    };
  }

  // ── 배경음 (생성형 루프) ──

  private UpdateMusic(): void {
    const want = this.unlocked && this.settings.music && !!this.ctx && this.ctx.state !== 'closed';
    if (want && !this.music_timer) {
      this.music_next_t = (this.ctx as AudioContext).currentTime + 0.1;
      this.music_timer = window.setInterval(() => this.ScheduleMusic(), 100);
    } else if (!want) {
      this.StopMusic();
    }
  }

  private StopMusic(): void {
    if (this.music_timer) {
      window.clearInterval(this.music_timer);
      this.music_timer = 0;
    }
  }

  /**
   * lookahead 스케줄링: 100ms 마다 앞으로 0.4초 안에 울릴 음을 AudioContext 시계에 미리 예약한다.
   * C - Am - F - G 진행, 8분음표 마디당 8개, 펜타토닉 위주의 잔잔한 뜯는 소리 + 부드러운 화음
   */
  private ScheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.music_bus || ctx.state !== 'running') {
      return;
    }
    const BEAT = 60 / 84 / 2; // 84 BPM 8분음표
    const CHORDS = [
      [60, 64, 67], // C
      [57, 60, 64], // Am
      [53, 57, 60], // F
      [55, 59, 62], // G
    ];
    // 마디 안 8칸 멜로디 (화음 구성음 인덱스, -1 = 쉼)
    const PATTERN = [0, -1, 2, 1, -1, 2, 0, -1];
    while (this.music_next_t < ctx.currentTime + 0.4) {
      const step = this.music_step;
      const bar = Math.floor(step / 8) % CHORDS.length;
      const chord = CHORDS[bar];
      const t = this.music_next_t - ctx.currentTime;
      if (step % 8 === 0) {
        // 마디 첫 박: 부드러운 화음 (길게)
        this.Tones(chord.map((n) => ({ freq: Hz(n - 12), t, dur: BEAT * 7.5, type: 'sine' as OscillatorType, gain: 0.05 })), this.music_bus);
      }
      const idx = PATTERN[step % 8];
      if (idx >= 0) {
        const octave = (Math.floor(step / 32) % 2) * 12; // 4마디마다 한 옥타브 위아래
        this.Tones([{ freq: Hz(chord[idx] + 12 + octave), t, dur: BEAT * 1.6, type: 'triangle', gain: 0.07 }], this.music_bus);
      }
      this.music_step++;
      this.music_next_t += BEAT;
    }
  }
}
