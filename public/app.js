const symbolInput = document.querySelector('#symbol');
const intervalSelect = document.querySelector('#interval');
const svg = document.querySelector('#pattern-chart');
const toast = document.querySelector('#toast');

function toastMessage(message) {
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2600);
}

function formatPrice(value) {
  if (!Number.isFinite(value)) return '-';
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: value < 10 ? 4 : 2 }).format(value);
}

function renderTradingView(symbol, interval) {
  const chart = document.querySelector('#tv-chart');
  chart.innerHTML = '';
  const tvInterval = { '15m':'15', '1h':'60', '4h':'240', '1d':'D' }[interval] || '60';
  if (!window.TradingView) {
    chart.innerHTML = '<iframe title="TradingView BTCUSDT Futures" style="width:100%;height:100%;border:0" src="https://s.tradingview.com/widgetembed/?symbol=BINANCE%3ABTCUSDT.P&interval=' + tvInterval + '&theme=dark&style=1&locale=tr"></iframe>';
    return;
  }
  new window.TradingView.widget({
    autosize: true,
    symbol: 'BINANCE:BTCUSDT.P',
    interval: tvInterval,
    timezone: 'Europe/Istanbul',
    theme: 'dark',
    style: '1',
    locale: 'tr',
    enable_publishing: false,
    allow_symbol_change: false,
    container_id: 'tv-chart'
  });
}

function renderChart(candles, analysis) {
  const width = 760;
  const height = 330;
  const pad = { left: 12, right: 64, top: 15, bottom: 24 };
  const visible = candles.slice(-90);
  const lows = visible.map((candle) => candle.low);
  const highs = visible.map((candle) => candle.high);
  let min = Math.min(...lows);
  let max = Math.max(...highs);
  if (analysis.support) min = Math.min(min, analysis.support);
  if (analysis.resistance) max = Math.max(max, analysis.resistance);
  if (analysis.target) max = Math.max(max, analysis.target);
  const range = max - min || 1;
  const x = (index) => pad.left + index * ((width - pad.left - pad.right) / Math.max(1, visible.length - 1));
  const y = (price) => pad.top + (max - price) * ((height - pad.top - pad.bottom) / range);

  let markup = `<rect x="0" y="0" width="${width}" height="${height}" fill="#0e1013"/>`;
  for (let i = 0; i <= 5; i++) {
    const price = min + range * i / 5;
    const yy = y(price);
    markup += `<line x1="${pad.left}" x2="${width-pad.right}" y1="${yy}" y2="${yy}" stroke="#20242a" stroke-width="1"/>`;
    markup += `<text x="${width-pad.right+8}" y="${yy+4}" fill="#777e87" font-size="10">${formatPrice(price)}</text>`;
  }

  visible.forEach((candle, index) => {
    const xx = x(index);
    const up = candle.close >= candle.open;
    const color = up ? '#32d296' : '#e25d67';
    markup += `<line x1="${xx}" x2="${xx}" y1="${y(candle.high)}" y2="${y(candle.low)}" stroke="${color}" stroke-width="1"/>`;
    const bodyTop = y(Math.max(candle.open, candle.close));
    const bodyHeight = Math.max(1, Math.abs(y(candle.open) - y(candle.close)));
    markup += `<rect x="${xx-3}" y="${bodyTop}" width="6" height="${bodyHeight}" fill="${color}"/>`;
  });

  if (analysis.support) {
    const yy = y(analysis.support);
    markup += `<line x1="${pad.left}" x2="${width-pad.right}" y1="${yy}" y2="${yy}" stroke="#32d296" stroke-width="1.5" stroke-dasharray="7 5"/>`;
  }
  if (analysis.resistance) {
    const yy = y(analysis.resistance);
    markup += `<line x1="${pad.left}" x2="${width-pad.right}" y1="${yy}" y2="${yy}" stroke="#d9b34a" stroke-width="1.5" stroke-dasharray="7 5"/>`;
  }
  if (analysis.scenarios) {
    const bullish = analysis.scenarios.find((scenario) => scenario.direction === 'bullish');
    if (bullish?.target) {
      const yy = y(bullish.target);
      markup += `<line x1="${width-pad.right-80}" x2="${width-pad.right}" y1="${yy}" y2="${yy}" stroke="#d9b34a" stroke-width="2" stroke-dasharray="4 4"/>`;
      markup += `<text x="${width-pad.right-76}" y="${yy-7}" fill="#d9b34a" font-size="9">OLASI HEDEF</text>`;
    }
  }
  svg.innerHTML = markup;
}

