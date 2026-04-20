import { getAssets } from "./strategy-engine.js";

let activeMarket = null;
let latestSourceStatus = [];
let currentPortfolio = null;

function pctClass(value) {
  return String(value).includes("-") ? "red" : "green";
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}

function portfolioTotal(portfolio) {
  return ["ashare", "gold", "bond", "cash"].reduce((sum, key) => sum + Number(portfolio?.[key] || 0), 0);
}

async function loadDashboardData({ force = false } = {}) {
  const [marketPayload, portfolioPayload] = await Promise.all([
    fetchJson(`/api/market/snapshot${force ? "?force=1" : ""}`),
    fetchJson("/api/portfolio/current")
  ]);
  activeMarket = marketPayload.market;
  latestSourceStatus = marketPayload.sourceStatus || [];
  currentPortfolio = portfolioPayload.portfolio;
}

async function render(options = {}) {
  try {
    await loadDashboardData(options);
    renderSidebar();
    renderTape();
    renderStatusPanel();
    renderPortfolioForm();
    renderAssets();
  } catch (error) {
    renderError(error);
  }
}

function renderError(error) {
  document.getElementById("signalPanel").innerHTML = `
    <div>
      <div class="signal-kicker">DATA ERROR</div>
      <div class="signal-title red">数据加载失败</div>
      <p class="signal-copy">${error.message || "后台接口不可用"}</p>
    </div>
  `;
}

function renderSidebar() {
  const portfolio = currentPortfolio || { ashare: 0, gold: 0, bond: 0, cash: 0 };
  document.getElementById("sideRegime").textContent = "我的仓位";
  document.getElementById("sideRegimeNote").textContent = `合计 ${portfolioTotal(portfolio)}%`;
  document.getElementById("sideAllocation").innerHTML = [
    ["A股", portfolio.ashare, "green"],
    ["黄金", portfolio.gold, "gold"],
    ["短债", portfolio.bond, "cyan"],
    ["现金", portfolio.cash, "violet"]
  ].map(([name, value, tone]) => `
    <div class="alloc-row">
      <span>${name}</span>
      <div class="alloc-bar"><i class="${tone}-bg" style="width:${Math.max(3, value)}%"></i></div>
      <strong>${value}%</strong>
    </div>
  `).join("");

  const status = latestSourceStatus.map((item) => `${item.source}:${item.status}`).join(" · ");
  const box = document.querySelector(".side-box p");
  if (box) box.textContent = status || "等待行情接口";
}

function marketMetrics() {
  const codes = ["000001", "000300", "000905", "518880", "XAUUSD"];
  return codes
    .map((code) => activeMarket?.assets?.find((item) => item.code === code))
    .filter(Boolean)
    .map((asset) => [
      asset.name,
      asset.price,
      `${asset.change > 0 ? "+" : ""}${(asset.change * 100).toFixed(2)}%`,
      asset.group === "黄金" ? "gold" : pctClass(asset.change)
    ]);
}

function renderTape() {
  document.getElementById("marketTape").innerHTML = marketMetrics().map(([label, value, change, tone]) => `
    <div class="tape-item">
      <span>${label}</span>
      <strong>${value}</strong>
      <em class="${tone}">${change}</em>
    </div>
  `).join("");
}

