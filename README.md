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
生成简报，在标准输出打印两张 Markdown 表，并将相同数据以紧凑纯文本发送到飞书（日期与星期在末行）：
```bash
npm run briefing
npm run briefing -- --quiet   # 定时任务用：只发送，不打印简报正文
```

- `--quiet` / `-q` 只关闭 stdout 的简报正文；错误提示仍写 stderr，退出码规则不变。npm 需要 `--` 才能把参数传给脚本。
- 数据源全部成功且发送成功时退出码 `0`；任一数据源失败时仍发送部分简报，但退出码 `1`；配置缺失或发送失败也退出码 `1`。
- 不投 RabbitMQ、不注册进程内定时器。生产调度尚未启用，可由外部定时任务触发，示例见下节。
- 契约与样例见[简报规格](docs/specs/briefing.md)。

## 服务器定时触发

以项目位于 `/root/projects/zldl-api`、每周一至周五北京时间 `21:00` 发送为例。

先确认 `node` 和 `npm` 的绝对路径（cron 的 `PATH` 与登录 shell 不同，使用 nvm 时尤其要注意）：

```bash
command -v node
command -v npm
```

执行 `crontab -e`，加入以下内容，并把 `/usr/bin/npm` 换成上一步得到的路径：

```cron
CRON_TZ=Asia/Shanghai
0 21 * * 1-5 cd /root/projects/zldl-api && /usr/bin/npm run --silent briefing -- --quiet >> /var/log/zldl-briefing.log 2>&1
```

- `cd` 必须保留，命令依赖项目根目录的 `.env` 和相对路径。
- `CRON_TZ` 需要 cronie 或较新的 Debian/Ubuntu cron；若日志时间不对，先用 `date` 核对服务器时区，再按本地时间换算。
- 退出码 `1`（任一数据源失败）不会阻止已生成的简报发送，但 cron 可能因此发送失败邮件；排查时看日志。
- 示例带 `--quiet` 和 npm 的 `--silent`：脚本正文与 npm 生命周期横幅都不写日志，只保留脚本的错误输出；需要人工核对内容时去掉参数手动运行一次。
- 临时把 `21` 改成两分钟后的时间可先验证一次，确认群消息与日志后再改回。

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
- **为什么终端和飞书排版不同？** 终端保留 Markdown 表格，飞书使用更便于在聊天中浏览的紧凑纯文本；两者使用相同的简报数据。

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