function renderQuant(quant) {
  if (!quant) return;
  const entries = [
    ['Güncel BTC', formatPrice(quant.currentPrice)], ['Piyasa yönü', quant.direction],
    ['Değerlendirme', quant.evaluation], ['Sinyal durumu', quant.signalStatus],
    ['Giriş referansı', formatPrice(quant.entryReference)], ['Kaldıraç', quant.leverage ? `${quant.leverage}x` : '-'],
    ['Pozisyon nominali', formatPrice(quant.nominal)], ['Model riski', formatPrice(quant.modelRisk)],
    ['BTC miktarı', quant.btcAmount?.toFixed(6) || '-'], ['Tahmini marjin', formatPrice(quant.estimatedMargin)],
    ['Gerekçe', quant.reason]
  ];
  const container = document.querySelector('#quant');
  if (container) container.innerHTML = entries.map(([label, value]) =>
    `<div><span>${label}</span><strong>${value}</strong></div>`).join('');
}

function renderMultiframe(data) {
  const container = document.querySelector('#multiframe');
  if (!container) return;
  if (!data?.rows) {
    container.innerHTML = '<p>Veri alınamadı; NO_TRADE.</p>';
    return;
  }
  container.innerHTML = `<table><thead><tr><th>Zaman</th><th>Trend</th><th>Kapanış</th><th>RSI</th><th>MACD</th><th>EMA20</th><th>EMA50</th><th>ATR</th><th>Hacim</th></tr></thead><tbody>` +
    data.rows.map((row) => row.dataAvailable
      ? `<tr><td>${row.interval}</td><td>${row.trend || '-'}</td><td>${formatPrice(row.close)}</td><td>${row.rsi?.toFixed(1) ?? '-'}</td><td>${row.macdHistogram?.toFixed(2) ?? '-'}</td><td>${formatPrice(row.ema20)}</td><td>${formatPrice(row.ema50)}</td><td>${formatPrice(row.atr)}</td><td>${row.volumeRatio?.toFixed(2) ?? '-'}x</td></tr>`
      : `<tr><td>${row.interval}</td><td colspan="8">Veri alınamadı</td></tr>`).join('') +
    `</tbody></table><p>Zaman dilimi uyumu: ${data.trendConfluence ? 'Uyumlu' : 'Uyumsuz veya yetersiz veri'}</p>`;
}

function renderPatterns(patterns) {
  const container = document.querySelector('#formations');
  if (!container) return;
  container.innerHTML = patterns?.length ? patterns.map((pattern) => `
    <div class="formation-card" data-pattern="${pattern.id}">
      <svg viewBox="0 0 160 70"><polyline points="12,52 35,42 55,25 75,18 95,35 118,48 148,58"
        fill="none" stroke="#d9b34a" stroke-width="3"/></svg>
      <strong>${pattern.name}</strong>
      <small>${pattern.status} · Tamamlama %${Math.round((pattern.completion || 0) * 100)}</small>
    </div>`).join('') : '<p>Güvenilir formasyon tespit edilmedi.</p>';
}

