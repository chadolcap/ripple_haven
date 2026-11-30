import { GAME_CONFIG } from '../config/gameConfig';
import type { SpotKind, SpotPhase } from '../core/types';
import { GetImage, UiIconUrl } from './assets';
import { RoundRectPath, UI_FONT } from './drawUtils';

/**
 * 스팟 마커 — 줌과 무관하게 일정한 화면 크기로 그려 터치하기 쉽게 한다. (화면 좌표계)
 */
export interface MarkerInfo {
  x: number;
  y: number;
  kind: SpotKind;
  phase: SpotPhase;
  progress: number;
  remaining_sec: number;
  locked: boolean;
  unlock_cost: number;
  icon_url: string; // 말풍선 안 아이콘 PNG (스팟 종류 / 잠금 / 획득물)
  rarity_color: string | null;
  helper_icon_url: string | null; // 자동 도우미 배지 PNG
  selected: boolean;
  hovered: boolean;
}

function Pill(ctx: CanvasRenderingContext2D, cx: number, cy: number, text: string, bg: string, fg: string, icon_url?: string): void {
  ctx.font = `800 11px ${UI_FONT}`;
  const icon = icon_url ? GetImage(icon_url) : null;
  const icon_w = icon ? 14 : 0;
  const w = ctx.measureText(text).width + 12 + icon_w;
  RoundRectPath(ctx, cx - w / 2, cy - 8, w, 16, 8);
  ctx.fillStyle = bg;
  ctx.fill();
  let tx = cx - w / 2 + 6;
  if (icon) {
    ctx.drawImage(icon, tx, cy - 6, 12, 12);
    tx += icon_w;
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, tx, cy + 0.5);
}

export function DrawSpotMarker(ctx: CanvasRenderingContext2D, m: MarkerInfo, t: number): void {
  const R = GAME_CONFIG.spot.marker_radius;
  const x = m.x;
  let y = m.y;
  if (m.phase === 'COLLECTED' && !m.locked) {
    y -= Math.abs(Math.sin(t * 5)) * 6;
  }
  const accent = m.kind === 'fishing' ? '#36a9d6' : '#5cb85c';
  const bubble = m.locked ? '#e4ded4' : m.phase === 'COLLECTED' ? '#fff3c4' : '#fffdf7';

  // 말풍선 꼬리 + 본체
  ctx.save();
  ctx.shadowColor = 'rgba(60,40,20,0.28)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.moveTo(x - 7, y + R - 5);
  ctx.lineTo(x + 7, y + R - 5);
  ctx.lineTo(x, y + R + 8);
  ctx.closePath();
  ctx.fillStyle = bubble;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 수령 대기: 등급 색 링이 맥동
  if (m.phase === 'COLLECTED' && !m.locked && m.rarity_color) {
    const pulse = 0.5 + Math.sin(t * 6) * 0.5;
    ctx.strokeStyle = m.rarity_color;
    ctx.globalAlpha = 0.55 + pulse * 0.45;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y, R + 2 + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 진행 링
  if (m.phase === 'WORKING' && !m.locked) {
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(80,60,40,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, R - 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.arc(x, y, R - 3.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, m.progress));
    ctx.stroke();
  }

  // 선택/호버 외곽선
  if (m.selected || m.hovered) {
    ctx.strokeStyle = m.selected ? '#ffab2e' : '#ffd27a';
    ctx.lineWidth = m.selected ? 3 : 2;
    ctx.beginPath();
    ctx.arc(x, y, R + (m.phase === 'COLLECTED' ? 7 : 2.5), 0, Math.PI * 2);
    ctx.stroke();
  }

  // 아이콘 (PNG)
  const icon = GetImage(m.icon_url);
  if (icon) {
    const size = m.phase === 'COLLECTED' && !m.locked ? 26 : 22;
    ctx.globalAlpha = m.phase === 'IDLE' && !m.locked ? 0.85 : 1;
    ctx.drawImage(icon, x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  }

  // 하단 라벨
  const label_y = y + R + 15;
  if (m.locked) {
    Pill(ctx, x, label_y, `${m.unlock_cost}`, '#6b5a48', '#fff7e6', UiIconUrl('coin'));
  } else if (m.phase === 'WORKING') {
    Pill(ctx, x, label_y, `${m.remaining_sec.toFixed(1)}s`, 'rgba(255,253,247,0.92)', '#5a4632');
  } else if (m.phase === 'COLLECTED') {
    Pill(ctx, x, label_y, '수령!', '#ff9f2e', '#ffffff');
  } else {
    const a = 0.65 + Math.sin(t * 4) * 0.35;
    ctx.globalAlpha = a;
    Pill(ctx, x, label_y, 'TAP', accent, '#ffffff');
    ctx.globalAlpha = 1;
  }

  // 자동 도우미 배지
  const helper_icon = m.helper_icon_url ? GetImage(m.helper_icon_url) : null;
  if (m.helper_icon_url && !m.locked) {
    const bx = x + R * 0.78;
    const by = y - R * 0.78;
    ctx.beginPath();
    ctx.arc(bx, by, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#7cc24e';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (helper_icon) {
      ctx.drawImage(helper_icon, bx - 6.5, by - 6.5, 13, 13);
    }
  }
}
