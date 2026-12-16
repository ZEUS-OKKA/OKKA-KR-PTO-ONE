// Research-only market structure engine. Closed candles only.
// Confidence is intentionally null until an out-of-sample calibration exists.
export function validateCandles(candles, minimum = 25) {
  if (!Array.isArray(candles) || candles.length < minimum) {
    throw new Error(`At least ${minimum} closed candles required`);
  }
  for (const candle of candles) {
    const values = [candle.open, candle.high, candle.low, candle.close, candle.volume];
    if (!values.every(Number.isFinite) || candle.low <= 0 ||
        candle.high < Math.max(candle.open, candle.close) ||
        candle.low > Math.min(candle.open, candle.close) || candle.volume < 0) {
      throw new Error('Invalid OHLCV');
    }
  }
}

export function findPivots(candles, window = 5) {
  const left = Math.floor(window / 2);
  const right = window - left;
  const highs = [];
  const lows = [];
  for (let i = left; i < candles.length - right; i++) {
    const neighbors = candles.slice(i - left, i + right + 1);
    if (neighbors.every((candle) => candle.high <= candles[i].high)) {
      highs.push({ index: i, price: candles[i].high });
    }
    if (neighbors.every((candle) => candle.low >= candles[i].low)) {
      lows.push({ index: i, price: candles[i].low });
    }
  }
  return { highs, lows };
}

function linearSlope(points) {
  if (points.length < 2) return null;
  const first = points.at(-2);
  const last = points.at(-1);
  return (last.price - first.price) / (last.index - first.index);
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function analyze(candles) {
  validateCandles(candles);
  const history = candles.slice(0, -1);
  const latest = candles.at(-1);
  const n = history.length;
  const { highs, lows } = findPivots(history);
  if (highs.length < 2 || lows.length < 2) {
    return {
      pattern: null,
      status: 'insufficient-pivots',
      price: latest.close,
      scenarios: [],
      probability: null
    };
  }

  const resistance = average(highs.slice(-3).map((pivot) => pivot.price));
  const recentLows = lows.slice(-3);
  const risingSlope = linearSlope(recentLows);
  const support = recentLows.at(-1).price +
    (risingSlope ?? 0) * (n - recentLows.at(-1).index);
  const highTolerance = 0.018 * resistance;
  const flatResistance = Math.abs(highs.at(-1).price - highs.at(-2).price) <= highTolerance;
  const height = resistance - recentLows.at(-1).price;
  const meanVolume = average(history.slice(-20).map((candle) => candle.volume));
  const volumeRatio = meanVolume ? latest.volume / meanVolume : null;

  const isAscending = flatResistance && risingSlope > 0 && support < resistance && height > 0;
  const descendingSlope = linearSlope(highs.slice(-3));
  const isDescending = descendingSlope < 0 &&
    Math.abs(lows.at(-1).price - lows.at(-2).price) <= 0.018 * resistance &&
    support < resistance;

  if (!isAscending && !isDescending) {
    return {
      pattern: null,
      status: 'no-confirmed-triangle',
      support: Number(support.toPrecision(12)),
      resistance: Number(resistance.toPrecision(12)),
      price: latest.close,
      volumeRatio,
      scenarios: [],
      probability: null
    };
  }

  const pattern = isAscending ? 'ascending-triangle' : 'descending-triangle';
  const boundarySupport = isAscending ? support : lows.at(-1).price;
  const boundaryResistance = resistance;
  const breakoutUp = latest.close > boundaryResistance;
  const breakdown = latest.close < boundarySupport;
  const volumeConfirmed = volumeRatio !== null && volumeRatio >= 1.5;
  let status = 'developing';
  if (breakdown) status = 'invalidated';
  else if (breakoutUp && volumeConfirmed) status = 'breakout-confirmed';
  else if (breakoutUp) status = 'breakout-unconfirmed';

  return {
    pattern,
    status,
    support: Number(boundarySupport.toPrecision(12)),
    resistance: Number(boundaryResistance.toPrecision(12)),
    completion: Number(Math.max(0, Math.min(1,
      (latest.close - boundarySupport) / (boundaryResistance - boundarySupport))).toFixed(4)),
    height: Number(height.toPrecision(12)),
    price: latest.close,
    volumeRatio: volumeRatio === null ? null : Number(volumeRatio.toFixed(3)),
    invalidation: {
      condition: 'A closed candle below the projected support boundary',
      price: Number(boundarySupport.toPrecision(12))
    },
    confirmation: {
      condition: 'A closed candle above resistance with at least 1.5x 20-candle average volume',
      price: Number(boundaryResistance.toPrecision(12))
    },
    scenarios: [
      { direction: 'bullish', condition: 'Close above resistance with volume confirmation',
        target: Number((boundaryResistance + height).toPrecision(12)) },
      { direction: 'bearish', condition: 'Close below support',
        target: Number(Math.max(0, boundarySupport - height).toPrecision(12)) },
      { direction: 'neutral', condition: 'Price remains between support and resistance',
        target: null }
    ],
    probability: null
  };
}
