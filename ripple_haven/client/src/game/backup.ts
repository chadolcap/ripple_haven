import type { SaveState } from '../core/types';
import { ITEM_DEFS } from '../data/items';
import { MigrateSave } from './saveSchema';

/**
 * 백업 내보내기 / 불러오기 (문자열 ↔ 세이브). 클립보드·파일 같은 DOM 처리는 UI 쪽에서 한다.
 *
 * 백업 파일 형식
 *   { "app": "ripple_haven", "format": 1, "exported_at": 1764480000000, "save": { ...SaveState } }
 * 세이브 객체만 붙여넣어도 받아준다.
 */

const APP_ID = 'ripple_haven';
const BACKUP_FORMAT = 1;
const MAX_BACKUP_TEXT = 2_000_000; // 2MB 넘는 입력은 거부 (잘못 붙여넣기 방어)

export function ExportBackupText(save: SaveState, now: number): string {
  return JSON.stringify({ app: APP_ID, format: BACKUP_FORMAT, exported_at: now, save }, null, 2);
}

export function BackupFileName(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `ripple_haven_backup_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`;
}

export interface BackupPreview {
  gold: number;
  found: number;
  total: number;
  saved_at: number; // 백업 속 마지막 저장 시각
  exported_at: number | null;
}

export type ParseBackupResult =
  | { ok: true; save: SaveState; preview: BackupPreview }
  | { ok: false; error: string };

export function ParseBackupText(text: string, now: number): ParseBackupResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: '백업 내용이 비어 있어요.' };
  }
  if (trimmed.length > MAX_BACKUP_TEXT) {
    return { ok: false, error: '백업 내용이 너무 커요. 올바른 백업 파일인지 확인해 주세요.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'JSON 형식이 아니에요. 복사한 내용 전체를 붙여넣었는지 확인해 주세요.' };
  }
  let body: unknown = parsed;
  let exported_at: number | null = null;
  if (parsed && typeof parsed === 'object' && (parsed as { app?: unknown }).app !== undefined) {
    const wrap = parsed as { app?: unknown; format?: unknown; exported_at?: unknown; save?: unknown };
    if (wrap.app !== APP_ID) {
      return { ok: false, error: '다른 게임의 백업이에요.' };
    }
    if (typeof wrap.format !== 'number' || wrap.format > BACKUP_FORMAT) {
      return { ok: false, error: '이 버전에서 읽을 수 없는 백업 형식이에요. 게임을 새로고침해 주세요.' };
    }
    body = wrap.save;
    exported_at = typeof wrap.exported_at === 'number' ? wrap.exported_at : null;
  }
  const raw_saved_at = body && typeof body === 'object' ? (body as { last_saved_at?: unknown }).last_saved_at : undefined;
  const save = MigrateSave(body, now);
  if (!save) {
    return { ok: false, error: '물결 위 작은 쉼터의 세이브 데이터가 아니에요.' };
  }
  const found = ITEM_DEFS.filter((i) => save.almanac[i.id]?.discovered).length;
  return {
    ok: true,
    save,
    preview: {
      gold: save.gold,
      found,
      total: ITEM_DEFS.length,
      saved_at: typeof raw_saved_at === 'number' && Number.isFinite(raw_saved_at) ? raw_saved_at : 0,
      exported_at,
    },
  };
}
