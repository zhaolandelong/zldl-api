import test from 'node:test';
import assert from 'node:assert/strict';
import { selectEvents, type StagingCandidate } from '../src/briefing/filter.ts';

const TODAY = '2026-12-11';

function candidate(overrides: Partial<StagingCandidate> = {}): StagingCandidate {
  return {
    code: '920097.BJ',
    name: '泓毅股份',
    primary: { date: '2026-12-11 00:00:00', phase: 'apply' },
    fallback: { date: '2026-12-14 00:00:00', phase: 'listed' },
    ...overrides,
  };
}

test('今天及以后保留，昨天丢弃', () => {
  const events = selectEvents(
    'bj',
    [
      candidate({ code: 'A', primary: { date: '2026-12-12 00:00:00', phase: 'apply' } }),
      candidate({ code: 'B', primary: { date: '2026-12-11 00:00:00', phase: 'apply' } }),
      candidate({
        code: 'C',
        primary: { date: '2026-12-10 00:00:00', phase: 'apply' },
        fallback: { date: '2026-12-10 00:00:00', phase: 'listed' },
      }),
    ],
    TODAY,
  );

  assert.deepEqual(
    events.map((event) => event.code),
    ['B', 'A'],
  );
});

test('优先申购；申购已过去时改用上市', () => {
  const [event] = selectEvents(
    'bj',
    [
      candidate({
        primary: { date: '2026-12-09 00:00:00', phase: 'apply' },
        fallback: { date: '2026-12-14 00:00:00', phase: 'listed' },
      }),
    ],
    TODAY,
  );

  assert.equal(event?.date, '2026-12-14');
  assert.equal(event?.phase, 'listed');
});

test('主事件在未来时不因上市日期更晚而改变选择', () => {
  const [event] = selectEvents(
    'bj',
    [
      candidate({
        primary: { date: '2026-12-12 00:00:00', phase: 'apply' },
        fallback: { date: '2026-12-20 00:00:00', phase: 'listed' },
      }),
    ],
    TODAY,
  );

  assert.equal(event?.date, '2026-12-12');
  assert.equal(event?.phase, 'apply');
});

test('无效或缺失日期不算事件', () => {
  const events = selectEvents(
    'bj',
    [
      candidate({
        code: 'X',
        primary: { date: null, phase: 'apply' },
        fallback: { date: 'N/A', phase: 'listed' },
      }),
      candidate({ code: '', name: '无代码' }),
      candidate({ code: 'Y', name: '' }),
    ],
    TODAY,
  );

  assert.deepEqual(events, []);
});

test('结果按上游顺序倒序', () => {
  const rows = ['A', 'B', 'C'].map((code) =>
    candidate({ code, primary: { date: '2026-12-12 00:00:00', phase: 'apply' } }),
  );

  assert.deepEqual(
    selectEvents('bj', rows, TODAY).map((event) => event.code),
    ['C', 'B', 'A'],
  );
});

test('数字代码转为字符串', () => {
  const [event] = selectEvents(
    'hk',
    [candidate({ code: 6800, name: '晶存科技', primary: { date: '2026/12/15', phase: 'apply' } })],
    TODAY,
  );

  assert.equal(event?.code, '6800');
});
