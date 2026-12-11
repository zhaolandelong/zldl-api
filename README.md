# zldl-api

## 项目简介
逐步接管原阿里云云函数的 Node.js API 项目；首个迁移目标是独立生成打新与期权简报。当前仅初始化文档。

## 主要功能
尚无可用 API 或简报命令。首期简报只生成内容，不发送。

## 环境要求
计划使用 Node.js `v24.24.0`（用户提供的部署版本，尚未实测）、TypeScript 和 Fastify。

## 安装方式
尚无依赖清单或安装步骤。

## 配置说明
尚无配置文件。服务器调度与部署配置尚未落地。

## 启动与运行
尚无可运行服务或任务。

## 使用说明
业务功能尚未实现。迁移目标与边界见[产品需求](docs/PRODUCT.md)。

## 常用开发命令
尚无。

## 常见问题
旧云函数是否会原样公开？不会。先识别实际调用方并核对兼容需求，首期简报不依赖这些对外接口。

## 项目文档
- [Agent 入口](AGENTS.md)
- [产品](docs/PRODUCT.md)
- [架构](docs/ARCHITECTURE.md)
- [规范](docs/CONVENTIONS.md)
- [工作流](docs/WORKFLOW.md)
- [任务](docs/TASKS.md)
- [状态](docs/STATUS.md)
- [旧云函数参考清单](docs/LEGACY_FUNCTIONS.md)

## 许可证
TBD，尚未指定。
