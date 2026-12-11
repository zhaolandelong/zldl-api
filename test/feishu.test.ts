import test from 'node:test';
import assert from 'node:assert/strict';
import { FeishuSendError, sendFeishuMessage } from '../src/briefing/feishu.ts';

const WEBHOOK = 'https://open.feishu.cn/open-apis/bot/v2/hook/test-token';

function successResponse() {
  return new Response(JSON.stringify({ code: 0, msg: 'success', data: {} }), {
    headers: { 'content-type': 'application/json' },
  });
}

test('发送简报文本到飞书自定义机器人', async () => {
  let requestedUrl = '';
  let requestBody = '';
  await sendFeishuMessage('测试简报', WEBHOOK, async (input, init) => {
    requestedUrl = input;
    requestBody = String(init?.body);
    return successResponse();
  });

  assert.equal(requestedUrl, WEBHOOK);
  assert.deepEqual(JSON.parse(requestBody), {
    msg_type: 'text',
    content: { text: '测试简报' },
  });
});

test('未配置 webhook 时明确失败', async () => {
  await assert.rejects(
    sendFeishuMessage('测试', undefined, fetch),
    (error: unknown) => error instanceof FeishuSendError && error.message === '未配置 FEISHU_WEBHOOK',
  );
});

test('拒绝非飞书或非 HTTPS webhook', async () => {
  for (const invalid of [
    'http://open.feishu.cn/open-apis/bot/v2/hook/token',
    'https://example.com/open-apis/bot/v2/hook/token',
    'https://open.feishu.cn/anything',
  ]) {
    await assert.rejects(sendFeishuMessage('测试', invalid, fetch), FeishuSendError);
  }
});

test('机器人业务错误时失败且不泄露 webhook', async () => {
  await assert.rejects(
    sendFeishuMessage('测试', WEBHOOK, async () => new Response(
      JSON.stringify({ code: 19001, msg: 'invalid webhook' }),
      { headers: { 'content-type': 'application/json' } },
    )),
    (error: unknown) => error instanceof FeishuSendError &&
      error.message.includes('19001') && !error.message.includes('test-token'),
  );
});
