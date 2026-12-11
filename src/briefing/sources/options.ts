import {
  describeError,
  fetchJson,
  readPath,
  UpstreamError,
  type FetchLike,
} from '../http.ts';
import { addMonths, monthOf, parseCalendarDate } from '../dates.ts';
import type { OptionExpiry, SourceFailure } from '../types.ts';

const SINA_OPENAPI = 'https://stock.finance.sina.com.cn/futures/api/openapi.php';

/**
 * 300 指数期权当前月已到期（剩余天数不大于 0）时最多再查下一个月，
 * 与旧实现的单次加一月回退等价，但天然有界。
 */
const MAX_MONTH_LOOKAHEAD = 2;

const MONTH_PATTERN = /^\d{4}-\d{2}$/;

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

/** 旧实现取合约月份列表第 2 项；该项已过期时改用最近一个未过期月份。 */
function pickEtfMonth(months: readonly unknown[], today: string): string | null {
  const valid = months.filter((month): month is string => typeof month === 'string' && MONTH_PATTERN.test(month));
  const currentMonth = monthOf(today);
  const preferred = valid[1] ?? valid[0];

  if (preferred !== undefined && preferred >= currentMonth) return preferred;
  return valid.find((month) => month >= currentMonth) ?? null;
}

async function fetch300Etf(fetchImpl: FetchLike, today: string): Promise<OptionExpiry> {
  const source = '300ETF期权';
  const stockName = await fetchJson(
    fetchImpl,
    `${SINA_OPENAPI}/StockOptionService.getStockName?cate=300ETF&dpc=1`,
    { source },
  );

  const months = readPath(stockName, ['result', 'data', 'contractMonth']);
  if (!Array.isArray(months)) throw new UpstreamError(source, '响应缺少合约月份列表');

  const month = pickEtfMonth(months, today);
  if (month === null) throw new UpstreamError(source, '合约月份列表为空或全部已过期');

  const remainder = await fetchJson(
    fetchImpl,
    `${SINA_OPENAPI}/StockOptionService.getRemainderDay?cate=300ETF&dpc=1&date=${encodeURIComponent(month)}`,
    { source },
  );

  const expireDate = parseCalendarDate(readPath(remainder, ['result', 'data', 'expireDay']));
  const remainderDays = readNumber(readPath(remainder, ['result', 'data', 'remainderDays']));

  if (expireDate === null || remainderDays === null) {
    throw new UpstreamError(source, '响应缺少到期日或剩余天数');
  }

  return { label: '300ETF', expireDate, remainderDays };
}

async function fetch300Index(fetchImpl: FetchLike, today: string): Promise<OptionExpiry> {
  const source = '300指数期权';
  const currentMonth = monthOf(today);
  const attempted: string[] = [];

  for (let offset = 0; offset < MAX_MONTH_LOOKAHEAD; offset += 1) {
    const month = addMonths(currentMonth, offset);
    const pinzhong = `io${month.slice(2, 4)}${month.slice(5, 7)}`;
    attempted.push(pinzhong);

    const payload = await fetchJson(
      fetchImpl,
      `${SINA_OPENAPI}/OptionService.getOptionData?type=futures&product=io&exchange=cffex&pinzhong=${pinzhong}`,
      { source },
    );

    const expireDate = parseCalendarDate(readPath(payload, ['result', 'data', 'info', 'expire_date']));
    const days = readNumber(readPath(payload, ['result', 'data', 'info', 'days']));

    if (expireDate !== null && days !== null && days > 0) {
      return { label: '300指数', expireDate, remainderDays: days };
    }
  }

  throw new UpstreamError(source, `合约 ${attempted.join('、')} 均无剩余天数大于 0 的数据`);
}

export interface OptionsResult {
  options: OptionExpiry[];
  failures: SourceFailure[];
}

/** 两个期权数据源互不依赖，单个失败只记录失败。 */
export async function fetchOptionExpiries(fetchImpl: FetchLike, today: string): Promise<OptionsResult> {
  const [etf, index] = await Promise.all([
    fetch300Etf(fetchImpl, today).then(
      (option) => ({ option, failure: null as SourceFailure | null }),
      (error: unknown) => ({ option: null, failure: { source: '300ETF期权', message: describeError(error) } }),
    ),
    fetch300Index(fetchImpl, today).then(
      (option) => ({ option, failure: null as SourceFailure | null }),
      (error: unknown) => ({ option: null, failure: { source: '300指数期权', message: describeError(error) } }),
    ),
  ]);

  const options = [etf.option, index.option].filter((option): option is OptionExpiry => option !== null);
  const failures = [etf.failure, index.failure].filter(
    (failure): failure is SourceFailure => failure !== null,
  );

  return { options, failures };
}
