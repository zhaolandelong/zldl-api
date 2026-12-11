import { shanghaiDate } from './dates.ts';
import type { FetchLike } from './http.ts';
import { fetchOptionExpiries } from './sources/options.ts';
import { fetchStaging } from './sources/staging.ts';
import type { Briefing } from './types.ts';

export interface BuildBriefingOptions {
  /** 注入固定时间，便于测试时间边界。 */
  now?: Date;
  /** 注入请求实现，便于测试上游分支。 */
  fetchImpl?: FetchLike;
}

/** 生成简报数据。一次运行只取一个上海自然日作为基准。 */
export async function buildBriefing(options: BuildBriefingOptions = {}): Promise<Briefing> {
  const today = shanghaiDate(options.now ?? new Date());
  const fetchImpl = options.fetchImpl ?? fetch;

  const [optionResult, staging] = await Promise.all([
    fetchOptionExpiries(fetchImpl, today),
    fetchStaging(fetchImpl, today),
  ]);

  return {
    today,
    options: optionResult.options,
    events: staging.events,
    failures: [...optionResult.failures, ...staging.failures],
  };
}
