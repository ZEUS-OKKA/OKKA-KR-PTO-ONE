import { analyze } from './pattern-engine.mjs';

function ascendingFixture() {
  const candles = [];
  let close = 100;
  for (let i = 0; i < 60; i++) {
    const support = 100 + i * 0.32;
    const open = close;
    close = i === 59 ? 122.1 : Math.max(support + 2,
      Math.min(120 - 0.5, open + Math.sin(i / 2) * 0.8));
    const volume = i === 59 ? 180 : 100;
    candles.push({
      timestamp: i * 3600000,
      open,
      high: Math.max(open, close) + 0.5,
      low: Math.min(open, close) - 0.5,
      close,
      volume
    });
  }
  return candles;
}

if (process.argv.includes('--self-test')) {
  const result = analyze(ascendingFixture());
  console.log(JSON.stringify({ test: 'closed-candle-analysis', result }, null, 2));
}
