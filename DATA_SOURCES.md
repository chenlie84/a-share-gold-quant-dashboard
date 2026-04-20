# 数据接口方案

目标：先把看板从模拟数据升级到可更新的数据后台，再逐步提高数据质量。

## 推荐接入顺序

### Phase 1：个人 MVP，低成本可跑

| 模块 | 推荐源 | 用途 | 说明 |
| --- | --- | --- | --- |
| A股日线/指数/ETF | AkShare | 沪深300、中证500、创业板、ETF 日线和部分实时行情 | 免费、快接入，适合原型；稳定性依赖网页数据源变化 |
| A股基础数据/复权行情 | Tushare Pro | 股票/指数/ETF 日线、复权、交易日历、部分财务指标 | 需要 token；适合做更规整的数据底座 |
| 美元金/黄金现货 | Alpha Vantage | XAU、黄金/白银现货、美元、部分宏观/新闻情绪 | API key 接入快；注意免费额度和频率 |
| 美债/实际利率/宏观 | FRED | DGS10、DFII10、T10YIE、美元相关宏观序列 | 官方宏观数据，适合做实际利率、通胀预期因子 |
| 本地缓存 | SQLite / JSONL | 缓存日线、因子、信号结果 | 避免每次打开页面都打外部接口 |

### Phase 2：数据质量提升

| 模块 | 推荐源 | 用途 | 说明 |
| --- | --- | --- | --- |
| A股全市场因子 | JoinQuant JQData | 批量股票、分钟/日线、基本面、行业、停牌处理 | 数据较完整，适合系统化回测 |
| A股专业行情 | Wind / Choice / 聚源 | 生产级研究和商业展示 | 成本高，但口径稳定 |
| 上金所黄金 | SGE 授权数据 | Au99.99、Au(T+D)、询价、延期合约等 | 官方授权，适合严肃产品；需要申请/授权 |
| 沪深交易所实时行情 | SSE/SZSE 授权行情供应商 | Level-1/Level-2、实时盘口 | 直接交易所级数据需要授权，个人 MVP 不建议先做 |

## 看板字段映射

### 顶部行情 Tape

| UI 字段 | 数据源候选 |
| --- | --- |
| 沪深300 / 中证500 / 创业板 / 科创50 | AkShare 或 Tushare 指数日线/实时 |
| 黄金 ETF / 有色金属 ETF / 国债 ETF | AkShare 或 Tushare ETF 行情 |
| 人民币金 | SGE 授权、第三方贵金属数据、或临时用 AkShare/公开页面适配 |
| COMEX/XAUUSD | Alpha Vantage、Nasdaq Data Link、其他金属行情 API |

### 因子归因

| 因子 | 计算方式 |
| --- | --- |
| A股趋势 | 沪深300/中证500 10D、20D、40D 动量与均线扩散 |
| 黄金趋势 | XAUUSD、黄金 ETF、人民币金 20D 动量共振 |
| 流动性 | A股成交额、换手、北向/融资数据；先用成交额代理 |
| 估值温度 | 沪深300 PE/PB、股债性价比；先用 Tushare/JoinQuant |
| 宏观压力 | DXY、10Y 美债、实际利率、通胀预期 |
| 波动约束 | 指数历史波动率、黄金历史波动率、相关性变化 |

### Regime

| 状态 | 触发逻辑初版 |
| --- | --- |
| 复苏扩张 | A股趋势分 > 60 且流动性分 > 55 |
| 避险升温 | 黄金趋势分 > 70 或实际利率下行显著 |
| 震荡消化 | 趋势分、流动性分都处于中性区 |
| 流动性收缩 | 成交额走弱、美元/利率上行、A股波动放大 |

## 后台接口设计

建议先做 4 个内部 API，前端只消费我们自己的统一格式：

```text
GET /api/market/snapshot
GET /api/factors/latest?mode=blend
GET /api/backtest/summary?strategy=blend
GET /api/signals/latest?mode=blend
```

后端再去适配 AkShare、Tushare、Alpha Vantage、FRED。这样后面换数据源不影响前端。

## 环境变量

```text
TUSHARE_TOKEN=
ALPHA_VANTAGE_API_KEY=
FRED_API_KEY=
DATA_CACHE_DIR=.data
```

## 结论

最现实的第一版：

1. 用 AkShare 拉 A股和 ETF 行情，先满足看板刷新。
2. 用 Alpha Vantage 拉 XAU/USD 或黄金现货。
3. 用 FRED 拉实际利率、10Y 美债、通胀预期。
4. 每天收盘后跑一次脚本，缓存到本地 SQLite。
5. 前端只读本地统一 API，不直接调用外部数据源。

