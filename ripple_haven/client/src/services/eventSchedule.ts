import type { ShopType } from '../core/types';

/**
 * 상점 고가 이벤트 스케줄 — 데이터(스키마) · 소스(어댑터) · 계산(서비스)을 게임 로직과 분리한다 (12차)
 *
 *   [소스] LocalDefaultSource / ApiScheduleSource  ──Load()──▶  날것의 JSON
 *   [검증] NormalizeShopEvents                     ──────────▶  ShopEventDef[] (잘못된 행은 버림)
 *   [계산] EventScheduleService                     ──────────▶  오늘 일정 · 진행 중 여부 · 남은 시간 · 가격 배율
 *
 * 나중에 서버 관리자 모드에서 DB 로 일정을 관리하면, 서버가 ShopEventDef 배열(JSON)을 내려 주고
 * main 에서 소스만 ApiScheduleSource(주소)로 바꾸면 된다. 게임·HUD·렌더러는 서비스 API 만 쓴다.
 * 시각은 모두 기기 현지 시각 기준이다 (서버 시각 동기화는 서버 연동 때 SetClockOffset 으로 맞춘다).
 */

/** 이벤트 한 건 — 서버 DB 한 행과 같은 모양 (JSON 키는 camelCase) */
export interface ShopEventDef {
  id: string;
  shopType: ShopType; // 'fish' = 생선가게, 'general' = 잡화점
  title: string; // 알림·모달에 보이는 이름
  startTime: string; // 'HH:MM' (포함)
  endTime: string; // 'HH:MM' (미포함). startTime 보다 늦어야 한다 — 자정을 넘는 일정은 두 건으로 나눈다
  priceMultiplier: number; // 판매 단가 배율 (1 초과)
  date?: string; // 'YYYY-MM-DD' — 이날 하루만
  weekdays?: number[]; // 요일 반복 (0 = 일요일 … 6 = 토요일)
  startDate?: string; // 'YYYY-MM-DD' — 기간 시작 (포함)
  endDate?: string; // 'YYYY-MM-DD' — 기간 끝 (포함)
  enabled?: boolean; // false 면 무시 (관리자가 잠시 끌 때). 생략 = true
}

/** 일정 소스 — 기본값 / API / (나중에) 캐시 등 어떤 곳이든 같은 모양으로 불러온다 */
export interface EventScheduleSource {
  readonly name: string;
  Load(): Promise<unknown>;
}

/** 코드에 들어 있는 기본 일정 (data/shopEvents.ts) */
export class LocalDefaultSource implements EventScheduleSource {
  readonly name = 'local';
  constructor(private events: unknown[]) {}
  Load(): Promise<unknown> {
    return Promise.resolve(this.events);
  }
}

/**
 * 서버 API 소스 (관리자 모드 연동용 틀) — GET {url} → ShopEventDef[] 또는 { events: ShopEventDef[] }
 * 인증이 필요하면 헤더는 호출하는 쪽이 넘긴다 (키를 코드에 넣지 않는다)
 */
export class ApiScheduleSource implements EventScheduleSource {
  readonly name = 'api';
  constructor(private url: string, private headers: Record<string, string> = {}, private timeout_ms: number = 5000) {}
  async Load(): Promise<unknown> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeout_ms);
    try {
      const res = await fetch(this.url, { headers: this.headers, signal: ctl.signal, cache: 'no-cache' });
      if (!res.ok) {
        throw new Error(`이벤트 일정 응답 ${res.status}`);
      }
      const body = (await res.json()) as unknown;
      return body && typeof body === 'object' && !Array.isArray(body) ? (body as { events?: unknown }).events : body;
    } finally {
      clearTimeout(timer);
    }
  }
}

// ── 검증 ──

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 'HH:MM' → 자정부터의 분. 형식이 틀리면 -1 */
export function ParseTimeOfDay(v: unknown): number {
  const m = typeof v === 'string' ? TIME_RE.exec(v) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
}

/** 기기 현지 날짜 'YYYY-MM-DD' */
export function LocalDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function IsShopType(v: unknown): v is ShopType {
  return v === 'fish' || v === 'general';
}

/**
 * 서버·파일에서 온 임의의 값 → 검증된 일정 목록. 잘못된 행(시간 형식·배율·상점 종류 오류, 끝 ≤ 시작, 중복 id)은 버린다.
 * 버린 행은 개발 중 확인할 수 있도록 rejected 로 돌려준다.
 */