function renderAnalysis(analysis) {
  document.querySelector('#pattern').textContent = analysis.pattern || 'Tespit edilmedi';
  document.querySelector('#status').textContent = analysis.status || '-';
  document.querySelector('#completion').textContent =
    Number.isFinite(analysis.completion) ? `${Math.round(analysis.completion * 100)}%` : '-';
  document.querySelector('#volume').textContent =
    Number.isFinite(analysis.volumeRatio) ? `${analysis.volumeRatio.toFixed(2)}x` : '-';
  document.querySelector('#resistance').textContent = formatPrice(analysis.resistance);
  document.querySelector('#support').textContent = formatPrice(analysis.support);
  document.querySelector('#invalidation').textContent = formatPrice(analysis.invalidation?.price);
  const container = document.querySelector('#scenarios');
  container.innerHTML = (analysis.scenarios || []).map((scenario) =>
    `<div class="scenario"><strong>${scenario.direction.toUpperCase()}</strong><p>${scenario.condition}</p>` +
    `<em>${scenario.target ? formatPrice(scenario.target) : 'Aralık içinde'}</em></div>`
  ).join('');
}

async function load() {
  symbolInput.value = 'BTCUSDT';
  const symbol = 'BTCUSDT';
  const interval = intervalSelect.value;
  renderTradingView(symbol, interval);
  try {
    const capital = document.querySelector('#capital')?.value || 10000;
    const risk = document.querySelector('#risk')?.value || 1;
    const [klinesResponse, analysisResponse, multiframeResponse] = await Promise.all([
      fetch(`/api/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=300`),
      fetch(`/api/analyze?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=300&capital=${capital}&risk=${risk}`),
      fetch('/api/multiframe')
    ]);
    if (!klinesResponse.ok || !analysisResponse.ok) throw new Error('Piyasa verisi alınamadı');
    const klines = await klinesResponse.json();
    const result = await analysisResponse.json();
    const multiframe = await multiframeResponse.json();
    renderChart(klines.candles, result.analysis, result.patterns);
    renderAnalysis(result.analysis);
    renderPatterns(result.patterns);
    renderQuant(result.quant);
    renderMultiframe(multiframe);
    toastMessage('Gerçek piyasa verisi güncellendi');
  } catch (error) {
    document.querySelector('#pattern').textContent = 'Veri hatası';
    document.querySelector('#status').textContent = 'Bağlantı bekleniyor';
    toastMessage(error.message);
  }
}

document.querySelector('#refresh').addEventListener('click', () => { load(); startLiveSocket(); });
document.querySelector('#print-report').addEventListener('click', () => { window.location.href = `/api/report.pdf?symbol=BTCUSDT&interval=${intervalSelect.value}&limit=300`; });
window.addEventListener('load', () => setTimeout(load, 300));

let liveSocket = null;
let reconnectTimer = null;
function startLiveSocket() {
  if (liveSocket) liveSocket.close();
  const interval = intervalSelect.value;
  liveSocket = new WebSocket(`wss://fstream.binance.com/ws/btcusdt@kline_${interval}`);
  liveSocket.onmessage = (event) => { const message = JSON.parse(event.data); if (message.k?.x) load(); };
  liveSocket.onclose = () => { clearTimeout(reconnectTimer); reconnectTimer = setTimeout(startLiveSocket, 5000); };
}
intervalSelect.addEventListener('change', () => { load(); startLiveSocket(); });
symbolInput.value = 'BTCUSDT';
document.querySelector('#formations-button')?.addEventListener('click', () =>
  document.querySelector('#formations-dialog')?.showModal());
document.querySelector('#close-formations')?.addEventListener('click', () =>
  document.querySelector('#formations-dialog')?.close());
document.querySelector('#market-button')?.addEventListener('click', () =>
  document.querySelector('#multiframe')?.scrollIntoView({ behavior: 'smooth' }));
document.querySelector('#capital')?.addEventListener('change', load);
document.querySelector('#risk')?.addEventListener('change', load);
document.querySelector('#symbol')?.addEventListener('change', () => {
  symbolInput.value = 'BTCUSDT';
  toastMessage('Bu prototip yalnızca BTC/USDT vadeli piyasasını izler');
});
setTimeout(startLiveSocket, 500);
