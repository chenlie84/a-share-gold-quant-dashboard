# A股 + 黄金量化看板

这是一个本地原型项目，借鉴“信号居中、因子归因、Regime 检测、动作闭环”的量化看板结构，用于观察 A 股与黄金的跨资产状态。

当前版本使用模拟数据，不构成投资建议。后续可以替换 `src/app.js` 里的数据适配层，接入真实行情、因子库和回测结果。

## 运行

```bash
npm start
```

默认地址：

```text
http://localhost:4177
```

## 当前模块

- 市场总信号：A股、黄金、股金联动三个模式
- 因子归因：趋势、波动、流动性、估值、宏观、避险六类因子
- Regime：复苏扩张、避险升温、震荡消化、流动性收缩
- 资产热力：宽基、行业、黄金、矿业股、债券替代资产
- 回测视图：组合净值、回撤、胜率、Sharpe、换手
- 执行计划：按当前信号输出仓位、观察位和风控动作

## 后台 API

前端优先读取本地后台 API，接口失败时才回退到前端模拟数据。

```text
GET /api/health
GET /api/market/snapshot
GET /api/signals/latest?mode=blend&risk=0
GET /api/factors/latest?mode=blend
GET /api/backtest/summary?strategy=blend
```

支持的 `mode` / `strategy`：

```text
blend   股金联动
ashare  A股择时
gold    黄金信号
```

强制刷新缓存：

```text
GET /api/market/snapshot?force=1
```

## 数据源配置

复制 `.env.example` 后填入 key：

```bash
cp .env.example .env
```

当前已接入的后台能力：

- 本地 seed 数据：默认可用
- Alpha Vantage：有 `ALPHA_VANTAGE_API_KEY` 时尝试刷新 XAU/USD
- FRED：有 `FRED_API_KEY` 时尝试刷新 10Y 实际利率
- Twelve Data：有 `TWELVE_DATA_API_KEY` 时尝试刷新 XAU/USD，作为外盘黄金备用源
- EODHD：有 `EODHD_API_KEY` 时尝试刷新 XAUUSD.FOREX，作为外盘黄金备用源
- Tushare：有 `TUSHARE_TOKEN` 时刷新 A股指数和 ETF 日线，包括沪深300、中证500、中证1000、创业板、科创50、红利低波、黄金 ETF、有色金属 ETF、国债 ETF
- AkShare：接口层已预留，下一步补 Python 适配器

缺少 key 时不会报错，API 会在 `sourceStatus` 中标记 `skipped` 或 `todo`。
