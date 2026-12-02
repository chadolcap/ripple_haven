import { GAME_CONFIG } from '../config/gameConfig';

/**
 * 마우스 / 터치 / 펜 통합 입력 (Pointer Events)
 * - 짧게 누르고 떼면 탭, 임계값 이상 움직이면 드래그(팬)
 * - 두 손가락은 핀치 줌 + 팬, 마우스 휠은 줌
 * - 오브젝트 끌기: 누르는 순간 OnDragStart 가 true 를 돌려주면, 그 제스처의 이동은 팬 대신
 *   OnDragMove / OnDragEnd 로 전달된다 (움직이지 않고 떼면 평소처럼 탭)
 */
export interface PointerHandlers {
  OnTap(vx: number, vy: number): void;
  OnHover(vx: number, vy: number): void;
  OnHoverEnd(): void;
  OnPan(dx: number, dy: number): void;
  OnZoom(factor: number, vx: number, vy: number): void;
  /** 한 손가락(또는 마우스) 누름 시작 — true 면 이번 제스처는 카메라 팬 대신 오브젝트 끌기 */
  OnDragStart?(vx: number, vy: number): boolean;
  OnDragMove?(vx: number, vy: number): void;
  /** 끌기 종료. cancelled = 두 번째 손가락·포인터 취소로 중단됨 */
  OnDragEnd?(vx: number, vy: number, cancelled: boolean): void;
}

interface TrackedPointer {
  x: number;
  y: number;
  start_x: number;
  start_y: number;
}

export class PointerInput {
  private pointers = new Map<number, TrackedPointer>();
  private gesture_moved = false; // 이번 제스처가 드래그/핀치였는지 (탭 무효화)
  private pinch_dist = 0;
  private object_drag = false; // 이번 제스처를 오브젝트 끌기로 처리하는지

  constructor(private el: HTMLElement, private handlers: PointerHandlers) {
    el.addEventListener('pointerdown', (e) => this.HandleDown(e));
    el.addEventListener('pointermove', (e) => this.HandleMove(e));
    el.addEventListener('pointerup', (e) => this.HandleUp(e, false));
    el.addEventListener('pointercancel', (e) => this.HandleUp(e, true));
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') {
        this.handlers.OnHoverEnd();
      }
    });
    el.addEventListener('wheel', (e) => this.HandleWheel(e), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private LocalPos(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = this.el.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private Midpoint(): { x: number; y: number } {
    let sx = 0;
    let sy = 0;
    this.pointers.forEach((p) => {
      sx += p.x;
      sy += p.y;
    });
    const n = Math.max(1, this.pointers.size);
    return { x: sx / n, y: sy / n };
  }

  private PinchDistance(): number {
    const list = Array.from(this.pointers.values());
    if (list.length < 2) {
      return 0;
    }
    return Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
  }

  private HandleDown(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }
    this.el.setPointerCapture(e.pointerId);
    const p = this.LocalPos(e);
    this.pointers.set(e.pointerId, { x: p.x, y: p.y, start_x: p.x, start_y: p.y });
    if (this.pointers.size === 1) {
      this.gesture_moved = false;
      this.object_drag = this.handlers.OnDragStart?.(p.x, p.y) ?? false;
    } else if (this.pointers.size === 2) {
      // 두 번째 손가락이 닿으면 핀치 제스처로 전환 (오브젝트 끌기는 그 자리에서 중단)
      if (this.object_drag) {
        this.object_drag = false;
        this.handlers.OnDragEnd?.(p.x, p.y, true);
      }
      this.gesture_moved = true;
      this.pinch_dist = this.PinchDistance();
    }
  }

  private HandleMove(e: PointerEvent): void {
    const p = this.LocalPos(e);
    const tracked = this.pointers.get(e.pointerId);
    if (!tracked) {
      if (e.pointerType === 'mouse') {
        this.handlers.OnHover(p.x, p.y);
      }
      return;
    }

    if (this.pointers.size === 1) {
      if (!this.gesture_moved) {
        const moved = Math.hypot(p.x - tracked.start_x, p.y - tracked.start_y);
        if (moved > GAME_CONFIG.input.drag_threshold) {
          this.gesture_moved = true;
        }
      }
      if (this.gesture_moved) {
        if (this.object_drag) {
          this.handlers.OnDragMove?.(p.x, p.y);
        } else {
          this.handlers.OnPan(p.x - tracked.x, p.y - tracked.y);
        }
      }
      tracked.x = p.x;
      tracked.y = p.y;
    } else {
      const mid_before = this.Midpoint();
      tracked.x = p.x;
      tracked.y = p.y;
      const mid_after = this.Midpoint();
      const dist = this.PinchDistance();
      if (this.pinch_dist > 0 && dist > 0) {
        this.handlers.OnZoom(dist / this.pinch_dist, mid_after.x, mid_after.y);
      }
      this.handlers.OnPan(mid_after.x - mid_before.x, mid_after.y - mid_before.y);
      this.pinch_dist = dist;
    }

    if (e.pointerType === 'mouse') {
      this.handlers.OnHover(p.x, p.y);
    }
  }

  private HandleUp(e: PointerEvent, cancelled: boolean): void {
    const tracked = this.pointers.get(e.pointerId);
    if (!tracked) {
      return;
    }
    this.pointers.delete(e.pointerId);
    if (this.el.hasPointerCapture(e.pointerId)) {
      this.el.releasePointerCapture(e.pointerId);
    }
    if (this.pointers.size === 0) {
      const p = this.LocalPos(e);
      if (this.object_drag && this.gesture_moved) {
        this.handlers.OnDragEnd?.(p.x, p.y, cancelled);
      } else if (!cancelled && !this.gesture_moved) {
        this.handlers.OnTap(p.x, p.y);
      }
      this.object_drag = false;
      this.pinch_dist = 0;
    } else if (this.pointers.size === 1) {
      this.pinch_dist = 0;
    }
  }

  private HandleWheel(e: WheelEvent): void {
    e.preventDefault();
    const p = this.LocalPos(e);
    const factor = Math.exp(-e.deltaY * GAME_CONFIG.input.wheel_zoom_speed);
    this.handlers.OnZoom(factor, p.x, p.y);
  }
}
