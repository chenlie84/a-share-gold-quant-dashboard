export const rawMarket = {
  updatedAt: "2026-04-20 15:00",
  assets: [
    { code: "000001", name: "上证指数", group: "A股宽基", price: "3,122", change: 0.0036, note: "大盘基准" },
    { code: "000300", name: "沪深300", group: "A股宽基", price: "3,684", change: 0.0042, note: "估值修复" },
    { code: "000905", name: "中证500", group: "A股宽基", price: "5,428", change: -0.0018, note: "量能不足" },
    { code: "000852", name: "中证1000", group: "A股宽基", price: "5,816", change: 0.0093, note: "弹性回升" },
    { code: "399006", name: "创业板指", group: "A股宽基", price: "1,928", change: 0.0076, note: "成长反弹" },
    { code: "000688", name: "科创50", group: "A股宽基", price: "842", change: 0.0122, note: "科技修复" },
    { code: "000922", name: "红利低波", group: "防守资产", price: "3,012", change: -0.0006, note: "底仓稳定" },
    { code: "518880", name: "黄金 ETF", group: "黄金", price: "5.82", change: 0.0114, note: "趋势强" },
    { code: "AU9999", name: "人民币金", group: "黄金", price: "566.4", change: 0.0088, note: "避险支撑" },
    { code: "XAUUSD", name: "COMEX 黄金", group: "黄金", price: "2,438", change: 0.0102, note: "外盘共振" },
    { code: "512400", name: "有色金属 ETF", group: "资源", price: "1.19", change: 0.0068, note: "金铜联动" },
    { code: "511010", name: "国债 ETF", group: "现金替代", price: "122.7", change: 0.0002, note: "避险底仓" },
    { code: "DXY", name: "美元指数", group: "宏观", price: "103.2", change: -0.0021, note: "利好黄金" }
  ],
  macro: {
    realRate: 1.74,
    realRateChangeBp: -5,
    dxyMomentum: -0.21,
    chinaLiquidityImpulse: 0.18,
    ashareTurnoverCnyBn: 926,
    industryBreadth: 0.58,
    ashareGoldCorrelation: -0.22,
    volatilityPressure: 0.43
  }
};

export const viewBlueprints = {
  blend: {
    label: "股金联动",
    verdict: "黄金防守占优，A股结构进攻",
    tone: "gold",
    copy: "A股整体估值修复但流动性信号未完全确认，黄金仍处在强避险与实际利率下行的有利区间。组合层面更适合用黄金做底仓防守，同时精选 A股高景气与红利资产。",
    regime: "避险升温",
    target: { ashare: 52, gold: 28, bond: 12, cash: 8 },
    riskBudget: "中性偏稳",
    confidence: 78,
    var: 1.35,
    metricCodes: ["000001", "000300", "000905", "518880", "AU9999"],
    factorWeights: {
      ashareTrend: 0.18,
      goldTrend: 0.23,
      liquidity: 0.14,
      valuation: 0.14,
      macroPressure: 0.16,
      volatility: 0.15
    }
  },
  ashare: {
    label: "A股择时",
    verdict: "结构性做多，等待量能确认",
    tone: "green",
    copy: "A股处在估值修复窗口，但指数级别的大仓位信号尚未完全打开。当前更适合从行业景气与资金边际改善处入手，使用分批加仓和回撤约束。",
    regime: "复苏扩张",
    target: { ashare: 65, gold: 15, bond: 10, cash: 10 },
    riskBudget: "进攻中性",
    confidence: 72,
    var: 1.62,
    metricCodes: ["000001", "000300", "000852", "000688", "TURNOVER"],
    factorWeights: {
      ashareTrend: 0.24,
      liquidity: 0.2,
      valuation: 0.19,
      breadth: 0.17,
      macroPressure: 0.1,
      goldTrend: 0.1
    }
  },
  gold: {
    label: "黄金信号",
    verdict: "趋势多头，谨防高位波动",
    tone: "gold",
    copy: "黄金的趋势和避险因子仍然强，但短线拥挤度上升。适合保留核心仓，新增资金用回踩确认，不在波动放大日追涨。",
    regime: "避险升温",
    target: { ashare: 38, gold: 35, bond: 17, cash: 10 },
    riskBudget: "防守",
    confidence: 81,
    var: 1.18,
    metricCodes: ["XAUUSD", "AU9999", "518880", "DXY", "REAL_RATE"],
    factorWeights: {
      goldTrend: 0.26,
      realRate: 0.2,
      dollar: 0.14,
      safeHaven: 0.18,
      crowding: 0.12,
      ashareTrend: 0.1
    }
  }
};

export const regimes = [
  ["复苏扩张", "增长动能上行，风险偏好改善，权益资产占优。"],
  ["避险升温", "不确定性上升，黄金和现金流资产占优。"],
  ["震荡消化", "趋势不足，适合低换手与区间再平衡。"],
  ["流动性收缩", "估值承压，优先控制回撤和仓位暴露。"]
];

export const watchlist = [
  ["510300", "沪深300 ETF", "观察", "放量站上 40D 后加仓"],
  ["159915", "创业板 ETF", "进攻", "只做小仓右侧确认"],
  ["518880", "黄金 ETF", "持有", "20D 趋势未破"],
  ["512400", "有色金属 ETF", "观察", "跟随金铜比变化"],
  ["511010", "国债 ETF", "防守", "权益回撤时提高占比"]
];

export const stressScenarios = [
  { name: "美元反弹 +1.5%", ashare: -1.2, gold: -2.6, bond: 0.2, cash: 0 },
  { name: "A股放量突破", ashare: 3.4, gold: -0.8, bond: -0.1, cash: 0 },
  { name: "地缘风险升温", ashare: -2.8, gold: 4.6, bond: 0.5, cash: 0 },
  { name: "流动性收缩", ashare: -4.1, gold: -1.4, bond: 0.8, cash: 0 }
];
