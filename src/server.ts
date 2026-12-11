import { buildApp } from './app.ts';

function readPort(): number {
  const raw = process.env.PORT ?? '3000';
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT 必须是 1-65535 的整数，当前值: ${raw}`);
  }
  return port;
}

const host = process.env.HOST ?? '127.0.0.1';
const app = buildApp({ logger: true });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.log.info({ signal }, '收到退出信号，正在关闭服务');
    void app.close().then(() => process.exit(0));
  });
}

try {
  await app.listen({ host, port: readPort() });
} catch (error) {
  app.log.error(error, '服务启动失败');
  process.exit(1);
}
