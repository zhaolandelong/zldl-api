import { parseCalendarDate } from './dates.ts';
import type { EventPhase, StagingEvent, StagingKind } from './types.ts';

export interface StagingCandidate {
  code: unknown;
  name: unknown;
  primary: { date: unknown; phase: EventPhase };
  fallback: { date: unknown; phase: EventPhase };
}

function readText(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }

  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

/**
 * 同一条记录优先用申购/截止事件；该日期缺失或已过去时改用上市事件。
 * 两个日期都不在今天及以后则丢弃。保留上游相对顺序后整体倒序，与旧简报一致。
 */
export function selectEvents(
  kind: StagingKind,
  candidates: readonly StagingCandidate[],
  today: string,
): StagingEvent[] {
  const events: StagingEvent[] = [];

  for (const candidate of candidates) {
    const code = readText(candidate.code);
    const name = readText(candidate.name);
    if (code === null || name === null) continue;

    const primaryDate = parseCalendarDate(candidate.primary.date);
    const fallbackDate = parseCalendarDate(candidate.fallback.date);

    if (primaryDate !== null && primaryDate >= today) {
      events.push({ kind, code, name, date: primaryDate, phase: candidate.primary.phase });
      continue;
    }

    if (fallbackDate !== null && fallbackDate >= today) {
      events.push({ kind, code, name, date: fallbackDate, phase: candidate.fallback.phase });
    }
  }

  return events.reverse();
}
