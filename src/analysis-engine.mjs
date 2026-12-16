export function validateCandles(candles, minimum = 25) {
  if (!Array.isArray(candles) || candles.length < minimum) throw new Error(`At least ${minimum} closed candles required`);
  for (const candle of candles) {
    if (![candle.open, candle.high, candle.low, candle.close, candle.volume].every(Number.isFinite) ||
      candle.low <= 0 || candle.high < Math.max(candle.open, candle.close) ||
      candle.low > Math.min(candle.open, candle.close) || candle.volume < 0) throw new Error('Invalid OHLCV');
  }
}

export function findPivots(candles, window = 5) {
  const left = Math.floor(window / 2);
  const right = window - left;
  const highs = [];
  const lows = [];
  for (let i = left; i < candles.length - right; i++) {
    const neighbors = candles.slice(i - left, i + right + 1);
    if (neighbors.every((candle) => candle.high <= candles[i].high)) highs.push({ index: i, price: candles[i].high });
    if (neighbors.every((candle) => candle.low >= candles[i].low)) lows.push({ index: i, price: candles[i].low });
  }
  return { highs, lows };
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function ema(values, period) {
  const multiplier = 2 / (period + 1);
  let previous = values[0];
  return values.map((value, index) => {
    previous = index === 0 ? value : (value - previous) * multiplier + previous;
    return previous;
  });
}

export function rsi(candles, period = 14) {
  if (candles.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change >= 0) gains += change;
    else losses -= change;
  }
  return losses === 0 ? 100 : 100 - 100 / (1 + gains / losses);
}

export function atr(candles, period = 14) {
  if (candles.length < period + 1) return null;
  const ranges = [];
  for (let i = candles.length - period; i < candles.length; i++) {
    ranges.push(Math.max(candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)));
  }
  return average(ranges);
}

export function macd(candles) {
  if (candles.length < 26) return null;
  const closes = candles.map((candle) => candle.close);
  const fast = ema(closes, 12);
  const slow = ema(closes, 26);
  const line = fast.map((value, index) => value - slow[index]);
  const signal = ema(line, 9);
  return line.at(-1) - signal.at(-1);
}

export function timeframeMetrics(candles) {
  const closes = candles.map((candle) => candle.close);
  const ema20 = ema(closes, 20).at(-1);
  const ema50 = ema(closes, 50).at(-1);
  const meanVolume = average(candles.slice(-20).map((candle) => candle.volume));
  return {
    close: candles.at(-1).close,
    rsi: rsi(candles),
    macdHistogram: macd(candles),
    ema20,
    ema50,
    atr: atr(candles),
    volumeRatio: meanVolume ? candles.at(-1).volume / meanVolume : null,
    trend: ema20 > ema50 ? 'yukari' : ema20 < ema50 ? 'asagi' : 'yatay'
  };
}

export function marketLevels(candles) {
  const { highs, lows } = findPivots(candles, 7);
  const close = candles.at(-1).close;
  const resistance = highs.map((point) => point.price).filter((price) => price > close)
    .filter((price, index, all) => all.indexOf(price) === index).sort((a, b) => b - a).slice(0, 5);
  const support = lows.map((point) => point.price).filter((price) => price < close)
    .filter((price, index, all) => all.indexOf(price) === index).sort((a, b) => b - a).slice(0, 5);
  while (resistance.length < 5) resistance.push(null);
  while (support.length < 5) support.push(null);
  const buckets = new Map();
  for (const candle of candles.slice(-300)) {
    const typical = (candle.high + candle.low + candle.close) / 3;
    const bucket = Math.round(typical);
    buckets.set(bucket, (buckets.get(bucket) || 0) + candle.volume);
  }
  const volumePoc = buckets.size ? [...buckets.entries()].sort((a, b) => b[1] - a[1])[0][0] : null;
  const highest = Math.max(...candles.slice(-300).map((candle) => candle.high));
  const lowest = Math.min(...candles.slice(-300).map((candle) => candle.low));
  return {
    support, resistance, fib618: lowest + (highest - lowest) * 0.618,
    volumePoc, estimates: true
  };
}

