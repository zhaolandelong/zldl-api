# 旧云函数参考清单

来源：用户提供的阿里云工作流 `auto_msg_stock_staging` 及四个函数源码。记录旧行为供后续识别调用方，不代表要在新项目复刻这些 API，也不代表已迁移或测试。只记录契约与必要细节，不存凭据、账号标识或机器人地址。

| 云函数 | 旧输入（业务载荷） | 旧行为与输出 | 首个简报的处理方向 |
|---|---|---|---|
| `fc_jsonp` | `{ url, params }` | GET，自动加 `callback`；解开回调外层并 `JSON.parse`，返回解析后的对象。工作流读取响应体的 `result`（东方财富）、`result.data`（新浪）。 | 收敛为内部数据源请求；能直接取 JSON 就不用 JSONP，否则只解析文本，不执行上游脚本。不复刻通用代理。 |
| `fc_request` | `{ url, method, data, headers, body, async = false }` | GET 从 `data` 生成查询串；非 GET 保留 URL 查询串，有 `body` 用原文，否则 JSON 序列化 `data`；同步返回响应文本；`async` 约 100 ms 后返回 `true`，不代表上游成功。港股工作流使用表单 POST，原文 `meth=GETIPOLIST`。 | 由港股数据源客户端直接请求，不把通用转发或提前报成功搬进简报。 |
| `fc_formula` | `{ formula }` | 通过 HyperFormula 在临时表中计算公式，直接返回值。简报用它生成 `yyyy/mm/dd 周几` 和 `EDATE` 偏移后的 `YYMM`。 | 简报用普通日期函数；其他调用方如确实需要公式求值，另行评估。 |
| `format_stock_staging_filter` | `{ type, data }`，其中 `data.data` 为记录数组 | 按下表选事件；同条优先申购或截止，不符合时才看上市。输出 `类型 \| 代码 \| MM/DD事件 \| 名称`，按上游记录顺序倒序、末尾带换行；无行或未知类型返回空字符串。旧阈值是运行时的昨天此刻、无未来上限。 | 分开筛选与渲染，明确改为以 `Asia/Shanghai` 自然日计的今天及以后；无效或缺失日期不当成有效事件。 |
| `fc_rabbit_mq` | 工作流传入 `vhost`、`queue`、`exchange`、`routeKey`、序列化的 `message` | 仅从 YAML 确认其用于把 Markdown 简报投递到 RabbitMQ；未提供函数源码、消费者或下游发送细节。 | 发送链路暂不迁，待用户重构；不接队列，也不直发。 |

原有四个已提供源码的函数均支持普通事件载荷；遇到含 `requestContext` 和 `body` 的事件时，解析其中的 JSON `body`，并按 `isBase64Encoded` 决定是否先解码。这是云函数入口适配，不是简报内部接口的要求。若后续发现真实外部调用方，再逐个核对兼容性。

## 打新字段映射

| `type` | 类型 | 优先事件 | 备选事件 | 代码 / 名称 |
|---|---|---|---|---|
| `bj` | 北交 | `APPLY_DATE`（申购） | `SELECT_LISTING_DATE`（上市） | `SECUCODE` / `SECURITY_NAME_ABBR` |
| `hk` | 港股 | `Enddate`（截止） | `ListedDate`（上市） | `Symbol` / `ShortName` |
| `bond` | 转债 | `PUBLIC_START_DATE`（申购） | `LISTING_DATE`（上市） | `SECUCODE` / `SECURITY_NAME_ABBR` |
| `reits` | REITs | `SUBSCRIBE_END_DATE`（截止） | `LISTING_DATE`（上市） | `SECUCODE` / `EXPAND_NAME_ABBR` |
