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
  if (!window.TradingView) {
    chart.innerHTML = '<iframe title="TradingView" style="width:100%;height:100%;border:0" src="https://s.tradingview.com/widgetembed/?symbol=BINANCE:' +
      encodeURIComponent(symbol) + '&interval=' + encodeURIComponent(interval) + '&theme=dark&style=1&locale=tr"></iframe>';
    return;
  }
  new window.TradingView.widget({
    autosize: true,
    symbol: `BINANCE:${symbol}`,
    interval,
    timezone: 'Etc/UTC',
    theme: 'dark',
    style: '1',
    locale: 'tr',
    enable_publishing: false,
    allow_symbol_change: true,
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
  const symbol = symbolInput.value.trim().toUpperCase();
  const interval = intervalSelect.value;
  renderTradingView(symbol, interval);
  try {
    const [klinesResponse, analysisResponse] = await Promise.all([
      fetch(`/api/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=300`),
      fetch(`/api/analyze?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=300`)
    ]);
    if (!klinesResponse.ok || !analysisResponse.ok) throw new Error('Piyasa verisi alınamadı');
    const klines = await klinesResponse.json();
    const result = await analysisResponse.json();
    renderChart(klines.candles, result.analysis);
    renderAnalysis(result.analysis);
    toastMessage('Gerçek piyasa verisi güncellendi');
  } catch (error) {
    document.querySelector('#pattern').textContent = 'Veri hatası';
    document.querySelector('#status').textContent = 'Bağlantı bekleniyor';
    toastMessage(error.message);
  }
}

document.querySelector('#refresh').addEventListener('click', load);
document.querySelector('#print-report').addEventListener('click', () => window.print());
window.addEventListener('load', () => setTimeout(load, 300));
