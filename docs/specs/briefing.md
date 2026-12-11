# 简报规格（SPEC-BRIEFING）

关联：REQ-002、REQ-004、TASK-002、TASK-003。核对时间：2026-12-11（Asia/Shanghai）。

本文记录打新与期权简报的可验收契约。数据源格式已在当日实际请求核对；真实样例取自当日响应，不含凭据。

## 1. 范围

单次命令生成一份 Markdown 简报并退出：先输出期权到期日表，再输出打新信息表；随后将相同完整文本发送到 `FEISHU_WEBHOOK` 指定的飞书自定义机器人，简报正文仍输出到 stdout。不得写入或记录 webhook 值。任务不依赖 Fastify 进程、不投队列、不注册定时器。

目标调度为外部在 `Asia/Shanghai` 周一至周五 `08:00`、`22:00` 触发同一命令；首期不启用生产调度，不判断交易日与节假日，不补发。

## 2. 时间基准

- 一次运行只取一个 `today`，按 `Asia/Shanghai` 自然日计算，与服务器默认时区无关。
- 日期只比较日历日，不使用时刻；上游时间戳中的 `00:00:00` 被忽略。
- 事件保留条件：事件日期 `>= today`，不设未来上限。
- 缺失、空串、无法解析或日历上不存在的日期（如 `2026-02-30`）不算有效事件。

## 3. 数据源契约

四个打新源和两个期权源彼此独立；分支可并行，单源失败不影响其他源。

### 3.1 东方财富数据中心（北交所、可转债、REITs）

`GET https://datacenter-web.eastmoney.com/api/data/v1/get`

| 参数 | 值 |
|---|---|
| `pageNumber` / `pageSize` | `1` / `20` |
| `sortTypes` | `-1`（降序） |
| `client` | `WEB` |
| `source` | 北交所 `NEEQSELECT`；可转债、REITs `WEB` |
| `columns` | 按类别取所需字段，逗号分隔 |
| `quoteColumns` | 见各类别；REITs 必须带全 5 项 |
| `sortColumns` / `reportName` | 见下表 |

| 类别 | `reportName` | `sortColumns` | `quoteColumns` |
|---|---|---|---|
| 北交所 | `RPT_NEEQ_ISSUEINFO_LIST` | `APPLY_DATE` | `f14`、`f2~01~SECURITY_CODE` |
| 可转债 | `RPT_BOND_CB_LIST` | `PUBLIC_START_DATE` | `f2~01~CONVERT_STOCK_CODE~CONVERT_STOCK_PRICE` |
| REITs | `RPT_CUSTOM_REITS_APPLY_LIST_MARKET` | `SUBSCRIBE_START_DATE` | `f14~09~SECURITY_CODE~LTD_SECURITY_NAME`、`f2~09~SECURITY_CODE~f2`、`NEW_DISCOUNT_RATIO~09~SECURITY_CODE`、`NEW_CHANGE_RATE~09~SECURITY_CODE`、`NEW_DIVIDEND_RATE_TTM~09~SECURITY_CODE` |

响应：`{"result":{"pages":N,"data":[...]},"success":true}`，记录数组在 `result.data`。

已验证：不带 `callback` 参数时直接返回纯 JSON，无需 JSONP。REITs 少传报价字段会返回 `success:false`、`code:9501`、`message:"extralCols参数必须包含NEW_DISCOUNT_RATIO"`，因此报价参数必须完整。

### 3.2 港股

`POST https://ft.iqdii.com/Ctrl/eIPOHnd/r=c?dataType=obj&pagesize=20&pageindex=1`

- `content-type: application/x-www-form-urlencoded`，请求体 `meth=GETIPOLIST`。
- 响应：`{"result":"1","errmsg":"","pageinfo":"...","data":[...]}`；`result` 不为 `"1"` 视为失败，`errmsg` 作为原因。
- 日期形如 `2026/12/15`。

### 3.3 新浪期权

基址 `https://stock.finance.sina.com.cn/futures/api/openapi.php`。

| 用途 | 路径与参数 | 取值 |
|---|---|---|
| 300ETF 合约月份 | `GET /StockOptionService.getStockName?cate=300ETF&dpc=1` | `result.data.contractMonth`（`YYYY-MM` 数组） |
| 300ETF 到期信息 | `GET /StockOptionService.getRemainderDay?cate=300ETF&dpc=1&date=YYYY-MM` | `result.data.expireDay`、`result.data.remainderDays` |
| 300 指数合约 | `GET /OptionService.getOptionData?type=futures&product=io&exchange=cffex&pinzhong=ioYYMM` | `result.data.info.expire_date`、`result.data.info.days` |

