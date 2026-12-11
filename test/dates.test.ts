import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, parseCalendarDate, shanghaiDate, weekdayLabel } from '../src/briefing/dates.ts';

test('shanghaiDate 按 Asia/Shanghai 取自然日', () => {
  assert.equal(shanghaiDate(new Date('2026-12-10T16:30:00Z')), '2026-12-11');
  assert.equal(shanghaiDate(new Date('2026-12-10T15:59:59Z')), '2026-12-10');
  assert.equal(shanghaiDate(new Date('2026-12-11T00:30:00+08:00')), '2026-12-11');
});

test('parseCalendarDate 兼容上游日期格式并拒绝无效日期', () => {
  assert.equal(parseCalendarDate('2026-12-09 00:00:00'), '2026-12-09');
  assert.equal(parseCalendarDate('2026/12/18'), '2026-12-18');
  assert.equal(parseCalendarDate(' 2026-12-18 '), '2026-12-18');
  assert.equal(parseCalendarDate('2026-02-30'), null);
  assert.equal(parseCalendarDate('2026/13/01'), null);
  assert.equal(parseCalendarDate(''), null);
  assert.equal(parseCalendarDate('N/A'), null);
  assert.equal(parseCalendarDate(null), null);
  assert.equal(parseCalendarDate(undefined), null);
});

test('addMonths 跨年正确处理', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-07', 5), '2026-12');
});

test('weekdayLabel 返回中文星期', () => {
  assert.equal(weekdayLabel('2026-12-11'), '周五');
  assert.equal(weekdayLabel('2026-12-13'), '周日');
});
