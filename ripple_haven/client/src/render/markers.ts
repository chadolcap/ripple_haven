import { GAME_CONFIG } from '../config/gameConfig';
import type { SpotKind, SpotPhase } from '../core/types';
import { SPOT_KIND_INFO } from '../data/spots';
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
  helper_asleep?: boolean; // 자동 도우미가 잠듦 (2026-12-04) — 배지를 회색으로, 라벨을 「Zzz」로
  selected: boolean;
  hovered: boolean;
}

/** 상태 라벨 (어떤 배경 위에서도 읽히도록 테두리 + 그림자) */
function Pill(ctx: CanvasRenderingContext2D, cx: number, cy: number, text: string, bg: string, fg: string, icon_url?: string): void {
  ctx.font = `900 12px ${UI_FONT}`;
  const icon = icon_url ? GetImage(icon_url) : null;
  const icon_w = icon ? 15 : 0;
  const w = ctx.measureText(text).width + 14 + icon_w;
  ctx.save();
  ctx.shadowColor = 'rgba(40,30,20,0.3)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  RoundRectPath(ctx, cx - w / 2, cy - 9, w, 18, 9);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  let tx = cx - w / 2 + 7;
  if (icon) {
    ctx.drawImage(icon, tx, cy - 6.5, 13, 13);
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
  const accent = SPOT_KIND_INFO[m.kind].accent;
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
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(80,60,40,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, R - 2.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.arc(x, y, R - 2.8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, m.progress));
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
    const size = m.phase === 'COLLECTED' && !m.locked ? 21 : 18; // 원과 같이 20% 축소 (26·22 → 21·18)
    ctx.globalAlpha = m.phase === 'IDLE' && !m.locked ? 0.85 : 1;
    ctx.drawImage(icon, x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  }

  // 하단 상태 라벨: IDLE = 대기(TAP) / 잠금 = 해금 비용
  // (진행 중의 남은 시간·막대와 완료 「수령!」 라벨은 제거 — 진행 링과 완료 시 통통 튀는 아이콘·등급 링으로 충분)
  const label_y = y + R + 16;
  if (m.locked) {
    Pill(ctx, x, label_y, `${m.unlock_cost}`, '#6b5a48', '#fff7e6', UiIconUrl('coin'));
  } else if (m.phase === 'IDLE') {
    const a = 0.7 + Math.sin(t * 4) * 0.3;
    ctx.globalAlpha = a;
    if (m.helper_asleep) {
      Pill(ctx, x, label_y, 'Zzz 먹이', '#6a7fb5', '#ffffff');
    } else {
      Pill(ctx, x, label_y, m.helper_icon_url ? '대기' : 'TAP', m.helper_icon_url ? '#8d8174' : accent, '#ffffff');
    }
    ctx.globalAlpha = 1;
  } else if (m.helper_asleep) {
    Pill(ctx, x, label_y, 'Zzz 먹이', '#6a7fb5', '#ffffff');
  }

  // 자동 도우미 배지
  const helper_icon = m.helper_icon_url ? GetImage(m.helper_icon_url) : null;
  if (m.helper_icon_url && !m.locked) {
    const bx = x + R * 0.78;
    const by = y - R * 0.78;
    ctx.beginPath();
    ctx.arc(bx, by, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = m.helper_asleep ? '#8f9bb8' : '#7cc24e';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (helper_icon) {
      ctx.drawImage(helper_icon, bx - 6.5, by - 6.5, 13, 13);
    }
  }
}

/**
 * 상점(생선가게·잡화점) 마커 — 스팟의 둥근 말풍선과 구분되게 둥근 사각형 간판 모양 (12차)
 * 글자 라벨 없이 아이콘 주변 반짝임으로만 상태를 보여 준다
 *   sparkle 0: 조용히 (팔 것 없음) / 1: 은은하게 (팔 것 있음) / 2: 많이 + 통통 (가방 가득·이벤트 중 팔 것 있음)
 */
export interface StationMarkerInfo {
  x: number;
  y: number;
  icon_url: string;
  accent: string; // 테두리 색
  sparkle: 0 | 1 | 2;
  sparkle_color: string; // 반짝이 색 (평소 연한 노랑, 이벤트 중 진한 금빛)
  glow: boolean; // 테두리 바깥으로 맥동하는 빛 (이벤트 진행 중)
  badge_icon_url: string | null; // 오른쪽 위 작은 배지 (이벤트 진행·예정)
  hovered: boolean;
}

/** 4갈래 반짝이 (별빛) */
function DrawTwinkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r);
  ctx.closePath();
  ctx.fill();
}

