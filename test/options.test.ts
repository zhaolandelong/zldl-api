import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchOptionExpiries } from '../src/briefing/sources/options.ts';
import {
  jsonResponse,
  mockFetch,
  sinaOptionInfo,
  sinaRemainder,
} from '../test-support/fixtures.ts';

const TODAY = '2026-12-11';

interface SinaStubs {
  months?: string[] | null;
  remainder?: (month: string) => Response;
  optionData?: (pinzhong: string) => Response;
}

function createSinaFetch(stubs: SinaStubs = {}) {
  return mockFetch((url) => {
    if (url.includes('getStockName')) {
      if (stubs.months === null) return jsonResponse({ result: { data: {} } });
      return jsonResponse({
        result: { data: { contractMonth: stubs.months ?? ['2026-12', '2026-12', '2027-01'] } },
      });
    }

    if (url.includes('getRemainderDay')) {
      const month = new URL(url).searchParams.get('date') ?? '';
      return stubs.remainder?.(month) ?? jsonResponse(sinaRemainder('2026-12-23', 12));
    }

    if (url.includes('getOptionData')) {
      const pinzhong = new URL(url).searchParams.get('pinzhong') ?? '';
      return stubs.optionData?.(pinzhong) ?? jsonResponse(sinaOptionInfo('2026-12-18', 7));
    }

    throw new Error(`未预期的请求: ${url}`);
  });
}

function optionDataCalls(fetchImpl: ReturnType<typeof mockFetch>): string[] {
  return fetchImpl.calls
    .filter((call) => call.url.includes('getOptionData'))
    .map((call) => new URL(call.url).searchParams.get('pinzhong') ?? '');
}

test('300ETF 取合约月份列表第 2 项并查询剩余天数', async () => {
  const fetchImpl = createSinaFetch({
    months: ['2027-03', '2026-12', '2027-01'],
  });

  const result = await fetchOptionExpiries(fetchImpl, TODAY);
  const etf = result.options.find((option) => option.label === '300ETF');

  assert.deepEqual(result.failures, []);
  assert.deepEqual(etf, { label: '300ETF', expireDate: '2026-12-23', remainderDays: 12 });
});

test('300ETF 列表第 2 项已过期时改用最近的未过期月份', async () => {
  let requestedMonth = '';
  const fetchImpl = createSinaFetch({
    months: ['2026-10', '2026-10', '2027-01'],
    remainder: (month) => {
      requestedMonth = month;
      return jsonResponse(sinaRemainder('2027-01-27', 47));
    },
  });

  const result = await fetchOptionExpiries(fetchImpl, TODAY);

  assert.equal(requestedMonth, '2027-01');
  assert.equal(result.options.find((option) => option.label === '300ETF')?.expireDate, '2027-01-27');
});

test('300 指数当月有剩余天数时不再回退', async () => {
  const fetchImpl = createSinaFetch({
    optionData: () => jsonResponse(sinaOptionInfo('2026-12-18', 7)),
  });

  const result = await fetchOptionExpiries(fetchImpl, TODAY);

  assert.deepEqual(optionDataCalls(fetchImpl), ['io2612']);
  assert.deepEqual(result.options.find((option) => option.label === '300指数'), {
    label: '300指数',
    expireDate: '2026-12-18',
    remainderDays: 7,
  });
});

test('300 指数当月已到期时最多回退到下一月', async () => {
  const fetchImpl = createSinaFetch({
    optionData: (pinzhong) =>
      jsonResponse(
        pinzhong === 'io2612' ? sinaOptionInfo('2026-12-18', 0) : sinaOptionInfo('2027-01-15', 35),
      ),
  });

  const result = await fetchOptionExpiries(fetchImpl, TODAY);

  assert.deepEqual(optionDataCalls(fetchImpl), ['io2612', 'io2701']);
  assert.equal(result.options.find((option) => option.label === '300指数')?.expireDate, '2027-01-15');
});

test('300 指数连续两个月无效时报数据源失败，回退有界', async () => {
  const fetchImpl = createSinaFetch({
    optionData: () => jsonResponse(sinaOptionInfo('2027-01-15', 0)),
  });

  const result = await fetchOptionExpiries(fetchImpl, TODAY);

  assert.deepEqual(result.failures, [
    { source: '300指数期权', message: '合约 io2612、io2701 均无剩余天数大于 0 的数据' },
  ]);
  assert.deepEqual(optionDataCalls(fetchImpl), ['io2612', 'io2701']);
  assert.equal(result.options.length, 1);
  assert.equal(result.options[0]?.label, '300ETF');
});

test('单个期权数据源失败不影响另一个', async () => {
  const fetchImpl = mockFetch((url) => {
    if (url.includes('getStockName')) return jsonResponse({}, 503);
    return jsonResponse(sinaOptionInfo('2026-12-18', 7));
  });

  const result = await fetchOptionExpiries(fetchImpl, TODAY);

  assert.deepEqual(result.failures, [{ source: '300ETF期权', message: 'HTTP 503' }]);
  assert.deepEqual(result.options, [
    { label: '300指数', expireDate: '2026-12-18', remainderDays: 7 },
  ]);
});

test('缺少合约月份列表时报失败', async () => {
  const fetchImpl = createSinaFetch({ months: null });

  const result = await fetchOptionExpiries(fetchImpl, TODAY);

  assert.match(result.failures[0]?.message ?? '', /合约月份列表/);
});
