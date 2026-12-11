import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBriefingArgs } from '../src/cli/args.ts';

test('简报参数默认打印正文', () => {
  assert.deepEqual(parseBriefingArgs([]), { quiet: false });
});

test('简报参数支持 --quiet 与 -q 关闭 stdout', () => {
  assert.deepEqual(parseBriefingArgs(['--quiet']), { quiet: true });
  assert.deepEqual(parseBriefingArgs(['-q']), { quiet: true });
  assert.deepEqual(parseBriefingArgs(['-q', '--quiet']), { quiet: true });
});

test('简报参数拒绝未知选项', () => {
  assert.throws(() => parseBriefingArgs(['--quie']), /未知参数：--quie/);
  assert.throws(() => parseBriefingArgs(['extra']), /未知参数：extra/);
});
