# ADR-002：运行工具链与简报执行语义

- 状态：ACCEPTED
- 日期：2026-12-11
- 关联：TASK-001、TASK-002、TASK-003；ADR-001

## 背景

TASK-001 需要确定构建、包管理器与测试工具；TASK-002/003 需要确定简报的失败与退出语义。部署运行时为用户提供的 Node.js `v24.24.0`，本地验证环境为 `v24.16.0`。

## 决策

### 工具链

- 包管理器：npm，提交 `package-lock.json`。
- 运行时：Node.js 原生 TypeScript 类型剥离，源码以 `.ts` 直接运行，不生成 `dist/`。
- 类型检查：`tsc --noEmit`（TypeScript 7），配置 `erasableSyntaxOnly`、`allowImportingTsExtensions`、`strict`、`noUncheckedIndexedAccess`。
- 测试：内置 `node:test` + `node:assert/strict`，不引入测试框架。
- HTTP 框架：Fastify 5，仅 API 层；简报命令不依赖 Fastify。

### 简报执行语义

- 单次命令：读取数据源 → 筛选 → 渲染 Markdown → 输出到 stdout 并发送到配置的飞书自定义机器人 → 退出。发送接入的授权和范围记录于 TASK-004。
- 数据源相互隔离：单源失败只记录，不阻断其他来源。
- 有失败时退出码 `1`，正文仍输出可用数据并附 `## 数据缺失`；全部成功退出码 `0`。
- 不投队列、不在进程内注册定时器；消息发送由 TASK-004 明确纳入简报 CLI。

## 理由

- 去掉构建步骤可减少工具链与产物的维护成本，Node 24 已原生支持；类型检查仍由 `tsc` 保证。
- `node:test` 无额外依赖，足以覆盖当前单元与端到端测试。
- 部分失败时退出码非 0，让外部调度能感知不完整，同时保留可读的正文；比静默发送残缺简报或整体失败更可诊断。

## 后果与约束

- 运行环境必须为 Node.js 24 及以上；若未来需要兼容更低版本或产出 JS 构建物，需重新引入编译步骤。
- 源码不得使用 `enum`、`namespace`、构造函数参数属性等不可擦除语法；相对导入需带 `.ts` 扩展名。
- 退出码语义是外部调度契约的一部分，修改需同步[简报规格](../specs/briefing.md)。
