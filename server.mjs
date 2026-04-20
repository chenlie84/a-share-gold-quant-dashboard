import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getMarketSnapshot, getPortfolio, recognizePortfolioImage, savePortfolio } from "./server/data-service.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4177);

function loadDotEnv() {
  const file = path.join(__dirname, ".env");
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Cache-Control": "no-store",
    ...headers
  });
  res.end(body);
}

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), { "Content-Type": "application/json; charset=utf-8" });
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > maxBytes) {
        reject(new Error("request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function readBuffer(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function extractMultipartFile(buffer, contentType) {
  const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)?.[1] || contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)?.[2];
  if (!boundary) throw new Error("missing multipart boundary");
  const delimiter = Buffer.from(`--${boundary}`);
  let start = buffer.indexOf(delimiter);
  while (start !== -1) {
    const next = buffer.indexOf(delimiter, start + delimiter.length);
    if (next === -1) break;
    const part = buffer.subarray(start + delimiter.length + 2, next - 2);
    const headerEnd = part.indexOf(Buffer.from("\r\n\r\n"));
    if (headerEnd !== -1) {
      const header = part.subarray(0, headerEnd).toString("utf8");
      if (/name="image"/.test(header) || /filename="/.test(header)) {
        return part.subarray(headerEnd + 4);
      }
    }
    start = next;
  }
  throw new Error("missing uploaded image");
}

async function handleApi(req, url, res) {
  const force = url.searchParams.get("force") === "1";

  if (url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      service: "a-share-gold-quant-dashboard",
      time: new Date().toISOString()
    });
    return true;
  }

  if (url.pathname === "/api/market/snapshot") {
    sendJson(res, 200, await getMarketSnapshot({ force }));
    return true;
  }

  if (url.pathname === "/api/portfolio/current" && req.method === "GET") {
    sendJson(res, 200, { portfolio: await getPortfolio() });
    return true;
  }

  if (url.pathname === "/api/portfolio/current" && req.method === "POST") {
    const body = await readBody(req);
    const payload = body ? JSON.parse(body) : {};
    sendJson(res, 200, { portfolio: await savePortfolio(payload.portfolio || payload) });
    return true;
  }

  if (url.pathname === "/api/portfolio/ocr" && req.method === "POST") {
    const body = await readBuffer(req);
    const image = extractMultipartFile(body, String(req.headers["content-type"] || ""));
    sendJson(res, 200, await recognizePortfolioImage(image));
    return true;
  }

  if (url.pathname === "/api/signals/latest") {
    sendJson(res, 410, { error: "分析信号未启用：真实训练流水线尚未完成。" });
    return true;
  }

  if (url.pathname === "/api/factors/latest") {
    sendJson(res, 410, { error: "因子接口未启用：当前不展示未训练的假因子。" });
    return true;
  }

  if (url.pathname === "/api/backtest/summary") {
    sendJson(res, 410, { error: "回测接口未启用：当前不展示模拟回测。" });
    return true;
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (url.pathname.startsWith("/api/")) {
    try {
      if (await handleApi(req, url, res)) return;
      sendJson(res, 404, { error: "API not found" });
    } catch (error) {
      sendJson(res, 500, {
        error: error.message || "API failed"
      });
    }
    return;
  }

  const route = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const file = path.normalize(path.join(__dirname, route));

  if (!file.startsWith(__dirname)) {
    send(res, 403, "Forbidden", { "Content-Type": "text/plain; charset=utf-8" });
    return;
  }

  fs.readFile(file, (error, data) => {
    if (error) {
      send(res, 404, "Not found", { "Content-Type": "text/plain; charset=utf-8" });
      return;
    }
    send(res, 200, data, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  });
});

server.listen(port, () => {
  console.log(`A股 + 黄金量化看板已启动: http://localhost:${port}`);
});