export function NormalizeShopEvents(raw: unknown): { events: ShopEventDef[]; rejected: number } {
  const list = Array.isArray(raw) ? raw : [];
  const events: ShopEventDef[] = [];
  const ids = new Set<string>();
  let rejected = 0;
  for (const item of list) {
    const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const start = ParseTimeOfDay(r.startTime);
    const end = ParseTimeOfDay(r.endTime);
    const mul = typeof r.priceMultiplier === 'number' ? r.priceMultiplier : Number.NaN;
    const id = typeof r.id === 'string' && r.id ? r.id : '';
    const ok = id && !ids.has(id) && IsShopType(r.shopType) && start >= 0 && end > start && Number.isFinite(mul) && mul > 1 && mul <= 10;
    if (!ok) {
      rejected++;
      continue;
    }
    const ev: ShopEventDef = {
      id,
      shopType: r.shopType as ShopType,
      title: typeof r.title === 'string' && r.title ? r.title : '고가 매입 이벤트',
      startTime: r.startTime as string,
      endTime: r.endTime as string,
      priceMultiplier: Math.round(mul * 100) / 100,
      enabled: r.enabled !== false,
    };
    if (typeof r.date === 'string' && DATE_RE.test(r.date)) {
      ev.date = r.date;
    }
    if (Array.isArray(r.weekdays)) {
      const days = r.weekdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6);
      if (days.length) {
        ev.weekdays = [...new Set(days)];
      }
    }
    if (typeof r.startDate === 'string' && DATE_RE.test(r.startDate)) {
      ev.startDate = r.startDate;
    }
    if (typeof r.endDate === 'string' && DATE_RE.test(r.endDate)) {
      ev.endDate = r.endDate;
    }
    ids.add(id);
    events.push(ev);
  }
  return { events, rejected };
}

/** 이 날짜(현지)에 열리는 일정인지 — date·weekdays·기간 조건을 모두 만족해야 한다 (없는 조건은 통과) */
export function IsEventOnDate(ev: ShopEventDef, ms: number): boolean {
  if (ev.enabled === false) {
    return false;
  }
  const key = LocalDateKey(ms);
  if (ev.date && ev.date !== key) {
    return false;
  }
  if (ev.startDate && key < ev.startDate) {
    return false;
  }
  if (ev.endDate && key > ev.endDate) {
    return false;
  }
  if (ev.weekdays && !ev.weekdays.includes(new Date(ms).getDay())) {
    return false;
  }
  return true;
}

// ── 계산 ──

export type EventPhase = 'active' | 'upcoming' | 'ended';

/** 오늘 일정 한 건의 상태 */
export interface TodayEvent {
  def: ShopEventDef;
  phase: EventPhase;
  start_ms: number; // 오늘 시작 시각(ms)
  end_ms: number;
  remain_sec: number; // 진행 중이면 끝까지 남은 초, 예정이면 시작까지 남은 초, 끝났으면 0
}

/** 상점 하나의 지금 상태 (HUD·마커·판매 단가에 쓴다) */
export interface ShopEventStatus {
  shop: ShopType;
  active: TodayEvent | null; // 지금 진행 중 (여러 개면 배율이 가장 큰 것)
  next: TodayEvent | null; // 오늘 남은 다음 이벤트
  multiplier: number; // 지금 적용되는 단가 배율 (이벤트가 없으면 1)
  forced: boolean; // 디버그로 강제한 상태인지
}

/** 디버그 전용 덮어쓰기 — 개발 서버에서만 main 이 설정한다 */
export interface EventDebugOverride {
  force: Partial<Record<ShopType, number>>; // 상점별 강제 배율 (지정하면 시각과 상관없이 진행 중으로 본다)
  clock_offset_ms: number; // 가상의 현재 시각 = 실제 시각 + 이 값 (이벤트 계산에만 적용)
}

export class EventScheduleService {
  private events: ShopEventDef[] = [];
  private loaded_from = 'none';
  private debug: EventDebugOverride = { force: {}, clock_offset_ms: 0 };

