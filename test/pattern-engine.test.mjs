import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, validateCandles, detectPatterns, timeframeMetrics, quantSummary } from '../src/analysis-engine.mjs';
import { fetchBinanceKlines, normalizeSymbol } from '../src/binance.mjs';

function makeCandles(closePattern) {
  return closePattern.map((close, i) => ({
    timestamp: i * 3600000,
    open: close - 0.4,
    high: close + 0.8,
    low: close - 0.8,
    close,
    volume: i === closePattern.length - 1 ? 180 : 100
  }));
}

test('rejects invalid OHLCV input', () => {
  const invalid = makeCandles(Array(25).fill(100));
  invalid[10].low = 0;
  assert.throws(() => validateCandles(invalid), /Invalid OHLCV/);
});

test('requires a minimum closed-candle history', () => {
  assert.throws(() => validateCandles(makeCandles(Array(24).fill(100))), /25 closed candles/);
});

test('never reports an uncalibrated probability', () => {
  const prices = Array.from({ length: 60 }, (_, i) => {
    if (i === 59) return 122.1;
    return 100 + i * 0.32 + (i % 10 < 5 ? 1.5 : -1.5);
  });
  const result = analyze(makeCandles(prices));
  assert.equal(result.probability, null);
  assert.equal(Array.isArray(result.scenarios), true);
});

test('distinguishes explicit simulation candles from live market output', () => {
  const result = analyze(makeCandles(Array.from({ length: 60 }, (_, i) => 100 + i * 0.1)));
  assert.equal(result.probability, null);
  assert.ok(['insufficient-pivots', 'no-confirmed-triangle', 'developing'].includes(result.status));
});

test('uses Binance public response format and normalizes symbols', async () => {
  const responseRows = Array.from({ length: 25 }, (_, i) => [
    i * 3600000, '100', '101', '99', '100.5', '10'
  ]);
  const fetchImpl = async () => ({ ok: true, json: async () => responseRows });
  const candles = await fetchBinanceKlines({
    symbol: ' btc/usdt ',
    interval: '1h',
    limit: 25,
    fetchImpl
  });
  assert.equal(normalizeSymbol(' btc/usdt '), 'BTCUSDT');
  assert.equal(candles.length, 25);
  assert.equal(candles[0].close, 100.5);
});