/** 아이콘 둘레를 천천히 도는 반짝이 — 하나씩 시차를 두고 커졌다 사라진다 */
const TWINKLE_SPOTS: [number, number, number][] = [
  [-17, -16, 0],
  [18, -6, 0.33],
  [-14, 12, 0.66],
  [15, 15, 0.17],
  [2, -22, 0.5],
  [-21, -2, 0.83],
];

export function DrawStationMarker(ctx: CanvasRenderingContext2D, m: StationMarkerInfo, t: number): void {
  const S = 40;
  const x = m.x;
  const y = m.sparkle >= 2 ? m.y - Math.abs(Math.sin(t * 5)) * 5 : m.y;
  ctx.save();
  ctx.shadowColor = 'rgba(60,40,20,0.28)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.moveTo(x - 7, y + S / 2 - 3);
  ctx.lineTo(x + 7, y + S / 2 - 3);
  ctx.lineTo(x, y + S / 2 + 8);
  ctx.closePath();
  ctx.fillStyle = '#fffdf7';
  ctx.fill();
  RoundRectPath(ctx, x - S / 2, y - S / 2, S, S, 12);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = m.hovered ? '#ffab2e' : m.accent;
  ctx.lineWidth = m.hovered ? 3 : 2.5;
  RoundRectPath(ctx, x - S / 2, y - S / 2, S, S, 12);
  ctx.stroke();
  if (m.glow) {
    const pulse = 0.5 + Math.sin(t * 4) * 0.5;
    ctx.globalAlpha = 0.35 + pulse * 0.5;
    ctx.strokeStyle = m.sparkle_color;
    ctx.lineWidth = 3;
    RoundRectPath(ctx, x - S / 2 - 4, y - S / 2 - 4, S + 8, S + 8, 15);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // 아이콘 (반짝일 때는 숨쉬듯 살짝 커졌다 작아진다)
  const icon = GetImage(m.icon_url);
  if (icon) {
    const k = m.sparkle > 0 ? 1 + Math.sin(t * 3) * 0.05 : 1;
    const size = 26 * k;
    ctx.drawImage(icon, x - size / 2, y - 1 - size / 2, size, size);
  }
  // 반짝이: 단계가 높을수록 개수·크기·빈도가 늘어난다
  if (m.sparkle > 0) {
    const count = m.sparkle >= 2 ? TWINKLE_SPOTS.length : 4;
    const speed = m.sparkle >= 2 ? 1.5 : 0.9;
    ctx.save();
    ctx.fillStyle = m.sparkle_color;
    ctx.shadowColor = m.sparkle_color; // 은은한 빛번짐
    ctx.shadowBlur = 6;
    for (let i = 0; i < count; i++) {
      const [dx, dy, phase] = TWINKLE_SPOTS[i];
      const k = (t * speed + phase) % 1; // 0 → 1 동안 커졌다 사라짐
      const life = Math.sin(k * Math.PI);
      if (life <= 0.05) {
        continue;
      }
      ctx.globalAlpha = life;
      DrawTwinkle(ctx, x + dx, y + dy, (m.sparkle >= 2 ? 8.5 : 6.5) * life);
    }
    ctx.restore();
  }
  const badge = m.badge_icon_url ? GetImage(m.badge_icon_url) : null;
  if (badge) {
    const bx = x + S / 2 - 2;
    const by = y - S / 2 + 2;
    ctx.beginPath();
    ctx.arc(bx, by, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = m.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.drawImage(badge, bx - 7, by - 7, 14, 14);
  }
}
