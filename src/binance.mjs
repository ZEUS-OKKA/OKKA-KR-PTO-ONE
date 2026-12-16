const BINANCE_SPOT_URL = 'https://api.binance.com/api/v3/klines';
const ALLOWED_INTERVALS = new Set([
  '1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h',
  '1d', '3d', '1w', '1M'
]);
const PROVIDERS = [
  {
    name: 'Binance',
    buildUrl({ symbol, interval, limit }) {
      const url = new URL(BINANCE_SPOT_URL);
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
      const url = new URL('https://api.bitget.com/api/v2/spot/market/candles');
      url.searchParams.set('symbol', symbol);
      url.searchParams.set('granularity', intervalMap[interval] || '1H');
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
  return String(symbol || 'BTCUSDT').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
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
