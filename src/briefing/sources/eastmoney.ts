import { fetchJson, readPath, UpstreamError, type FetchLike } from '../http.ts';

const DATACENTER_URL = 'https://datacenter-web.eastmoney.com/api/data/v1/get';

export interface EastmoneyQuery {
  /** 失败时展示的数据源名称。 */
  source: string;
  reportName: string;
  columns: readonly string[];
  sortColumn: string;
  quoteColumns?: readonly string[];
  dataSource: 'WEB' | 'NEEQSELECT';
  pageSize?: number;
}

export async function fetchEastmoneyRecords(
  fetchImpl: FetchLike,
  query: EastmoneyQuery,
): Promise<Record<string, unknown>[]> {
  const url = new URL(DATACENTER_URL);
  url.searchParams.set('pageNumber', '1');
  url.searchParams.set('pageSize', String(query.pageSize ?? 20));
  url.searchParams.set('sortTypes', '-1');
  url.searchParams.set('columns', query.columns.join(','));
  url.searchParams.set('client', 'WEB');
  url.searchParams.set('source', query.dataSource);
  url.searchParams.set('sortColumns', query.sortColumn);
  url.searchParams.set('reportName', query.reportName);
  if (query.quoteColumns) url.searchParams.set('quoteColumns', query.quoteColumns.join(','));

  const payload = await fetchJson(fetchImpl, url.toString(), { source: query.source });
  const records = readPath(payload, ['result', 'data']);

  if (!Array.isArray(records)) {
    throw new UpstreamError(query.source, '响应缺少 result.data 数组');
  }

  return records.filter(
    (record): record is Record<string, unknown> =>
      typeof record === 'object' && record !== null && !Array.isArray(record),
  );
}
