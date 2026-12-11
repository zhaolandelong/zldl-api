import { describeError, fetchJson, readPath, UpstreamError, type FetchLike } from '../http.ts';
import { selectEvents, type StagingCandidate } from '../filter.ts';
import type { SourceFailure, StagingEvent, StagingKind } from '../types.ts';
import { fetchEastmoneyRecords } from './eastmoney.ts';

const HK_IPO_URL = 'https://ft.iqdii.com/Ctrl/eIPOHnd/r=c?dataType=obj&pagesize=20&pageindex=1';

interface StagingSource {
  kind: StagingKind;
  label: string;
  load(fetchImpl: FetchLike): Promise<Record<string, unknown>[]>;
  toCandidate(record: Record<string, unknown>): StagingCandidate;
}

const STAGING_SOURCES: readonly StagingSource[] = [
  {
    kind: 'bj',
    label: '北交所',
    load: (fetchImpl) =>
      fetchEastmoneyRecords(fetchImpl, {
        source: '北交所',
        reportName: 'RPT_NEEQ_ISSUEINFO_LIST',
        columns: ['SECUCODE', 'APPLY_DATE', 'SECURITY_NAME_ABBR', 'SELECT_LISTING_DATE', 'SECURITY_CODE'],
        sortColumn: 'APPLY_DATE',
        quoteColumns: ['f14', 'f2~01~SECURITY_CODE'],
        dataSource: 'NEEQSELECT',
      }),
    toCandidate: (record) => ({
      code: record.SECUCODE,
      name: record.SECURITY_NAME_ABBR,
      primary: { date: record.APPLY_DATE, phase: 'apply' },
      fallback: { date: record.SELECT_LISTING_DATE, phase: 'listed' },
    }),
  },
  {
    kind: 'hk',
    label: '港股',
    load: async (fetchImpl) => {
      const payload = await fetchJson(fetchImpl, HK_IPO_URL, {
        source: '港股',
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'meth=GETIPOLIST',
      });

      const status = readPath(payload, ['result']);
      if (status !== '1') {
        const message = readPath(payload, ['errmsg']);
        throw new UpstreamError('港股', typeof message === 'string' && message ? message : '上游返回失败');
      }

      const records = readPath(payload, ['data']);
      if (!Array.isArray(records)) throw new UpstreamError('港股', '响应缺少 data 数组');

      return records.filter(
        (record): record is Record<string, unknown> =>
          typeof record === 'object' && record !== null && !Array.isArray(record),
      );
    },
    toCandidate: (record) => ({
      code: record.Symbol,
      name: record.ShortName,
      primary: { date: record.Enddate, phase: 'apply' },
      fallback: { date: record.ListedDate, phase: 'listed' },
    }),
  },
  {
    kind: 'bond',
    label: '可转债',
    load: (fetchImpl) =>
      fetchEastmoneyRecords(fetchImpl, {
        source: '可转债',
        reportName: 'RPT_BOND_CB_LIST',
        columns: [
          'PUBLIC_START_DATE',
          'SECUCODE',
          'SECURITY_NAME_ABBR',
          'LISTING_DATE',
          'CONVERT_STOCK_CODE',
          'CONVERT_STOCK_PRICE',
          'SECURITY_CODE',
          'TRANSFER_PRICE',
          'TRANSFER_VALUE',
          'CURRENT_BOND_PRICE',
          'TRANSFER_PREMIUM_RATIO',
          'RESALE_TRIG_PRICE',
          'PBV_RATIO',
        ],
        sortColumn: 'PUBLIC_START_DATE',
        quoteColumns: ['f2~01~CONVERT_STOCK_CODE~CONVERT_STOCK_PRICE'],
        dataSource: 'WEB',
      }),
    toCandidate: (record) => ({
      code: record.SECUCODE,
      name: record.SECURITY_NAME_ABBR,
      primary: { date: record.PUBLIC_START_DATE, phase: 'apply' },
      fallback: { date: record.LISTING_DATE, phase: 'listed' },
    }),
  },
  {
    kind: 'reits',
    label: 'REITs',
    load: (fetchImpl) =>
      fetchEastmoneyRecords(fetchImpl, {
        source: 'REITs',
        reportName: 'RPT_CUSTOM_REITS_APPLY_LIST_MARKET',
        columns: [
          'SECUCODE',
          'SUBSCRIBE_END_DATE',
          'EXPAND_NAME_ABBR',
          'LISTING_DATE',
          'SUBSCRIBE_START_DATE',
          'SECURITY_CODE',
          'LTD_SECURITY_NAME',
          'SUBSCRIBE_DATE',
          'APPLY_CODE',
        ],
        sortColumn: 'SUBSCRIBE_START_DATE',
        quoteColumns: [
          'f14~09~SECURITY_CODE~LTD_SECURITY_NAME',
          'f2~09~SECURITY_CODE~f2',
          'NEW_DISCOUNT_RATIO~09~SECURITY_CODE',
          'NEW_CHANGE_RATE~09~SECURITY_CODE',
          'NEW_DIVIDEND_RATE_TTM~09~SECURITY_CODE',
        ],
        dataSource: 'WEB',
      }),
    toCandidate: (record) => ({
      code: record.SECUCODE,
      name: record.EXPAND_NAME_ABBR,
      primary: { date: record.SUBSCRIBE_END_DATE, phase: 'apply' },
      fallback: { date: record.LISTING_DATE, phase: 'listed' },
    }),
  },
];

const KIND_ORDER: readonly StagingKind[] = ['bj', 'hk', 'bond', 'reits'];

export interface StagingResult {
  events: StagingEvent[];
  failures: SourceFailure[];
}

/** 四类打新数据相互独立，单个数据源失败只记录失败，不影响其他类别。 */
export async function fetchStaging(fetchImpl: FetchLike, today: string): Promise<StagingResult> {
  const perSource = await Promise.all(
    STAGING_SOURCES.map(async (source) => {
      try {
        const records = await source.load(fetchImpl);
        const events = selectEvents(source.kind, records.map(source.toCandidate), today);
        return { kind: source.kind, events, failures: [] as SourceFailure[] };
      } catch (error) {
        return {
          kind: source.kind,
          events: [] as StagingEvent[],
          failures: [{ source: source.label, message: describeError(error) }],
        };
      }
    }),
  );

  const events = KIND_ORDER.flatMap(
    (kind) => perSource.find((result) => result.kind === kind)?.events ?? [],
  );
  const failures = perSource.flatMap((result) => result.failures);

  return { events, failures };
}
