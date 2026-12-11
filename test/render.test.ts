import test from 'node:test';
import assert from 'node:assert/strict';
import { renderBriefing } from '../src/briefing/render.ts';
import type { Briefing } from '../src/briefing/types.ts';

test('渲染日期标题、期权表与打新表，顺序固定', () => {
  const briefing: Briefing = {
    today: '2026-12-11',
    options: [
      { label: '300ETF', expireDate: '2026-12-23', remainderDays: 12 },
      { label: '300指数', expireDate: '2026-12-18', remainderDays: 7 },
    ],
    events: [
      { kind: 'bj', code: '920097', name: '泓毅股份', date: '2026-12-14', phase: 'listed' },
      { kind: 'hk', code: '06800', name: '晶存科技', date: '2026-12-15', phase: 'apply' },
      { kind: 'bond', code: '113712.SH', name: '圣晖转债', date: '2026-12-14', phase: 'apply' },
    ],
    failures: [],
  };

  assert.equal(
    renderBriefing(briefing),
    [
      '2026/12/11 周五',
      '',
      '## 期权到期日',
      '',
      '| 期权 | 到期日 | 剩余天数 |',
      '| --- | --- | --- |',
      '| 300ETF | 12/23 | 12 |',
      '| 300指数 | 12/18 | 7 |',
      '',
      '## 打新信息',
      '',
      '| 类型 | 代码 | 申购/上市日 | 名称 |',
      '| --- | --- | --- | --- |',
      '| 北交所 | 920097 | 12/14上市 | 泓毅股份 |',
      '| 港股 | 06800 | 12/15申购 | 晶存科技 |',
      '| 可转债 | 113712.SH | 12/14申购 | 圣晖转债 |',
      '',
    ].join('\n'),
  );
});

test('无数据时仍输出两张表并给出提示', () => {
  const text = renderBriefing({
    today: '2026-12-12',
    options: [],
    events: [],
    failures: [],
  });

  assert.match(text, /^2026\/12\/12 周六\n/);
  assert.match(text, /\| 期权 \| 到期日 \| 剩余天数 \|\n\| --- \| --- \| --- \|\n\| - \| - \| 无可用数据 \|/);
  assert.match(text, /\| 类型 \| 代码 \| 申购\/上市日 \| 名称 \|\n\| --- \| --- \| --- \| --- \|\n\| - \| - \| - \| 今日及以后无打新信息 \|/);
});

test('失败信息单列，且不伪装成成功数据', () => {
  const text = renderBriefing({
    today: '2026-12-12',
    options: [{ label: '300ETF', expireDate: '2026-12-23', remainderDays: 11 }],
    events: [],
    failures: [{ source: '可转债', message: 'HTTP 503' }],
  });

  assert.match(text, /## 数据缺失\n\n- 可转债：HTTP 503\n$/);
});

test('表格单元格中的竖线被替换，避免破坏表格', () => {
  const text = renderBriefing({
    today: '2026-12-12',
    options: [],
    events: [{ kind: 'reits', code: '508606', name: '华夏|凯德', date: '2026-12-15', phase: 'apply' }],
    failures: [],
  });

  assert.match(text, /\| REITs \| 508606 \| 12\/15申购 \| 华夏／凯德 \|/);
});
