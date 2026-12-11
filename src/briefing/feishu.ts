import type { FetchLike } from './http.ts';

const FEISHU_WEBHOOK_HOST = 'open.feishu.cn';

export class FeishuSendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeishuSendError';
  }
}

/** 发送最终简报文本到飞书自定义机器人；绝不在错误信息中暴露 webhook。 */
export async function sendFeishuMessage(
  text: string,
  webhook = process.env.FEISHU_WEBHOOK,
  fetchImpl: FetchLike = fetch,
): Promise<void> {
  const url = validateWebhook(webhook);
  let response: Response;

  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ msg_type: 'text', content: { text } }),
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    });
  } catch {
    throw new FeishuSendError('请求飞书机器人失败');
  }

  if (!response.ok) {
    throw new FeishuSendError(`飞书机器人 HTTP ${response.status}`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new FeishuSendError('飞书机器人返回无效 JSON');
  }

  if (
    typeof payload !== 'object' || payload === null ||
    !('code' in payload) || payload.code !== 0
  ) {
    const code = typeof payload === 'object' && payload !== null && 'code' in payload
      ? String(payload.code)
      : '未知';
    throw new FeishuSendError(`飞书机器人拒绝消息（code: ${code}）`);
  }
}

function validateWebhook(webhook: string | undefined): string {
  if (!webhook) throw new FeishuSendError('未配置 FEISHU_WEBHOOK');

  let parsed: URL;
  try {
    parsed = new URL(webhook);
  } catch {
    throw new FeishuSendError('FEISHU_WEBHOOK 格式无效');
  }

  if (
    parsed.protocol !== 'https:' || parsed.hostname !== FEISHU_WEBHOOK_HOST ||
    !/^\/open-apis\/bot\/v2\/hook\/[^/]+$/.test(parsed.pathname) || parsed.search || parsed.hash ||
    parsed.username || parsed.password
  ) {
    throw new FeishuSendError('FEISHU_WEBHOOK 必须是飞书自定义机器人 HTTPS webhook');
  }

  return parsed.toString();
}
