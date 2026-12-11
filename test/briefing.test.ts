import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBriefing } from '../src/briefing/index.ts';
import { renderBriefing } from '../src/briefing/render.ts';
import {
  eastmoneyBody,
  hkBody,
  jsonResponse,
  mockFetch,
  sinaOptionInfo,
  sinaRemainder,
  SINA_STOCK_NAME,
} from '../test-support/fixtures.ts';

const NOW = new Date('2026-12-11T09:00:00+08:00');

const BJ_ROWS = [
  {
    SECUCODE: '920097.BJ',
    SECURITY_NAME_ABBR: '泓毅股份',
    APPLY_DATE: '2026-12-09 00:00:00',
    SELECT_LISTING_DATE: '2026-12-14 00:00:00',
  },
  {
    SECUCODE: '920113.BJ',
    SECURITY_NAME_ABBR: '邦泽创科',
    APPLY_DATE: '2026-12-15 00:00:00',
    SELECT_LISTING_DATE: null,
  },
];

const HK_ROWS = [
  { Symbol: '06800', ShortName: '晶存科技', Enddate: '2026/12/15', ListedDate: '2026/12/18' },
  { Symbol: '09999', ShortName: '已结束', Enddate: '2026/12/01', ListedDate: '2026/12/05' },
];

const BOND_ROWS = [
  {
    SECUCODE: '113712.SH',
    SECURITY_NAME_ABBR: '圣晖转债',
    PUBLIC_START_DATE: '2026-11-23 00:00:00',
    LISTING_DATE: '2026-12-14 00:00:00',
  },
];

const REITS_ROWS = [
  {
    SECUCODE: '508606.SH',
    EXPAND_NAME_ABBR: '华夏凯德商业REIT',
    SUBSCRIBE_END_DATE: '2026-12-16 00:00:00',
    LISTING_DATE: null,
  },
];

interface Stubs {
  bj?: () => Response;
  hk?: () => Response;
  bond?: () => Response;
  reits?: () => Response;
  etfRemainder?: () => Response;
  indexInfo?: () => Response;
}

function createFetch(stubs: Stubs = {}) {
  return mockFetch((url) => {
    if (url.includes('eIPOHnd')) return (stubs.hk ?? (() => jsonResponse(hkBody(HK_ROWS))))();
    if (url.includes('getStockName')) return jsonResponse(SINA_STOCK_NAME);
    if (url.includes('getRemainderDay')) {
      return (stubs.etfRemainder ?? (() => jsonResponse(sinaRemainder('2026-12-23', 12))))();
    }
    if (url.includes('getOptionData')) {
      return (stubs.indexInfo ?? (() => jsonResponse(sinaOptionInfo('2026-12-18', 7))))();
    }

    const report = new URL(url).searchParams.get('reportName');
    switch (report) {
      case 'RPT_NEEQ_ISSUEINFO_LIST':
        return (stubs.bj ?? (() => jsonResponse(eastmoneyBody(BJ_ROWS))))();
      case 'RPT_BOND_CB_LIST':
        return (stubs.bond ?? (() => jsonResponse(eastmoneyBody(BOND_ROWS))))();
      case 'RPT_CUSTOM_REITS_APPLY_LIST_MARKET':
        return (stubs.reits ?? (() => jsonResponse(eastmoneyBody(REITS_ROWS))))();
      default:
        throw new Error(`未预期的请求: ${url}`);
    }
  });
}

test('端到端生成简报：事件筛选、优先级、类别与倒序', async () => {
  const briefing = await buildBriefing({ now: NOW, fetchImpl: createFetch() });

  assert.equal(briefing.today, '2026-12-11');
  assert.deepEqual(briefing.failures, []);
  assert.deepEqual(
    briefing.options.map((option) => option.label),
    ['300ETF', '300指数'],
  );
  assert.deepEqual(
    briefing.events.map((event) => [event.kind, event.code, event.date, event.phase]),
    [
      ['bj', '920113.BJ', '2026-12-15', 'apply'],
      ['bj', '920097.BJ', '2026-12-14', 'listed'],
      ['hk', '06800', '2026-12-15', 'apply'],
      ['bond', '113712.SH', '2026-12-14', 'listed'],
      ['reits', '508606.SH', '2026-12-16', 'apply'],
    ],
  );

  const text = renderBriefing(briefing);
  assert.match(text, /\| 北交所 \| 920113\.BJ \| 12\/15申购 \| 邦泽创科 \|/);
  assert.ok(text.indexOf('北交所') < text.indexOf('港股'));
  assert.ok(text.indexOf('港股') < text.indexOf('可转债'));
  assert.ok(text.indexOf('可转债') < text.indexOf('REITs'));
  assert.ok(!text.includes('已结束'));
});

test('单个打新数据源失败时保留其他数据并记录失败', async () => {
  const briefing = await buildBriefing({
    now: NOW,
    fetchImpl: createFetch({ bond: () => jsonResponse({ message: 'boom' }, 500) }),
  });

  assert.deepEqual(briefing.failures, [{ source: '可转债', message: 'HTTP 500' }]);
  assert.equal(briefing.events.some((event) => event.kind === 'bond'), false);
  assert.equal(briefing.events.filter((event) => event.kind === 'bj').length, 2);
  assert.match(renderBriefing(briefing), /## 数据缺失\n\n- 可转债：HTTP 500\n$/);
});

test('两个期权源都失败时仍输出打新数据', async () => {
  const briefing = await buildBriefing({
    now: NOW,
    fetchImpl: createFetch({
      etfRemainder: () => jsonResponse({ error: 'x' }, 502),
      indexInfo: () => jsonResponse({ error: 'x' }, 502),
    }),
  });

  assert.equal(briefing.options.length, 0);
  assert.deepEqual(
    briefing.failures.map((failure) => failure.source),
    ['300ETF期权', '300指数期权'],
  );
  assert.match(renderBriefing(briefing), /\| - \| - \| 无可用数据 \|/);
});

test('上海自然日与 UTC 日期不同时以上海为准', async () => {
  const briefing = await buildBriefing({
    now: new Date('2026-12-10T16:30:00Z'),
    fetchImpl: createFetch(),
  });

  assert.equal(briefing.today, '2026-12-11');
  assert.equal(renderBriefing(briefing).split('\n')[0], '2026/12/11 周五');
});

test('全部数据源失败时不产生伪造事件', async () => {
  const fail = () => jsonResponse({}, 500);
  const briefing = await buildBriefing({
    now: NOW,
    fetchImpl: createFetch({
      bj: fail,
      hk: fail,
      bond: fail,
      reits: fail,
      etfRemainder: fail,
      indexInfo: fail,
    }),
  });

  assert.deepEqual(briefing.events, []);
  assert.deepEqual(briefing.options, []);
  assert.equal(briefing.failures.length, 6);
});
