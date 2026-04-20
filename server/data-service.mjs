import fs from "node:fs/promises";
import path from "node:path";
import { rawMarket } from "../src/market-data.js";
import { defaultPortfolio, getAssets } from "../src/strategy-engine.js";

const cacheDir = path.resolve(process.env.DATA_CACHE_DIR || ".data");
const portfolioFile = path.join(cacheDir, "portfolio.json");
const memory = new Map();
const tushareIndexMap = new Map([
  ["000001", "000001.SH"],
  ["000300", "000300.SH"],
  ["000905", "000905.SH"],
  ["000852", "000852.SH"],
  ["399006", "399006.SZ"],
  ["000688", "000688.SH"],
  ["000922", "000922.CSI"]
]);
const tushareFundMap = new Map([
  ["518880", "518880.SH"],
  ["512400", "512400.SH"],
  ["511010", "511010.SH"]
]);
const eastmoneySecidMap = new Map([
  ["000001", "1.000001"],
  ["000300", "1.000300"],
  ["000905", "1.000905"],
  ["000852", "1.000852"],
  ["399006", "0.399006"],
  ["000688", "1.000688"],
  ["518880", "1.518880"],
  ["512400", "1.512400"],
  ["511010", "1.511010"]
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function nowIsoMinute() {
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

async function ensureCacheDir() {
  await fs.mkdir(cacheDir, { recursive: true });
}

async function readFileCache(name, maxAgeMs) {
  try {
    const file = path.join(cacheDir, `${name}.json`);
    const stat = await fs.stat(file);
    if (Date.now() - stat.mtimeMs > maxAgeMs) return null;
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
}

async function writeFileCache(name, payload) {
  await ensureCacheDir();
  await fs.writeFile(path.join(cacheDir, `${name}.json`), JSON.stringify(payload, null, 2));
}

function normalizePortfolioInput(input = {}) {
  const keys = ["ashare", "gold", "bond", "cash"];
  const next = {};
  for (const key of keys) {
    const number = Number(input[key]);
    next[key] = Number.isFinite(number) ? Math.max(0, Math.min(100, Math.round(number))) : defaultPortfolio[key];
  }
  return next;
}

export async function getPortfolio() {
  try {
    const payload = JSON.parse(await fs.readFile(portfolioFile, "utf8"));
    return normalizePortfolioInput(payload);
  } catch {
    return { ...defaultPortfolio };
  }
}

export async function savePortfolio(input) {
  const portfolio = normalizePortfolioInput(input);
  await ensureCacheDir();
  await fs.writeFile(portfolioFile, JSON.stringify(portfolio, null, 2));
  return portfolio;
}

function extractPercent(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const value = Number(String(match[1]).replace("%", ""));
      if (Number.isFinite(value)) return Math.max(0, Math.min(100, Math.round(value)));
    }
  }
  return null;
}

export function parsePortfolioText(text = "") {
  const normalized = text
    .replace(/[，,]/g, " ")
    .replace(/[：:]/g, " ")
    .replace(/\s+/g, " ");
  const portfolio = {
    ashare: extractPercent(normalized, [
      /(?:A股|股票|权益|沪深|基金).*?(\d+(?:\.\d+)?)\s*%?/i,
      /(\d+(?:\.\d+)?)\s*%?\s*(?:A股|股票|权益|沪深|基金)/i
    ]),
    gold: extractPercent(normalized, [
      /(?:黄金|金|Gold|XAU).*?(\d+(?:\.\d+)?)\s*%?/i,
      /(\d+(?:\.\d+)?)\s*%?\s*(?:黄金|Gold|XAU)/i
    ]),
    bond: extractPercent(normalized, [
      /(?:短债|债券|债基|国债|Bond).*?(\d+(?:\.\d+)?)\s*%?/i,
      /(\d+(?:\.\d+)?)\s*%?\s*(?:短债|债券|债基|国债|Bond)/i
    ]),
    cash: extractPercent(normalized, [
      /(?:现金|货币|余额|Cash).*?(\d+(?:\.\d+)?)\s*%?/i,
      /(\d+(?:\.\d+)?)\s*%?\s*(?:现金|货币|余额|Cash)/i
    ])
  };
  const merged = awaitSafePortfolio(portfolio);
  const found = Object.values(portfolio).some((value) => value !== null);
  return found ? merged : null;
}

function awaitSafePortfolio(partial) {
  const current = { ...defaultPortfolio };
  for (const key of ["ashare", "gold", "bond", "cash"]) {
    if (partial[key] !== null && partial[key] !== undefined) current[key] = partial[key];
  }
  return normalizePortfolioInput(current);
}

export async function recognizePortfolioImage(buffer) {
  let text = "";
  try {
    const { recognize } = await import("tesseract.js");
    const result = await recognize(buffer, "chi_sim+eng");
    text = result?.data?.text || "";
  } catch (firstError) {
    try {
      const { recognize } = await import("tesseract.js");
      const result = await recognize(buffer, "eng");
      text = result?.data?.text || "";
    } catch (secondError) {
      throw new Error(`本地 OCR 不可用：${secondError.message || firstError.message}`);
    }
  }
  const portfolio = parsePortfolioText(text);
  if (portfolio) await savePortfolio(portfolio);
  return {
    status: portfolio ? "recognized" : "text_only",
    portfolio,
    text
  };
}

async function withCache(name, maxAgeMs, loader) {
  const hit = memory.get(name);
  if (hit && Date.now() - hit.time < maxAgeMs) return hit.payload;

  const fileHit = await readFileCache(name, maxAgeMs);
  if (fileHit) {
    memory.set(name, { time: Date.now(), payload: fileHit });
    return fileHit;
  }

  const payload = await loader();
  memory.set(name, { time: Date.now(), payload });
  await writeFileCache(name, payload);
  return payload;
}

async function fetchJson(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

async function postJson(url, body, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.msg || payload.error || `HTTP ${response.status}`);
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

function updateAsset(market, code, patch) {
  const asset = market.assets.find((item) => item.code === code);
  if (!asset) return;
  Object.assign(asset, patch);
}

function markUnavailableFallbacks(market) {
  const originalNotes = new Map(rawMarket.assets.map((asset) => [asset.code, asset.note]));
  for (const asset of market.assets) {
    if (asset.note !== originalNotes.get(asset.code)) continue;
    asset.price = "--";
    asset.change = NaN;
    asset.note = "真实数据源未更新";
    asset.unavailable = true;
  }
}

function formatCnNumber(value, digits = 2) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return number.toLocaleString("zh-CN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  });
}

function firstFinite(...values) {
  for (const value of values) {
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return NaN;
}

function formatEastmoneyTime(timestamp) {
  const number = Number(timestamp);
  if (!Number.isFinite(number) || number <= 0) return "";
  const date = new Date(number * 1000);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${month}-${day} ${hour}:${minute}`;
}

function eastmoneyNumber(value, scale = 2) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < -1e20) return NaN;
  return number / (10 ** Number(scale || 2));
}

function eastmoneyPrice(code, value, scale) {
  if (code.startsWith("51")) return eastmoneyNumber(value, 3);
  return eastmoneyNumber(value, scale);
}

function quoteDigits(code, price) {
  if (code.startsWith("51")) return price >= 100 ? 2 : 3;
  return price >= 100 ? 0 : 2;
}

function parseTushareRows(payload) {
  if (payload.code !== 0) {
    throw new Error(payload.msg || `Tushare code ${payload.code}`);
  }
  const fields = payload.data?.fields || [];
  const items = payload.data?.items || [];
  return items.map((item) => Object.fromEntries(fields.map((field, index) => [field, item[index]])));
}

async function tushareQuery(apiName, params, fields) {
  const token = process.env.TUSHARE_TOKEN;
  if (!token) throw new Error("missing TUSHARE_TOKEN");
  const payload = await postJson("https://api.tushare.pro", {
    api_name: apiName,
    token,
    params,
    fields
  });
  return parseTushareRows(payload);
}

async function fetchTushareDaily(apiName, tsCode) {
  return tushareQuery(apiName, { ts_code: tsCode, limit: 2 }, "ts_code,trade_date,close,pct_chg");
}

async function applyTushareMarket(market, sourceStatus) {
  if (!process.env.TUSHARE_TOKEN) {
    sourceStatus.push({ source: "tushare", status: "skipped", reason: "missing TUSHARE_TOKEN" });
    return;
  }

  const updates = [];
  const failures = [];
  const tasks = [
    ...Array.from(tushareIndexMap.entries()).map(([code, tsCode]) => ({ code, tsCode, api: "index_daily" })),
    ...Array.from(tushareFundMap.entries()).map(([code, tsCode]) => ({ code, tsCode, api: "fund_daily" }))
  ];

  await Promise.all(tasks.map(async ({ code, tsCode, api }) => {
    try {
      const rows = await fetchTushareDaily(api, tsCode);
      const latest = rows[0];
      if (!latest) throw new Error("empty daily rows");
      const close = Number(latest.close);
      const pct = Number(latest.pct_chg);
      if (!Number.isFinite(close)) throw new Error("missing close");
      updateAsset(market, code, {
        price: formatCnNumber(close, close >= 100 ? 0 : 2),
        change: Number.isFinite(pct) ? pct / 100 : 0,
        note: `Tushare ${latest.trade_date || ""}`.trim()
      });
      updates.push(code);
    } catch (error) {
      failures.push(`${code}:${error.message}`);
    }
  }));

  sourceStatus.push({
    source: "tushare",
    status: updates.length ? (failures.length ? "partial" : "ok") : "fallback",
    updated: updates.length,
    failed: failures.length,
    reason: failures.slice(0, 4).join("; ") || "daily market data refreshed"
  });
}

async function fetchEastmoneyQuote(secid) {
  const fields = "f43,f57,f58,f60,f169,f170,f152,f86";
  const url = new URL("https://push2.eastmoney.com/api/qt/stock/get");
  url.searchParams.set("secid", secid);
  url.searchParams.set("fields", fields);
  const payload = await fetchJson(url, 7000);
  if (!payload.data) throw new Error("empty quote");
  return payload.data;
}

async function applyEastmoneyRealtime(market, sourceStatus) {
  const updates = [];
  const failures = [];

  await Promise.all(Array.from(eastmoneySecidMap.entries()).map(async ([code, secid]) => {
    try {
      const quote = await fetchEastmoneyQuote(secid);
      const scale = Number(quote.f152 || 2);
      const price = eastmoneyPrice(code, quote.f43, scale);
      const pct = eastmoneyNumber(quote.f170, 2);
      if (!Number.isFinite(price)) throw new Error("missing realtime price");
      updateAsset(market, code, {
        price: formatCnNumber(price, quoteDigits(code, price)),
        change: Number.isFinite(pct) ? pct / 100 : 0,
        note: `东方财富 ${formatEastmoneyTime(quote.f86)}`.trim()
      });
      updates.push(code);
    } catch (error) {
      failures.push(`${code}:${error.message}`);
    }
  }));

  sourceStatus.push({
    source: "eastmoney",
    status: updates.length ? (failures.length ? "partial" : "ok") : "fallback",
    updated: updates.length,
    failed: failures.length,
    reason: failures.slice(0, 4).join("; ") || "realtime quote refreshed"
  });
}

async function applyAlphaVantageGold(market, sourceStatus) {
  const key = process.env.ALPHA_VANTAGE_API_KEY;
  if (!key) {
    sourceStatus.push({ source: "alpha_vantage", status: "skipped", reason: "missing ALPHA_VANTAGE_API_KEY" });
    return;
  }

  try {
    const url = new URL("https://www.alphavantage.co/query");
    url.searchParams.set("function", "CURRENCY_EXCHANGE_RATE");
    url.searchParams.set("from_currency", "XAU");
    url.searchParams.set("to_currency", "USD");
    url.searchParams.set("apikey", key);
    const payload = await fetchJson(url);
    const rate = payload["Realtime Currency Exchange Rate"];
    const price = Number(rate?.["5. Exchange Rate"]);
    if (!Number.isFinite(price)) throw new Error("missing XAU/USD exchange rate");
    updateAsset(market, "XAUUSD", {
      price: price.toLocaleString("en-US", { maximumFractionDigits: 1 }),
      note: "Alpha Vantage"
    });
    sourceStatus.push({ source: "alpha_vantage", status: "ok", series: "XAU/USD" });
  } catch (error) {
    sourceStatus.push({ source: "alpha_vantage", status: "fallback", reason: error.message });
  }
}

async function applyTwelveDataGold(market, sourceStatus) {
  const key = process.env.TWELVE_DATA_API_KEY;
  if (!key) {
    sourceStatus.push({ source: "twelve_data", status: "skipped", reason: "missing TWELVE_DATA_API_KEY" });
    return;
  }

  try {
    const url = new URL("https://api.twelvedata.com/quote");
    url.searchParams.set("symbol", "XAU/USD");
    url.searchParams.set("apikey", key);
    const payload = await fetchJson(url);
    if (payload.status === "error") throw new Error(payload.message || "Twelve Data error");
    const price = Number(payload.close || payload.price);
    const pct = Number(payload.percent_change);
    if (!Number.isFinite(price)) throw new Error("missing XAU/USD close");
    updateAsset(market, "XAUUSD", {
      price: price.toLocaleString("en-US", { maximumFractionDigits: 1 }),
      change: Number.isFinite(pct) ? pct / 100 : 0,
      note: "Twelve Data"
    });
    sourceStatus.push({ source: "twelve_data", status: "ok", series: "XAU/USD" });
  } catch (error) {
    sourceStatus.push({ source: "twelve_data", status: "fallback", reason: error.message });
  }
}

async function applyEodhdGold(market, sourceStatus) {
  const key = process.env.EODHD_API_KEY;
  if (!key) {
    sourceStatus.push({ source: "eodhd", status: "skipped", reason: "missing EODHD_API_KEY" });
    return;
  }

  try {
    const url = new URL("https://eodhd.com/api/real-time/XAUUSD.FOREX");
    url.searchParams.set("api_token", key);
    url.searchParams.set("fmt", "json");
    const payload = await fetchJson(url);
    const price = firstFinite(payload.close, payload.previousClose, payload.price);
    const pct = firstFinite(payload.change_p, payload.change_p_percent, payload.change);
    if (!Number.isFinite(price)) throw new Error(payload.message || "missing XAUUSD.FOREX close");
    const current = market.assets.find((item) => item.code === "XAUUSD");
    if (!["Twelve Data", "Alpha Vantage"].includes(current?.note)) {
      updateAsset(market, "XAUUSD", {
        price: price.toLocaleString("en-US", { maximumFractionDigits: 1 }),
        change: Number.isFinite(pct) ? pct / 100 : 0,
        note: "EODHD"
      });
    }
    sourceStatus.push({ source: "eodhd", status: "ok", series: "XAUUSD.FOREX" });
  } catch (error) {
    sourceStatus.push({ source: "eodhd", status: "fallback", reason: error.message });
  }
}

async function fetchFredSeries(seriesId) {
  const key = process.env.FRED_API_KEY;
  if (!key) return null;
  const url = new URL("https://api.stlouisfed.org/fred/series/observations");
  url.searchParams.set("series_id", seriesId);
  url.searchParams.set("api_key", key);
  url.searchParams.set("file_type", "json");
  url.searchParams.set("sort_order", "desc");
  url.searchParams.set("limit", "8");
  const payload = await fetchJson(url);
  const values = (payload.observations || [])
    .map((item) => Number(item.value))
    .filter((value) => Number.isFinite(value));
  return values.length >= 2 ? values : null;
}

async function applyFredMacro(market, sourceStatus) {
  if (!process.env.FRED_API_KEY) {
    sourceStatus.push({ source: "fred", status: "skipped", reason: "missing FRED_API_KEY" });
    return;
  }

  try {
    const values = await fetchFredSeries("DFII10");
    if (!values) throw new Error("missing DFII10 observations");
    market.macro.realRate = values[0];
    market.macro.realRateChangeBp = Math.round((values[0] - values[1]) * 100);
    sourceStatus.push({ source: "fred", status: "ok", series: "DFII10" });
  } catch (error) {
    sourceStatus.push({ source: "fred", status: "fallback", reason: error.message });
  }
}

export async function getMarketSnapshot({ force = false } = {}) {
  const maxAgeMs = force ? 0 : 15 * 60 * 1000;
  return withCache("market-snapshot", maxAgeMs, async () => {
    const market = clone(rawMarket);
    const sourceStatus = [
      { source: "local_scaffold", status: "metadata_only", reason: "names and groups only; prices require live sources" },
      { source: "akshare", status: "todo", reason: "Python adapter not enabled yet" }
    ];

    market.updatedAt = nowIsoMinute();
    await applyTushareMarket(market, sourceStatus);
    await applyEastmoneyRealtime(market, sourceStatus);
    await applyTwelveDataGold(market, sourceStatus);
    await applyAlphaVantageGold(market, sourceStatus);
    await applyEodhdGold(market, sourceStatus);
    await applyFredMacro(market, sourceStatus);
    markUnavailableFallbacks(market);

    return {
      market,
      assets: getAssets(market),
      sourceStatus,
      generatedAt: new Date().toISOString()
    };
  });
}
