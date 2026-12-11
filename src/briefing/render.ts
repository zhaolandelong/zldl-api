import { formatMonthDay, formatTitleDate, weekdayLabel } from './dates.ts';
import type { Briefing, StagingKind } from './types.ts';

export const KIND_LABELS: Record<StagingKind, string> = {
  bj: '北交所',
  hk: '港股',
  bond: '可转债',
  reits: 'REITs',
};

function cell(value: string): string {
  return value.replaceAll('|', '／');
}

export function renderBriefing(briefing: Briefing): string {
  const lines: string[] = [];

  lines.push(`${formatTitleDate(briefing.today)} ${weekdayLabel(briefing.today)}`);
  lines.push('');
  lines.push('## 期权到期日');
  lines.push('');
  lines.push('| 期权 | 到期日 | 剩余天数 |');
  lines.push('| --- | --- | --- |');

  if (briefing.options.length === 0) {
    lines.push('| - | - | 无可用数据 |');
  }

  for (const option of briefing.options) {
    lines.push(`| ${cell(option.label)} | ${formatMonthDay(option.expireDate)} | ${option.remainderDays} |`);
  }

  lines.push('');
  lines.push('## 打新信息');
  lines.push('');
  lines.push('| 类型 | 代码 | 申购/上市日 | 名称 |');
  lines.push('| --- | --- | --- | --- |');

  if (briefing.events.length === 0) {
    lines.push('| - | - | - | 今日及以后无打新信息 |');
  }

  for (const event of briefing.events) {
    const phase = event.phase === 'apply' ? '申购' : '上市';
    lines.push(
      `| ${KIND_LABELS[event.kind]} | ${cell(event.code)} | ${formatMonthDay(event.date)}${phase} | ${cell(event.name)} |`,
    );
  }

  if (briefing.failures.length > 0) {
    lines.push('');
    lines.push('## 数据缺失');
    lines.push('');
    for (const failure of briefing.failures) {
      lines.push(`- ${failure.source}：${failure.message}`);
    }
  }

  return `${lines.join('\n')}\n`;
}
