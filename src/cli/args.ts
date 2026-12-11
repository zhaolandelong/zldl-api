export interface BriefingArgs {
  /** 为 true 时只发送飞书，不把简报正文写到标准输出。 */
  quiet: boolean;
}

/** 解析简报命令参数；未知参数直接报错，避免定时任务静默忽略拼写错误。 */
export function parseBriefingArgs(argv: readonly string[]): BriefingArgs {
  let quiet = false;

  for (const arg of argv) {
    if (arg === '--quiet' || arg === '-q') {
      quiet = true;
      continue;
    }

    throw new Error(`未知参数：${arg}`);
  }

  return { quiet };
}
