export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface FetchJsonOptions {
  /** 失败时展示的数据源名称。 */
  source: string;
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;

export class UpstreamError extends Error {
  readonly source: string;

  constructor(source: string, message: string) {
    super(message);
    this.name = 'UpstreamError';
    this.source = source;
  }
}

export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * 取 JSON 响应。上游通常直接返回 JSON；若返回 JSONP 外壳，只当作文本剥掉外层再解析，
 * 不执行任何脚本。
 */
export async function fetchJson(
  fetchImpl: FetchLike,
  url: string,
  options: FetchJsonOptions,
): Promise<unknown> {
  const { source } = options;
  let response: Response;

  try {
    response = await fetchImpl(url, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    throw new UpstreamError(source, `请求失败：${describeError(error)}`);
  }

  if (!response.ok) {
    throw new UpstreamError(source, `HTTP ${response.status}`);
  }

  const text = await response.text();

  try {
    return JSON.parse(stripJsonp(text));
  } catch {
    throw new UpstreamError(source, '响应不是有效 JSON');
  }
}

function stripJsonp(text: string): string {
  const trimmed = text.trim();
  const match = /^[A-Za-z_$][\w$.]*\s*\(\s*([\s\S]*?)\s*\)\s*;?$/.exec(trimmed);

  return match?.[1] ?? trimmed;
}

/** 按路径读取嵌套字段，任一层缺失或类型不符返回 undefined。 */
export function readPath(value: unknown, path: readonly string[]): unknown {
  let current = value;

  for (const key of path) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = (current as Record<string, unknown>)[key];
  }

  return current;
}