两个接口均直接返回纯 JSON。

### 3.4 请求约束

- 超时 10 秒，按 `AbortSignal.timeout` 中断；非 2xx 视为失败。
- 响应按文本读取：优先 `JSON.parse`；若外层是 `identifier(...)` 形式，只剥壳后再解析，不执行脚本、不使用 DOM、不引入 Axios。
- 默认不发送自定义 `User-Agent`，与真实运行一致。

## 4. 事件选择与顺序

| 类别 | 类型标签 | 主事件（优先） | 备选事件 | 代码 | 名称 |
|---|---|---|---|---|---|
| `bj` | 北交所 | `APPLY_DATE` 申购 | `SELECT_LISTING_DATE` 上市 | `SECUCODE` | `SECURITY_NAME_ABBR` |
| `hk` | 港股 | `Enddate` 截止 | `ListedDate` 上市 | `Symbol` | `ShortName` |
| `bond` | 可转债 | `PUBLIC_START_DATE` 申购 | `LISTING_DATE` 上市 | `SECUCODE` | `SECURITY_NAME_ABBR` |
| `reits` | REITs | `SUBSCRIBE_END_DATE` 截止 | `LISTING_DATE` 上市 | `SECUCODE` | `EXPAND_NAME_ABBR` |

规则：

1. 主事件日期有效且 `>= today` 时采用主事件；否则若备选事件满足条件则采用备选事件；否则丢弃该记录。
2. 代码或名称为空的记录丢弃；数字代码转成字符串。
3. 每类内部保持上游相对顺序后整体倒序（即上游顺序的倒序）。
4. 类别输出顺序固定为：北交所、港股、可转债、REITs。

## 5. 期权月份规则

### 5.1 300ETF

1. 取 `contractMonth` 中所有合法的 `YYYY-MM`。
2. 首选第 2 项（旧实现行为），缺失时用第 1 项。
3. 若该项早于当前月，改用列表中第一个 `>= 当前月` 的月份；没有则报该源失败。
4. 用选定月份查询 `expireDay` 与 `remainderDays`；两值缺失或非法则报该源失败。

### 5.2 300 指数

1. 从当前月起，`pinzhong = "io" + YY + MM`。
2. 请求 `getOptionData`，取 `info.expire_date` 与 `info.days`。
3. `days > 0` 即采用；否则查下一个月。
4. 最多尝试 2 个月（当前月、下一月），都无效则报该源失败，不无界回查。

与旧实现的差异：旧流程「加一个月」是固定值，不会继续递增；新实现按顺序最多试两个月并有明确失败。

## 6. 输出格式

```
YYYY/MM/DD 周X

## 期权到期日

| 期权 | 到期日 | 剩余天数 |
| --- | --- | --- |
| 300ETF | MM/DD | N |
| 300指数 | MM/DD | N |

## 打新信息

| 类型 | 代码 | 申购/上市日 | 名称 |
| --- | --- | --- | --- |
| 北交所 | 920113.BJ | 12/11上市 | 邦泽创科 |
```

- 标题日期为 `today`，星期用「周一…周日」。
- 期权表固定两行顺序：300ETF、300指数；无数据时输出 `| - | - | 无可用数据 |`。
- 打新表无数据时输出 `| - | - | - | 今日及以后无打新信息 |`。
- 单元格内的 `|` 替换为全角 `／`，避免破坏表格。
- 输出以换行结尾。

### 6.1 真实样例（2026-12-11 实际运行）

```markdown
2026/12/11 周五

## 期权到期日

| 期权 | 到期日 | 剩余天数 |
| --- | --- | --- |
| 300ETF | 12/23 | 12 |
| 300指数 | 12/18 | 7 |

## 打新信息

| 类型 | 代码 | 申购/上市日 | 名称 |
| --- | --- | --- | --- |
| 北交所 | 920113.BJ | 12/11上市 | 邦泽创科 |
| 港股 | 02437 | 12/15上市 | 坦博尔 |
| 港股 | 07682 | 12/11申购 | 保济元和ＴＣＭ |
| 港股 | 06800 | 12/15申购 | 晶存科技 |
| 可转债 | 113712.SH | 12/14上市 | 圣晖转债 |
```

