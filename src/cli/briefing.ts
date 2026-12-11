import { buildBriefing } from '../briefing/index.ts';
import { renderBriefing } from '../briefing/render.ts';

try {
  const briefing = await buildBriefing();
  process.stdout.write(renderBriefing(briefing));

  if (briefing.failures.length > 0) {
    process.stderr.write(`简报生成不完整：${briefing.failures.length} 个数据源失败\n`);
    process.exitCode = 1;
  }
} catch (error) {
  process.stderr.write(`简报生成失败：${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
