import type { FetchLike } from '../src/briefing/http.ts';

export interface MockFetch extends FetchLike {
  calls: Array<{ url: string; init?: RequestInit }>;
}

/** 构造可断言的 fetch 替身；未匹配的请求直接抛错，避免测试静默走真实网络。 */
export function mockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): MockFetch {
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return handler(url, init);
  }) as MockFetch;

  fetchImpl.calls = calls;
  return fetchImpl;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function eastmoneyBody(rows: unknown[]): unknown {
  return { version: 'test', result: { pages: 1, data: rows }, success: true };
}

export function hkBody(rows: unknown[]): unknown {
  return { result: '1', errmsg: '', pageinfo: '1-1-1', data: rows };
}

export const SINA_STOCK_NAME = {
  result: {
    status: { code: 0 },
    data: {
      cateList: ['300ETF', '50ETF', '300ETF'],
      contractMonth: ['2026-12', '2026-12', '2027-01'],
    },
  },
};

export function sinaRemainder(expireDay: string, remainderDays: number): unknown {
  return { result: { status: { code: 0 }, data: { expireDay, remainderDays } } };
}

export function sinaOptionInfo(expireDate: string, days: number): unknown {
  return {
    result: {
      status: { code: 0 },
      data: { info: { expire_date: expireDate, days, name: '沪深300指数' } },
    },
  };
}
