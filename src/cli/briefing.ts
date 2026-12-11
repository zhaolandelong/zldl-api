import { buildBriefing } from '../briefing/index.ts';
import { renderBriefing, renderFeishuBriefing } from '../briefing/render.ts';
import { sendFeishuMessage } from '../briefing/feishu.ts';
import { parseBriefingArgs } from './args.ts';

let quiet = false;

try {
  ({ quiet } = parseBriefingArgs(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n用法：npm run briefing [-- --quiet]\n`);
  process.exit(1);
}

try {
  const briefing = await buildBriefing();
  if (!quiet) process.stdout.write(renderBriefing(briefing));
  const message = renderFeishuBriefing(briefing);

  try {
    await sendFeishuMessage(message);
  } catch (error) {
    process.stderr.write(`发送飞书失败：${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }

  if (briefing.failures.length > 0) {
    process.stderr.write(`简报生成不完整：${briefing.failures.length} 个数据源失败\n`);
    process.exitCode = 1;
  }
} catch (error) {
  process.stderr.write(`简报生成失败：${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