  /** 소스에서 불러와 검증한다. 실패하거나 비어 있으면 fallback 소스(기본 일정)를 쓴다 */
  async Load(source: EventScheduleSource, fallback: EventScheduleSource | null = null): Promise<{ count: number; rejected: number; from: string }> {
    try {
      const r = NormalizeShopEvents(await source.Load());
      if (r.events.length > 0 || !fallback) {
        this.SetEvents(r.events, source.name);
        return { count: r.events.length, rejected: r.rejected, from: source.name };
      }
    } catch (err) {
      console.warn(`[events] '${source.name}' 일정을 불러오지 못했습니다`, err);
    }
    if (!fallback) {
      this.SetEvents([], 'none');
      return { count: 0, rejected: 0, from: 'none' };
    }
    const r = NormalizeShopEvents(await fallback.Load());
    this.SetEvents(r.events, fallback.name);
    return { count: r.events.length, rejected: r.rejected, from: fallback.name };
  }

  /** 검증이 끝난 일정으로 바꾼다 (테스트·관리자 미리보기용) */
  SetEvents(events: ShopEventDef[], from: string = 'manual'): void {
    this.events = events.slice();
    this.loaded_from = from;
  }

  GetEvents(): readonly ShopEventDef[] {
    return this.events;
  }

  GetSourceName(): string {
    return this.loaded_from;
  }

  // ── 디버그 (개발 서버 전용 — 호출하는 쪽이 DEBUG_ENABLED 를 확인한다) ──

  SetDebugForce(shop: ShopType, multiplier: number | null): void {
    if (multiplier && multiplier > 1) {
      this.debug.force[shop] = multiplier;
    } else {
      delete this.debug.force[shop];
    }
  }

  /** 가상의 현재 시각 'HH:MM' (null 이면 실제 시각으로 되돌림) */
  SetDebugClock(time_of_day: string | null, real_now: number): boolean {
    if (time_of_day === null) {
      this.debug.clock_offset_ms = 0;
      return true;
    }
    const min = ParseTimeOfDay(time_of_day);
    if (min < 0) {
      return false;
    }
    const d = new Date(real_now);
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(min / 60), min % 60, 0, 0).getTime();
    this.debug.clock_offset_ms = target - real_now;
    return true;
  }

  GetDebug(): EventDebugOverride {
    return { force: { ...this.debug.force }, clock_offset_ms: this.debug.clock_offset_ms };
  }

  /** 이벤트 계산에 쓰는 현재 시각 (디버그 시각 이동 포함) */
  Now(real_now: number): number {
    return real_now + this.debug.clock_offset_ms;
  }

  /** 오늘(현지) 열리는 일정 — 시작 시각 순서 */
  GetTodayEvents(real_now: number, shop: ShopType | null = null): TodayEvent[] {
    const now = this.Now(real_now);
    const d = new Date(now);
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const out: TodayEvent[] = [];
    for (const def of this.events) {
      if ((shop && def.shopType !== shop) || !IsEventOnDate(def, now)) {
        continue;
      }
      const start_ms = midnight + ParseTimeOfDay(def.startTime) * 60000;
      const end_ms = midnight + ParseTimeOfDay(def.endTime) * 60000;
      const phase: EventPhase = now < start_ms ? 'upcoming' : now < end_ms ? 'active' : 'ended';
      const remain_sec = phase === 'active' ? (end_ms - now) / 1000 : phase === 'upcoming' ? (start_ms - now) / 1000 : 0;
      out.push({ def, phase, start_ms, end_ms, remain_sec });
    }
    return out.sort((a, b) => a.start_ms - b.start_ms);
  }

  GetStatus(shop: ShopType, real_now: number): ShopEventStatus {
    const today = this.GetTodayEvents(real_now, shop);
    const active = today.filter((e) => e.phase === 'active').sort((a, b) => b.def.priceMultiplier - a.def.priceMultiplier)[0] ?? null;
    const next = today.find((e) => e.phase === 'upcoming') ?? null;
    const forced = this.debug.force[shop];
    if (forced) {
      return { shop, active, next, multiplier: forced, forced: true };
    }
    return { shop, active, next, multiplier: active ? active.def.priceMultiplier : 1, forced: false };
  }

  GetMultiplier(shop: ShopType, real_now: number): number {
    return this.GetStatus(shop, real_now).multiplier;
  }
}

/** 남은 시간 표시 'm:ss' 또는 'h시간 m분' */
export function FormatRemain(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s >= 3600) {
    return `${Math.floor(s / 3600)}시간 ${Math.floor((s % 3600) / 60)}분`;
  }
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