export function analyze(candles) {
  validateCandles(candles);
  const latest = candles.at(-1);
  const history = candles.slice(0, -1);
  const { highs, lows } = findPivots(history);
  if (highs.length < 2 || lows.length < 2) {
    return { pattern: null, status: 'insufficient-pivots', price: latest.close,
      completion: null, scenarios: [], probability: null };
  }
  const resistance = average(highs.slice(-3).map((point) => point.price));
  const low1 = lows.at(-2);
  const low2 = lows.at(-1);
  const risingSlope = (low2.price - low1.price) / (low2.index - low1.index);
  const support = low2.price + risingSlope * (history.length - low2.index);
  const descendingSlope = (highs.at(-1).price - highs.at(-2).price) / (highs.at(-1).index - highs.at(-2).index);
  const isAscending = risingSlope > 0 && resistance > support &&
    Math.abs(highs.at(-1).price - highs.at(-2).price) <= resistance * 0.018;
  const isDescending = descendingSlope < 0 && lows.length >= 2 &&
    Math.abs(low2.price - low1.price) <= resistance * 0.018;
  if (!isAscending && !isDescending) {
    return { pattern: null, status: 'no-confirmed-triangle',
      support: Number(support.toPrecision(12)), resistance: Number(resistance.toPrecision(12)),
      price: latest.close, completion: null, scenarios: [], probability: null };
  }
  const pattern = isAscending ? 'ascending-triangle' : 'descending-triangle';
  const boundarySupport = isAscending ? support : low2.price;
  const height = resistance - boundarySupport;
  const meanVolume = average(history.slice(-20).map((candle) => candle.volume));
  const volumeRatio = meanVolume ? latest.volume / meanVolume : null;
  const status = latest.close < boundarySupport ? 'invalidated'
    : latest.close > resistance && volumeRatio >= 1.5 ? 'breakout-confirmed'
    : latest.close > resistance ? 'breakout-unconfirmed' : 'developing';
  return {
    pattern, status,
    support: Number(boundarySupport.toPrecision(12)),
    resistance: Number(resistance.toPrecision(12)),
    completion: Number(Math.max(0, Math.min(1, (latest.close - boundarySupport) / (resistance - boundarySupport))).toFixed(4)),
    height: Number(height.toPrecision(12)), price: latest.close,
    volumeRatio: volumeRatio == null ? null : Number(volumeRatio.toFixed(3)),
    invalidation: { condition: 'Closed candle below support', price: boundarySupport },
    confirmation: { condition: 'Closed candle above resistance with 1.5x volume', price: resistance },
    scenarios: [
      { direction: 'bullish', condition: 'Resistance break with volume confirmation', target: resistance + height, invalidation: boundarySupport },
      { direction: 'bearish', condition: 'Closed candle below support', target: Math.max(0, boundarySupport - height), invalidation: resistance },
      { direction: 'neutral', condition: 'Price remains within boundaries', target: latest.close, invalidation: null }
    ],
    probability: null
  };
}

export function detectPatterns(candles) {
  validateCandles(candles);
  const patterns = [];
  const triangle = analyze(candles);
  if (triangle.pattern) patterns.push({
    id: triangle.pattern,
    name: triangle.pattern === 'ascending-triangle' ? 'Yükselen Üçgen' : 'Alçalan Üçgen',
    status: triangle.status, support: triangle.support, resistance: triangle.resistance,
    completion: triangle.completion, invalidation: triangle.invalidation?.price
  });
  const { highs, lows } = findPivots(candles);
  if (highs.length >= 3) {
    const [left, middle, right] = highs.slice(-3);
    if (middle.price > left.price && middle.price > right.price &&
        Math.abs(left.price - right.price) / right.price <= 0.018) {
      patterns.push({ id: 'head-and-shoulders', name: 'Omuz Baş Omuz', status: 'developing',
        support: lows.at(-1)?.price ?? null, resistance: middle.price,
        completion: 0.75, invalidation: lows.at(-1)?.price ?? null });
    }
  }
  if (highs.length >= 2 && Math.abs(highs.at(-1).price - highs.at(-2).price) / highs.at(-1).price <= 0.012) {
    patterns.push({ id: 'double-top', name: 'Çift Tepe', status: 'developing',
      support: lows.at(-1)?.price ?? null, resistance: highs.at(-1).price,
      completion: 0.8, invalidation: lows.at(-1)?.price ?? null });
  }
  if (lows.length >= 2 && Math.abs(lows.at(-1).price - lows.at(-2).price) / lows.at(-1).price <= 0.012) {
    patterns.push({ id: 'double-bottom', name: 'Çift Dip', status: 'developing',
      support: lows.at(-1).price, resistance: highs.at(-1)?.price ?? null,
      completion: 0.8, invalidation: lows.at(-1).price });
  }
  return patterns.slice(0, 6);
}

