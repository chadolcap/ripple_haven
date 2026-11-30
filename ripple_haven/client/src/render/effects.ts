import type { Camera } from '../core/camera';
import { WorldToScreen } from '../core/iso';
import { GetImage } from './assets';
import { UI_FONT } from './drawUtils';

/**
 * 획득 연출 레이어 (플로팅 텍스트 + 반짝이 파티클)
 * - 월드 좌표에 고정되어 팬/줌을 따라가지만, 글자 크기는 화면 기준으로 일정
 */
interface FloatText {
  wx: number;
  wy: number;
  wz: number;
  text: string;
  color: string;
  size: number;
  age: number;
  delay: number;
  life: number;
  icon_url: string | null; // 글자 왼쪽에 붙는 PNG 아이콘
}

interface Particle {
  wx: number;
  wy: number;
  wz: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  life: number;
}

export class EffectLayer {
  private floats: FloatText[] = [];
  private particles: Particle[] = [];

  AddFloat(wx: number, wy: number, wz: number, text: string, color: string, size: number = 16, delay: number = 0, icon_url: string | null = null): void {
    this.floats.push({ wx, wy, wz, text, color, size, age: 0, delay, life: 1.4, icon_url });
  }

  AddBurst(wx: number, wy: number, wz: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 110;
      this.particles.push({
        wx,
        wy,
        wz,
        px: 0,
        py: -30,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 90,
        color: Math.random() < 0.35 ? '#ffffff' : color,
        size: 2 + Math.random() * 3,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
      });
    }
  }

  Clear(): void {
    this.floats = [];
    this.particles = [];
  }

  Update(dt: number): void {
    for (const f of this.floats) {
      if (f.delay > 0) {
        f.delay -= dt;
      } else {
        f.age += dt;
      }
    }
    this.floats = this.floats.filter((f) => f.age < f.life);
    for (const p of this.particles) {
      p.age += dt;
      p.vy += 260 * dt;
      p.px += p.vx * dt;
      p.py += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  /** 화면 좌표계(ctx 는 dpr 만 적용된 상태)에서 그린다 */
  Draw(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const p of this.particles) {
      const b = WorldToScreen(p.wx, p.wy, p.wz);
      const v = camera.BoardToView(b.x, b.y);
      const k = 1 - p.age / p.life;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(v.x + p.px, v.y + p.py, p.size * (0.5 + k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const f of this.floats) {
      if (f.delay > 0) {
        continue;
      }
      const b = WorldToScreen(f.wx, f.wy, f.wz);
      const v = camera.BoardToView(b.x, b.y);
      const k = f.age / f.life;
      const rise = 34 + k * 46;
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.4 : 1;
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      const font_px = Math.round(f.size * pop);
      ctx.font = `900 ${font_px}px ${UI_FONT}`;
      const icon = f.icon_url ? GetImage(f.icon_url) : null;
      const icon_size = icon ? font_px * 1.3 : 0;
      const gap = icon ? 3 : 0;
      const text_w = ctx.measureText(f.text).width;
      const left = v.x - (icon_size + gap + text_w) / 2;
      if (icon) {
        ctx.drawImage(icon, left, v.y - rise - icon_size / 2, icon_size, icon_size);
      }
      const tx = left + icon_size + gap + text_w / 2;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(60,40,20,0.55)';
      ctx.strokeText(f.text, tx, v.y - rise);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, tx, v.y - rise);
    }
    ctx.globalAlpha = 1;
  }
}
