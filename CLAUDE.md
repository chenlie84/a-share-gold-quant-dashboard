# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A-share + Gold Quantitative Dashboard (A股 + 黄金量化看板) - A local prototype for quantitative analysis of Chinese A-share stocks and gold. The dashboard displays real-time market data, portfolio allocation, and features image OCR for portfolio recognition.

## Architecture

### Stack
- **Backend**: Pure Node.js (ES Modules), no frameworks. Uses `node:http` for server.
- **Frontend**: Vanilla JavaScript (ES Modules), no build step required.
- **OCR**: tesseract.js for local image recognition (Chinese + English).
- **Data Storage**: JSON files in `.data/` directory.

### Key Files
- `server.mjs` - HTTP server entry point, handles routing and static file serving.
- `server/data-service.mjs` - Data fetching layer with multiple external APIs.
- `src/app.js` - Frontend application logic, DOM rendering, event handlers.
- `src/market-data.js` - Market data constants, mock data, and view blueprints.
- `src/strategy-engine.js` - Portfolio utilities and asset formatting.
- `index.html` - Main HTML template.

### Data Sources (in priority order)
The backend tries multiple data sources and falls back gracefully:
1. **Eastmoney** - Real-time A-share quotes (no API key required)
2. **Tushare** - Daily A-share/ETF data (requires `TUSHARE_TOKEN`)
3. **Twelve Data** - Gold XAU/USD (requires `TWELVE_DATA_API_KEY`)
4. **Alpha Vantage** - Gold XAU/USD (requires `ALPHA_VANTAGE_API_KEY`)
5. **EODHD** - Gold XAU/USD (requires `EODHD_API_KEY`)
6. **FRED** - US real interest rate (requires `FRED_API_KEY`)

## Commands

```bash
# Install dependencies
npm install

# Start the server (default port 4177)
npm start

# Start with custom port
PORT=8080 npm start
```

## Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
TUSHARE_TOKEN=                    # A-share daily data
ALPHA_VANTAGE_API_KEY=            # Gold/forex data
FRED_API_KEY=                     # US macro data (10Y real rate)
TWELVE_DATA_API_KEY=              # Alternative gold source
EODHD_API_KEY=                    # Alternative gold source
DATA_CACHE_DIR=.data              # Cache directory (default: .data)
```

Missing keys won't cause errors - the API returns `sourceStatus` indicating which sources were skipped.

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/health` | GET | Health check |
| `/api/market/snapshot` | GET | Full market data with all sources |
| `/api/market/snapshot?force=1` | GET | Bypass cache, refresh all sources |
| `/api/portfolio/current` | GET | Get current portfolio allocation |
| `/api/portfolio/current` | POST | Save portfolio (JSON body: `{ashare, gold, bond, cash}`) |
| `/api/portfolio/ocr` | POST | Upload image for OCR recognition (multipart/form-data) |

## Data Flow

1. **Market Data**: `data-service.mjs` fetches from multiple APIs in parallel, caches results for 15 minutes.
2. **Portfolio**: Saved to `.data/portfolio.json`, normalized to ensure values are 0-100 integers.
3. **OCR**: Images processed via tesseract.js, then parsed with regex to extract percentages for each asset class.
4. **Frontend**: `app.js` polls `/api/market/snapshot` and `/api/portfolio/current` on load and refresh.

## Key Patterns

### Adding a new data source
In `server/data-service.mjs`:
1. Create `applyNewSource(market, sourceStatus)` function
2. Add to `getMarketSnapshot()` parallel execution
3. Update asset via `updateAsset(market, code, {price, change, note})`

### Adding a new asset
In `src/market-data.js`:
1. Add to `rawMarket.assets` array with code, name, group, price, change, note
2. Map code to data source in `data-service.mjs` (e.g., `tushareIndexMap`, `eastmoneySecidMap`)

### Portfolio normalization
The `normalizePortfolioInput()` function in `data-service.mjs` ensures:
- All values are integers 0-100
- Missing keys use defaults from `defaultPortfolio`
- Saved to `.data/portfolio.json`

## Important Notes

- **No build step**: Frontend is served directly as static ES modules.
- **Cache directory**: `.data/` contains `market-snapshot.json` and `portfolio.json` - these are gitignored.
- **OCR training data**: tesseract.js downloads Chinese training data on first use (~10MB).
- **API rate limits**: Free tiers apply to external data sources; caching helps avoid rate limiting.
- **Disabled endpoints**: `/api/signals/latest`, `/api/factors/latest`, `/api/backtest/summary` return 410 - these require trained models not yet implemented.