export function alternativeScenarios(candles) {
  validateCandles(candles);
  const latest = candles.at(-1).close;
  const atrValue = atr(candles) ?? latest * 0.02;
  const levels = marketLevels(candles);
  const upper = levels.resistance.find((value) => value != null) ?? latest + atrValue * 2;
  const lower = [...levels.support].reverse().find((value) => value != null) ?? latest - atrValue * 2;
  return [
    { direction: 'bullish', condition: `Kapanış ${upper.toPrecision(6)} üzerinde ve hacim teyitliyse`,
      breakout: upper, target: latest + atrValue * 2, invalidation: lower },
    { direction: 'bearish', condition: `Kapanış ${lower.toPrecision(6)} altında olursa`,
      breakout: lower, target: latest - atrValue * 2, invalidation: upper },
    { direction: 'neutral', condition: 'Fiyat kırılım ve bozulma sınırları arasında kalırsa',
      breakout: null, target: latest, invalidation: null }
  ];
}

export function quantSummary(candles, context = {}, virtualCapital = 10000, riskPercent = 1) {
  const metrics = timeframeMetrics(candles);
  const latest = candles.at(-1);
  let direction = 'NO_TRADE';
  if (metrics.trend === 'yukari' && metrics.rsi < 70 && metrics.macdHistogram > 0) direction = 'LONG';
  if (metrics.trend === 'asagi' && metrics.rsi > 30 && metrics.macdHistogram < 0) direction = 'SHORT';
  const capital = Number.isFinite(virtualCapital) && virtualCapital > 0 ? virtualCapital : 10000;
  const riskLimit = Number.isFinite(riskPercent) && riskPercent >= 0 ? riskPercent : 1;
  const riskAmount = capital * riskLimit / 100;
  const atrValue = metrics.atr;
  const stopDistance = atrValue ? atrValue * 1.5 : latest.close * 0.02;
  const isLong = direction === 'LONG';
  const stopLoss = isLong ? latest.close - stopDistance : direction === 'SHORT' ? latest.close + stopDistance : null;
  const tp1 = isLong ? latest.close + stopDistance : direction === 'SHORT' ? latest.close - stopDistance : null;
  const tp2 = isLong ? latest.close + stopDistance * 2 : direction === 'SHORT' ? latest.close - stopDistance * 2 : null;
  const tp3 = isLong ? latest.close + stopDistance * 3 : direction === 'SHORT' ? latest.close - stopDistance * 3 : null;
  const leverage = stopLoss ? Math.min(50, Math.max(1, Math.ceil(riskAmount / stopDistance * latest.close / capital))) : null;
  const nominal = direction === 'NO_TRADE' ? 0 : capital * (leverage || 1);
  return {
    currentPrice: latest.close, direction, evaluation: direction,
    signalStatus: direction === 'NO_TRADE' ? 'Beklemede' : 'Olasi teyit bekleniyor',
    reason: direction === 'NO_TRADE' ? 'Indikator kosullari LONG veya SHORT teyidine yetismiyor.'
      : `${metrics.trend} trend, RSI ${metrics.rsi?.toFixed(1)} ve MACD kosulu`,
    entryReference: latest.close, leverage, nominal, modelRisk: riskAmount,
    btcAmount: latest.close > 0 ? nominal / latest.close : 0,
    estimatedMargin: leverage ? nominal / leverage : 0,
    stopLoss, tp1, tp2, tp3, rr: stopLoss ? 1 : null,
    invalidation: stopLoss ? 'ATR tabanli stop seviyesi gerceklesirse' : 'Teyit olmadan islem yok',
    fundingRate: context.fundingRate ?? null,
    openInterest: context.openInterest ?? null,
    volumeChange: context.volumeChange ?? null
  };
}
