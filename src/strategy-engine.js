import { rawMarket } from "./market-data.js";

export const defaultPortfolio = { ashare: 45, gold: 25, bond: 20, cash: 10 };

function formatPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "--";
  const prefix = number > 0 ? "+" : "";
  return `${prefix}${(number * 100).toFixed(2)}%`;
}

function colorForChange(value, group) {
  if (group === "黄金") return "gold";
  const number = Number(value);
  if (number > 0.006) return "green";
  if (number < 0) return "red";
  return "cyan";
}

export function getAssets(market = rawMarket) {
  return market.assets.map((asset) => [
    asset.name,
    asset.unavailable ? "--" : formatPercent(asset.change),
    asset.note,
    asset.unavailable ? "cyan" : colorForChange(asset.change, asset.group)
  ]);
}
