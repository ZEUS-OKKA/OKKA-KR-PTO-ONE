const BINANCE_FUTURES_URL = 'https://fapi.binance.com/fapi/v1/klines';
const BINANCE_PREMIUM_URL = 'https://fapi.binance.com/fapi/v1/premiumIndex';
const BINANCE_OPEN_INTEREST_URL = 'https://fapi.binance.com/fapi/v1/openInterest';
const BINANCE_TICKER_URL = 'https://fapi.binance.com/fapi/v1/ticker/24hr';
const ALLOWED_INTERVALS = new Set([
  '15m', '1h', '4h', '1d'
]);
const PROVIDERS = [
  {
    name: 'Binance',
    buildUrl({ symbol, interval, limit }) {
      const url = new URL(BINANCE_FUTURES_URL);
      url.searchParams.set('symbol', symbol);
      url.searchParams.set('interval', interval);
      url.searchParams.set('limit', String(limit));
      return url;
    },
    map(rows) {
      if (!Array.isArray(rows)) return null;
      return rows.map((row) => ({
        timestamp: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5])
      }));
    }
  },
  {
    name: 'Bitget',
    buildUrl({ symbol, interval, limit }) {
      const intervalMap = {
        '1m': '1min', '3m': '3min', '5m': '5min', '15m': '15min', '30m': '30min',
        '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6H', '12h': '12H',
        '1d': '1D', '1w': '1W', '1M': '1M'
      };
      const url = new URL('https://api.bitget.com/api/v2/mix/market/candles');
      url.searchParams.set('symbol', symbol);
      url.searchParams.set('granularity', intervalMap[interval] || '1H');
      url.searchParams.set('productType', 'USDT-FUTURES');
      url.searchParams.set('limit', String(limit));
      return url;
    },
    map(rows) {
      if (!rows?.data || !Array.isArray(rows.data)) return null;
      return rows.data.map((row) => ({
        timestamp: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5])
      }));
    }
  }
];

export function normalizeSymbol(symbol) {
  const normalized = String(symbol || 'BTCUSDT').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return normalized === 'BTCUSDT' ? normalized : 'BTCUSDT';
}

export async function fetchBinanceKlines({
  symbol = 'BTCUSDT',
  interval = '1h',
  limit = 300,
  fetchImpl = globalThis.fetch
} = {}) {
  const normalizedSymbol = normalizeSymbol(symbol);
  if (!ALLOWED_INTERVALS.has(interval)) throw new Error('Unsupported interval');
  if (!Number.isInteger(limit) || limit < 25 || limit > 1000) {
    throw new Error('Limit must be an integer between 25 and 1000');
  }
  const failures = [];
  for (const provider of PROVIDERS) {
    try {
      const url = provider.buildUrl({ symbol: normalizedSymbol, interval, limit });
      const response = await fetchImpl(url);
      if (!response.ok) {
        failures.push(`${provider.name}:${response.status}`);
        continue;
      }
      const payload = await response.json();
      const mapped = provider.map(payload);
      if (!mapped) {
        failures.push(`${provider.name}:unexpected-response`);
        continue;
      }
      const candles = mapped.filter((candle) => Number.isFinite(candle.timestamp) &&
        [candle.open, candle.high, candle.low, candle.close, candle.volume].every(Number.isFinite));
      if (candles.length >= 25) return candles;
      failures.push(`${provider.name}:insufficient-candles`);
    } catch (error) {
      failures.push(`${provider.name}:fetch-failed`);
    }
  }
  throw new Error(`Live market providers unavailable (${failures.join(', ')})`);
}

async function getJson(url, fetchImpl) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Market data returned ${response.status}`);
  return response.json();
}

export async function fetchFuturesContext(fetchImpl = globalThis.fetch) {
  const symbol = 'BTCUSDT';
  const failures = [];
  let fundingRate = null;
  let openInterest = null;
  let ticker = null;
  try {
    const premiumUrl = new URL(BINANCE_PREMIUM_URL);
    premiumUrl.searchParams.set('symbol', symbol);
    const premium = await getJson(premiumUrl, fetchImpl);
    if (Number.isFinite(Number(premium.lastFundingRate))) fundingRate = Number(premium.lastFundingRate);
  } catch (error) {
    failures.push('funding');
  }
  try {
    const oiUrl = new URL(BINANCE_OPEN_INTEREST_URL);
    oiUrl.searchParams.set('symbol', symbol);
    const oi = await getJson(oiUrl, fetchImpl);
    if (Number.isFinite(Number(oi.openInterest))) openInterest = Number(oi.openInterest);
  } catch (error) {
    failures.push('open-interest');
  }
  try {
    const tickerUrl = new URL(BINANCE_TICKER_URL);
    tickerUrl.searchParams.set('symbol', symbol);
    ticker = await getJson(tickerUrl, fetchImpl);
  } catch (error) {
    failures.push('ticker');
  }
  return {
    fundingRate,
    openInterest,
    volumeChange: Number.isFinite(Number(ticker?.priceChangePercent))
      ? Number(ticker.priceChangePercent) : null,
    quoteVolume: Number.isFinite(Number(ticker?.quoteVolume)) ? Number(ticker.quoteVolume) : null,
    unavailable: failures
  };
}
