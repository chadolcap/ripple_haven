import { GAME_CONFIG } from '../config/gameConfig';
import type { SaveState } from '../core/types';
import { CreateDefaultSave, MigrateSave } from './saveSchema';

/**
 * LocalStorage 입출력 전담 (세이브 구조·마이그레이션은 saveSchema.ts)
 * - 어떤 실패에도 예외를 밖으로 던지지 않고 상태 코드로 알린다 → 앱이 멈추지 않고 폴백으로 계속 진행
 * - 슬롯: 본 세이브 / 자동 백업(초기화·복원 직전, 주기적) / 손상 원본 보관
 */

export { CreateDefaultSave } from './saveSchema';

const KEY = GAME_CONFIG.save.key;
const BACKUP_KEY = GAME_CONFIG.save.backup_key;
const CORRUPT_KEY = GAME_CONFIG.save.corrupt_key;

/**
 * 로드 결과
 * - new                 : 세이브 없음 (첫 실행)
 * - loaded              : 정상 로드
 * - recovered           : 본 세이브를 읽지 못해 자동 백업에서 복구 (원본은 손상 보관 슬롯으로)
 * - reset_corrupt       : 본 세이브·백업 모두 읽지 못해 새로 시작 (원본은 손상 보관 슬롯으로)
 * - storage_unavailable : LocalStorage 자체를 쓸 수 없음 (사생활 보호 모드 등) → 메모리에서만 진행
 */
export type LoadStatus = 'new' | 'loaded' | 'recovered' | 'reset_corrupt' | 'storage_unavailable';

export interface LoadResult {
  save: SaveState;
  status: LoadStatus;
}

/** 저장 결과: ok / quota(용량 초과) / unavailable(저장소 사용 불가) / error(기타) */
export type WriteStatus = 'ok' | 'quota' | 'unavailable' | 'error';

export interface AutoBackupInfo {
  saved_at: number;
  reason: string; // 'reset' | 'restore' | 'periodic' | 'recover'
  gold: number;
}

interface AutoBackupSlot extends AutoBackupInfo {
  data: string; // 세이브 JSON
}

function IsQuotaError(err: unknown): boolean {
  if (!(err instanceof DOMException)) {
    return false;
  }
  return err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014;
}

function SafeGet(key: string): { ok: true; value: string | null } | { ok: false } {
  try {
    return { ok: true, value: localStorage.getItem(key) };
  } catch {
    return { ok: false };
  }
}

function SafeSet(key: string, value: string): WriteStatus {
  try {
    localStorage.setItem(key, value);
    return 'ok';
  } catch (err) {
    if (IsQuotaError(err)) {
      return 'quota';
    }
    return err instanceof DOMException && err.name === 'SecurityError' ? 'unavailable' : 'error';
  }
}

function SafeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 무시 (사용 불가 저장소)
  }
}

/** JSON 문자열 → 세이브 (파싱 실패·형식 불일치면 null) */
function ParseSaveText(text: string, now: number): SaveState | null {
  try {
    return MigrateSave(JSON.parse(text), now);
  } catch {
    return null;
  }
}

/** 읽지 못한 원본을 따로 보관 (용량이 부족하면 포기 — 본 세이브 쓰기가 더 중요) */
function QuarantineCorrupt(text: string, now: number): void {
  SafeSet(CORRUPT_KEY, JSON.stringify({ saved_at: now, data: text }));
}

export function LoadSave(now: number): LoadResult {
  const got = SafeGet(KEY);
  if (!got.ok) {
    console.warn('[save] LocalStorage 를 사용할 수 없어 저장 없이 진행합니다.');
    return { save: CreateDefaultSave(now), status: 'storage_unavailable' };
  }
  if (!got.value) {
    return { save: CreateDefaultSave(now), status: 'new' };
  }
  const save = ParseSaveText(got.value, now);
  if (save) {
    return { save, status: 'loaded' };
  }
  console.warn('[save] 세이브를 읽지 못했습니다. 원본을 보관하고 복구를 시도합니다.');
  QuarantineCorrupt(got.value, now);
  const backup = ReadAutoBackup(now);
  if (backup) {
    return { save: backup, status: 'recovered' };
  }
  return { save: CreateDefaultSave(now), status: 'reset_corrupt' };
}

/**
 * 세이브 기록. 용량 초과면 보관 중인 손상 원본을 지우고 한 번 더 시도한다.
 * last_saved_at 은 실패해도 메모리에서는 갱신한다 — 세션 안에서 "마지막으로 확인한 시각" 역할을 하므로,
 * 되돌리면 저장소를 쓸 수 없는 환경에서 탭 복귀 때마다 같은 시간이 오프라인 보상으로 중복 계산된다.
 */
export function WriteSave(save: SaveState, now: number): WriteStatus {
  save.last_saved_at = now;
  const text = JSON.stringify(save);
  let status = SafeSet(KEY, text);
  if (status === 'quota') {
    SafeRemove(CORRUPT_KEY);
    status = SafeSet(KEY, text);
  }
  if (status !== 'ok') {
    console.warn(`[save] 저장 실패 (${status})`);
  }
  return status;
}

export function ClearSave(): void {
  SafeRemove(KEY);
}

// ── 자동 백업 슬롯 ──

export function WriteAutoBackup(save: SaveState, now: number, reason: AutoBackupInfo['reason']): WriteStatus {
  const slot: AutoBackupSlot = { saved_at: now, reason, gold: Math.floor(save.gold), data: JSON.stringify(save) };
  return SafeSet(BACKUP_KEY, JSON.stringify(slot));
}

function ReadAutoBackupSlot(): AutoBackupSlot | null {
  const got = SafeGet(BACKUP_KEY);
  if (!got.ok || !got.value) {
    return null;
  }
  try {
    const slot = JSON.parse(got.value) as Partial<AutoBackupSlot>;
    return typeof slot.data === 'string' ? (slot as AutoBackupSlot) : null;
  } catch {
    return null;
  }
}

export function GetAutoBackupInfo(): AutoBackupInfo | null {
  const slot = ReadAutoBackupSlot();
  return slot ? { saved_at: Number(slot.saved_at) || 0, reason: String(slot.reason ?? ''), gold: Number(slot.gold) || 0 } : null;
}

/** 자동 백업 슬롯의 세이브 (읽지 못하면 null) */
export function ReadAutoBackup(now: number): SaveState | null {
  const slot = ReadAutoBackupSlot();
  return slot ? ParseSaveText(slot.data, now) : null;
}

/** 손상되어 보관된 원본 (백업 화면에서 내려받기용) */
export function ReadCorruptOriginal(): string | null {
  const got = SafeGet(CORRUPT_KEY);
  return got.ok ? got.value : null;
}