当日无 REITs 事件，故 REITs 无行；这不代表数据源失败。

### 6.2 飞书紧凑纯文本

与 stdout 的 Markdown 表取自同一份简报数据，字段和顺序不变。飞书继续使用自定义机器人 `text` 消息：无标题行；两项期权各占一行，格式为「名称 N天 MM/DD」；打新显示条数且逐条一行，不加表格分隔线和空行。日期与星期始终是最后一行，且前面空一行；如有数据源失败，在空行和日期之前单独显示「数据缺失」。没有打新记录且打新源失败时，用「暂无可用打新信息」区分正常无事件的情况；两项期权都无数据时以「期权无可用数据」占位。

```text
300ETF期权 12天 12/23
300指数期货 7天 12/18
打新（5条）
12/11 上市｜北交所 920113.BJ 邦泽创科
12/15 上市｜港股 02437 坦博尔
12/11 申购｜港股 07682 保济元和ＴＣＭ
12/15 申购｜港股 06800 晶存科技
12/14 上市｜可转债 113712.SH 圣晖转债

2026/12/11 周五
```

## 7. 失败与退出行为

- 命令行默认把 Markdown 表格写入 stdout；传入 `--quiet`（或 `-q`）时只发送飞书，不写简报正文。错误提示仍写 stderr，退出码规则不变。
- 未知参数视为使用错误：输出参数名与用法，退出码 `1`，且不请求数据源、不发送飞书，避免定时任务中拼写错误被静默忽略。
- 每个数据源单独捕获失败，记录 `{ source, message }`，其他源继续。
- 简报正文始终输出可用数据；存在失败时追加：

```
## 数据缺失

- 可转债：HTTP 503
```

- 完整简报（包括可能含 `## 数据缺失` 的部分结果）发送一次；发送成功且所有数据源成功时退出码 `0`。任一数据源失败仍发送当前简报，但退出码 `1`；发送失败或未预期异常也退出码 `1` 并在 stderr 输出不含 webhook 的安全错误原因。缺少 `FEISHU_WEBHOOK` 视为发送失败。
- 失败不会渲染成空数组冒充「今天没有事件」。

## 8. 假设与待确认

| 编号 | 内容 | 当前处理 | 状态 |
|---|---|---|---|
| A-001 | 类型标签用「北交所/港股/可转债/REITs」 | 依 PRODUCT 的类别命名 | OPEN |
| A-002 | 部分失败时退出码 1、正文仍输出 | 便于外部调度告警 | OPEN |
| A-003 | 空表用占位行而非省略表格 | 保持两张表结构固定 | OPEN |
| A-004 | 300ETF 第 2 项过期时改用最近未过期月份 | 避免旧实现拿到过期合约 | OPEN |
| A-005 | 300 指数以 `days > 0` 为准，到期日当天视为已到期 | 与旧实现一致 | OPEN |

以上不影响当前实现可运行；如需改文案或退出语义，改动集中在 `src/briefing/render.ts` 与 `src/cli/briefing.ts`。

## 9. 测试覆盖

`npm test` 使用模拟上游，覆盖：

- 上海自然日边界（UTC 与上海跨日）、无效日期、跨年月份增减。
- 今天/昨天分界、主事件与备选事件优先级、无效记录、倒序、数字代码。
- 300ETF 月份选择与过期回退；300 指数当月命中、回退一月、两月无效的有界失败。
- 四类打新与两个期权源端到端编排、类别顺序、单源失败隔离、全部失败不伪造数据。
- 渲染快照、空数据占位、失败段、竖线转义、飞书紧凑文本。
- 飞书发送 payload、缺少配置、限制 webhook 域名/协议、机器人业务拒绝。
- 命令行参数：默认打印、`--quiet`/`-q`、未知参数拒绝。
- 健康检查 200、未知路由 404。

## 10. 相关文件

- 实现：`src/briefing/`、`src/cli/briefing.ts`、`src/cli/args.ts`（发送适配器：`src/briefing/feishu.ts`）
- 旧行为参考：[旧云函数清单](../LEGACY_FUNCTIONS.md)
- 需求：[产品需求](../PRODUCT.md)
