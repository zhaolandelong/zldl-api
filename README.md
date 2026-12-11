# zldl-api

## 项目简介
逐步接管原阿里云云函数能力的 Node.js 项目。当前包含最小 API 服务和可独立运行的打新/期权简报任务。

## 主要功能
- API：`GET /health` 健康检查。
- 简报：单次命令读取北交所、港股、可转债、REITs 打新信息与 300ETF、300 指数期权到期日，输出 Markdown 并发送完整内容到飞书自定义机器人。

## 环境要求
- Node.js `>= 24`。本地验证 `v24.16.0`；部署目标为用户提供的 `v24.24.0`，同为 Node 24，兼容。
- npm（仓库提交 `package-lock.json`）。

Node 24 原生支持 TypeScript 类型剥离，因此源码直接以 `.ts` 运行，没有构建步骤。

## 安装方式
```bash
npm install
```

## 配置说明
| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3000` | API 监听端口，必须是 1-65535 的整数 |
| `HOST` | `127.0.0.1` | 监听地址；容器或对外部署时按访问边界显式设置 |
| `FEISHU_WEBHOOK` | 无 | 飞书自定义机器人 webhook；运行简报命令时必填 |

将 `FEISHU_WEBHOOK` 写入项目根目录 `.env`（该文件已被 Git 忽略），或通过进程环境变量提供。不要将真实 webhook 提交到仓库、日志或文档。

## 启动与运行
```bash
npm start        # 启动 API
npm run dev      # 监听文件变化重启（开发用）
```

健康检查：
```bash
curl http://127.0.0.1:3000/health
# {"status":"ok"}
```

## 使用说明
生成简报、打印到标准输出并发送相同内容到飞书：
```bash
npm run briefing
```

- 数据源全部成功且发送成功时退出码 `0`；任一数据源失败时仍发送部分简报，但退出码 `1`；配置缺失或发送失败也退出码 `1`。
- 不投 RabbitMQ、不注册定时器。未来调度由外部在 `Asia/Shanghai` 周一至周五 `08:00`、`22:00` 触发该命令；当前未启用生产调度。
- 契约与样例见[简报规格](docs/specs/briefing.md)。

## 常用开发命令
```bash
npm run typecheck   # tsc --noEmit
npm test            # node:test，使用模拟上游，不访问网络
npm run check       # 类型检查 + 测试
```

## 目录结构
```
src/
  app.ts               Fastify 应用装配
  server.ts            API 进程入口
  routes/health.ts     健康检查路由
  cli/briefing.ts      简报命令入口
  briefing/            简报编排、筛选、渲染
    sources/           东方财富、港股、新浪数据源
test/                  单元与端到端测试（模拟上游）
docs/                  需求、架构、规范、任务与规格
```

## 常见问题
- **为什么可以直接 `node src/*.ts`？** Node 24 默认剥离类型；导入路径需写 `.ts` 扩展名，且不使用 `enum`、`namespace` 等不可擦除语法。
- **旧云函数会原样公开吗？** 不会。先识别实际调用方并核对兼容需求；首期简报不依赖这些对外接口。
- **简报为什么不直接发飞书？** 发送链路由用户重构，首期只验收生成内容。

## 项目文档
- [Agent 入口](AGENTS.md)
- [产品](docs/PRODUCT.md)
- [架构](docs/ARCHITECTURE.md)
- [规范](docs/CONVENTIONS.md)
- [工作流](docs/WORKFLOW.md)
- [任务](docs/TASKS.md)
- [状态](docs/STATUS.md)
- [简报规格](docs/specs/briefing.md)
- [旧云函数参考清单](docs/LEGACY_FUNCTIONS.md)

## 许可证
TBD，尚未指定。