function renderStatusPanel() {
  const realSources = latestSourceStatus.filter((item) => !["local_seed", "akshare"].includes(item.source));
  const okSources = realSources.filter((item) => item.status === "ok" || item.status === "partial");
  document.getElementById("signalPanel").innerHTML = `
    <div>
      <div class="signal-kicker">REAL DATA · ${activeMarket?.updatedAt || ""}</div>
      <div class="signal-title green">真实行情已接入</div>
      <p class="signal-copy">当前页面只展示真实行情源、你的仓位和截图识别结果。尚未接入真实训练流水线的分析模块已下线。</p>
    </div>
    <div class="signal-stats">
      <div class="stat-box">
        <span>可用数据源</span>
        <strong>${okSources.length}</strong>
        <span>${okSources.map((item) => item.source).join(" / ") || "无"}</span>
      </div>
      <div class="stat-box">
        <span>A股行情</span>
        <strong>${latestSourceStatus.find((item) => item.source === "eastmoney")?.status || "—"}</strong>
        <span>东方财富实时/准实时</span>
      </div>
      <div class="stat-box">
        <span>日线备份</span>
        <strong>${latestSourceStatus.find((item) => item.source === "tushare")?.status || "—"}</strong>
        <span>Tushare EOD</span>
      </div>
      <div class="stat-box">
        <span>宏观/黄金</span>
        <strong>${latestSourceStatus.find((item) => item.source === "fred")?.status || "—"} / ${latestSourceStatus.find((item) => item.source === "twelve_data")?.status || "—"}</strong>
        <span>FRED / Twelve Data</span>
      </div>
    </div>
  `;
}

function renderPortfolioForm() {
  const portfolio = currentPortfolio || { ashare: 0, gold: 0, bond: 0, cash: 0 };
  const form = document.getElementById("portfolioForm");
  if (!form) return;
  for (const key of ["ashare", "gold", "bond", "cash"]) {
    const input = form.elements[key];
    if (input && document.activeElement !== input) input.value = portfolio[key] ?? 0;
  }
  const total = portfolioTotal(portfolio);
  const chip = document.getElementById("portfolioTotalChip");
  if (chip) {
    chip.textContent = `${total}%`;
    chip.classList.toggle("red", total !== 100);
  }
  const note = document.getElementById("portfolioNote");
  if (note) {
    note.textContent = total === 100
      ? "当前仓位已保存。"
      : `当前合计 ${total}%，建议调整到 100%。`;
  }
}

async function savePortfolioFromForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const portfolio = Object.fromEntries(["ashare", "gold", "bond", "cash"].map((key) => [key, Number(form.elements[key].value || 0)]));
  const note = document.getElementById("portfolioNote");
  try {
    if (note) note.textContent = "正在保存仓位…";
    const payload = await fetchJson("/api/portfolio/current", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ portfolio })
    });
    currentPortfolio = payload.portfolio;
    if (note) note.textContent = "仓位已保存。";
    await render({ force: true });
  } catch (error) {
    if (note) note.textContent = error.message || "仓位保存失败";
  }
}

async function uploadPortfolioImage(event) {
  event.preventDefault();
  const input = document.getElementById("portfolioImageInput");
  const out = document.getElementById("ocrResult");
  if (!input?.files?.[0]) {
    out.textContent = "请选择一张持仓截图。";
    return;
  }
  const form = new FormData();
  form.append("image", input.files[0]);
  out.textContent = "正在识别图片，本地 OCR 可能需要十几秒…";
  try {
    const payload = await fetchJson("/api/portfolio/ocr", {
      method: "POST",
      body: form
    });
    out.textContent = [
      `识别状态：${payload.status}`,
      `识别仓位：${JSON.stringify(payload.portfolio)}`,
      "",
      "OCR 文本：",
      payload.text || ""
    ].join("\n");
    if (payload.portfolio) {
      currentPortfolio = payload.portfolio;
      await render({ force: true });
    }
  } catch (error) {
    out.textContent = error.message || "图片识别失败";
  }
}

function renderAssets() {
  const board = document.getElementById("assetBoard");
  board.innerHTML = `
    <div class="asset-grid">
      ${getAssets(activeMarket || undefined).map(([name, change, note, tone]) => `
        <div class="asset-card">
          <span>${name}</span>
          <strong class="${tone}">${change}</strong>
          <small>${note}</small>
        </div>
      `).join("")}
    </div>
  `;
}

document.getElementById("refreshBtn").addEventListener("click", () => render({ force: true }));
document.getElementById("portfolioForm")?.addEventListener("submit", savePortfolioFromForm);
document.getElementById("portfolioUploadForm")?.addEventListener("submit", uploadPortfolioImage);

render();
