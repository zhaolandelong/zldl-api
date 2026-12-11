# 技术架构

## 1. 技术目标与设计原则
用一个仓库承载 API 与后台任务，业务逻辑能脱离 HTTP 框架独立验证。保留必要契约而不复刻云函数入口。

## 2. 技术栈
- IMPLEMENTED：Node.js `>= 24`（本地验证 `v24.16.0`，部署目标 `v24.24.0`）、TypeScript 7、Fastify 5（仅 API 层）、npm。
- IMPLEMENTED：源码以 `.ts` 直接运行，Node 原生类型剥离，无构建步骤；`tsc --noEmit` 做类型检查。
- IMPLEMENTED：测试用内置 `node:test` + `node:assert/strict`；网络请求用原生 `fetch`，超时用 `AbortSignal.timeout`。
- 首期没有数据库、缓存、消息队列或 API 进程内的定时器。决策见 [ADR-002](decisions/ADR-002-toolchain-and-briefing-runtime.md)。

## 3. 系统整体架构
IMPLEMENTED：Fastify 运行 API（当前仅健康检查）；独立的单次简报命令读取、规范化并筛选固定数据源。同一份简报数据分别渲染为 stdout 的 Markdown 表格和飞书自定义机器人的紧凑纯文本，然后退出。简报模块不依赖 Fastify。

## 4. 项目目录结构
```
src/
  app.ts                 Fastify 装配
  server.ts              API 进程入口（PORT/HOST、优雅退出）
  routes/health.ts       GET /health
  cli/briefing.ts        简报命令入口与退出码
  cli/args.ts            命令行参数解析（--quiet）
  briefing/
    index.ts             buildBriefing 编排
    types.ts             领域类型
    dates.ts             Asia/Shanghai 与日历日期工具
    http.ts              取 JSON、超时、JSONP 外壳剥离、路径读取
    filter.ts            事件选择与倒序
    render.ts            Markdown 渲染
    feishu.ts            飞书机器人文本发送适配器
    sources/eastmoney.ts 东方财富数据中心查询
    sources/staging.ts   四类打新数据源与失败隔离
    sources/options.ts   两个期权数据源与月份回退
test/                    单元与端到端测试（模拟上游）
test-support/            测试辅助（不参与测试文件扫描）
docs/                    工作体系、需求、规格与决策
```

## 5. 核心模块设计
| 模块 | 实际职责 |
|---|---|
| API 层 | Fastify 装配与路由；首期只有健康检查，返回 `{"status":"ok"}`。 |
| 数据源适配 | 固定上游地址与参数；校验状态码、JSON 形状与必要字段；失败抛带数据源名的错误。 |
| 简报任务 | 固定上海自然日，并行取两个期权源与四类打新；单源失败只记录。 |
| 筛选与渲染 | 纯函数：事件选择、倒序、类别排序、Markdown 表格；发送适配器独立负责机器人 HTTP 请求。 |

## 6. 数据与状态设计
简报数据与时间基准都在单次进程内，无持久状态。上游字段映射见[简报规格](specs/briefing.md)与[旧云函数清单](LEGACY_FUNCTIONS.md)。

## 7. 接口与通信
上游为东方财富数据中心（北交所、可转债、REITs）、港股数据源（表单 POST）及新浪（期权）。2026-12-11 实测六类请求均直接返回纯 JSON，无需 `callback` 参数；客户端仍保留「按文本剥 JSONP 外壳再解析」的兜底，不执行脚本。不使用 `fetch-jsonp`、Axios 或任意 URL 代理。

## 8. 核心运行机制
不同数据分支并行；最终输出顺序由渲染规则决定（期权表 → 打新表；打新内按北交所、港股、可转债、REITs）。期权月份回退有界（300 指数最多两个月）。上游失败、`## 数据缺失`、飞书发送失败与退出码规则见[简报规格](specs/briefing.md)。外部调度只负责触发同一个单次任务命令。

## 9. 运行环境与部署架构
PLANNED：服务器或部署平台调度，显式指定 `Asia/Shanghai`，周一至周五的 `08:00`、`22:00`。TBD：具体调度工具、服务访问边界与部署方式。本期不启用生产调度、不停旧任务、不补发。API 默认只监听 `127.0.0.1`，对外暴露前需确定鉴权与访问边界。

## 10. 技术约束与已知限制
- 运行时必须为 Node.js 24 及以上；不能用 `enum`、`namespace`、构造函数参数属性等不可擦除语法，相对导入需带 `.ts`。
- 上游格式按 2026-12-11 的响应核对，不保证长期不变；限流策略未知。
- 港股 `pageinfo` 字段格式不稳定，客户端不依赖它分页。
- 简报部分失败时退出码为 1，外部调度需按此语义处理。

## 11. 规划中的调整
收到其他接口时再确认 API 契约；飞书自定义机器人发送已实现；生产调度、部署与鉴权待确认后规划。

## 12. 技术决策索引
- [ADR-001：运行时、API 层、简报与 JSONP](decisions/ADR-001-runtime-and-briefing.md)
- [ADR-002：运行工具链与简报执行语义](decisions/ADR-002-toolchain-and-briefing-runtime.md)
