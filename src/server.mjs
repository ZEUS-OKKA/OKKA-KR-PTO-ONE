import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinanceKlines, fetchFuturesContext } from './binance.mjs';
import {
  analyze,
  alternativeScenarios,
  detectPatterns,
  marketLevels,
  quantSummary,
  timeframeMetrics
} from './analysis-engine.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const port = Number(process.env.PORT || 3000);

function json(response, status, payload) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  response.end(JSON.stringify(payload));
}

function marketOptions(url) {
  return {
    symbol: url.searchParams.get('symbol') || 'BTCUSDT',
    interval: url.searchParams.get('interval') || '1h',
    limit: Number(url.searchParams.get('limit') || 300)
  };
}

function escapePdfText(value) {
  return String(value).replace(/[^ -~]/g, '?').replace(/([\\()])/g, '\\$1');
}

function createTextPdf(lines) {
  const width = 595;
  const height = 842;
  const contentLines = [
    'BT',
    '/F1 18 Tf',
    `1 0 0 1 50 ${height - 50} Tm`,
    '(OKKA KRIPTO ONE) Tj',
    '/F1 10 Tf',
    `1 0 0 1 50 ${height - 72} Tm`,
    `(${escapePdfText(new Date().toISOString())}) Tj`
  ];
  let y = height - 98;
  for (const line of lines) {
    contentLines.push('0 0 0 rg');
    contentLines.push(`1 0 0 1 50 ${y} Tm`);
    contentLines.push(`(${escapePdfText(line).slice(0, 110)}) Tj`);
    y -= 16;
  }
  contentLines.push('ET');
  const stream = contentLines.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  const offsets = [0];
  let pdf = '%PDF-1.4\n';
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  offsets.push(Buffer.byteLength(pdf));
  pdf += `5 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`;
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n`;
  for (let i = 1; i <= 5; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json(response, 200, {
        status: 'ok',
        liveTrading: false,
        simulation: false,
        symbol: 'BTCUSDT',
        marketType: 'USD-M Futures',
        dataSource: 'Binance USD-M Futures / Bitget USDT-Futures'
      });
    }
    if (request.method === 'GET' && url.pathname === '/api/klines') {
      const options = marketOptions(url);
      const candles = await fetchBinanceKlines(options);
      return json(response, 200, {
        symbol: options.symbol,
        interval: options.interval,
        candles
      });
    }
    if (request.method === 'GET' && url.pathname === '/api/analyze') {
      const options = marketOptions(url);
      const candles = await fetchBinanceKlines(options);
      const context = await fetchFuturesContext();
      const patterns = detectPatterns(candles);
      const levels = marketLevels(candles);
      const scenarios = alternativeScenarios(candles);
      const capital = Number(url.searchParams.get('capital') || 10000);
      const risk = Number(url.searchParams.get('risk') || 1);
      const quant = quantSummary(candles, context, capital, risk);
      return json(response, 200, {
        symbol: options.symbol,
        interval: options.interval,
        dataMode: 'real-market',
        liveTrading: false,
        analysis: analyze(candles),
        patterns,
        levels,
        scenarios,
        quant,
        context
      });
    }
    if (request.method === 'GET' && url.pathname === '/api/multiframe') {
      const intervals = ['15m', '1h', '4h', '1d'];
      const rows = [];
      for (const interval of intervals) {
        try {
          const candles = await fetchBinanceKlines({ symbol: 'BTCUSDT', interval, limit: 300 });
          rows.push({ interval, dataAvailable: true, ...timeframeMetrics(candles) });
        } catch (error) {
          rows.push({ interval, dataAvailable: false, error: 'Veri alinamadi' });
        }
      }
      const directions = rows.filter((row) => row.dataAvailable).map((row) => row.trend);
      const allMatch = directions.length > 0 && directions.every((trend) => trend === directions[0]);
      return json(response, 200, { symbol: 'BTCUSDT', rows, trendConfluence: allMatch });
    }
    if (request.method === 'GET' && url.pathname === '/api/report.pdf') {
      const options = marketOptions(url);
      const candles = await fetchBinanceKlines(options);
      const context = await fetchFuturesContext();
      const analysis = analyze(candles);
      const patterns = detectPatterns(candles);
      const levels = marketLevels(candles);
      const quant = quantSummary(candles, context);
      const lines = [
        `Veri kaynagi: Binance USD-M Futures / BTCUSDT`,
        `Rapor zamani: ${new Date().toLocaleString('tr-TR')}`,
        `Zaman dilimi: ${options.interval}`,
        `Guncel mum kapanis fiyati: ${analysis.price}`,
        `Piyasa yonu: ${quant.direction}`,
        `Karar: ${quant.evaluation}`,
        `Gerekce: ${quant.reason}`,
        `Sinyal durumu: ${quant.signalStatus}`,
        `Giris referansi: ${quant.entryReference}`,
        `Stop-Loss: ${quant.stopLoss ?? '-'}`,
        `TP1 / 1R: ${quant.tp1 ?? '-'}`,
        `TP2 / 2R: ${quant.tp2 ?? '-'}`,
        `TP3 / 3R: ${quant.tp3 ?? '-'}`,
        `Tespit edilen formasyon: ${patterns.map((pattern) => pattern.name).join(', ') || 'Yok'}`,
        `Destek: ${levels.support.filter((value) => value != null).join(', ') || 'Yetersiz veri'}`,
        `Direnc: ${levels.resistance.filter((value) => value != null).join(', ') || 'Yetersiz veri'}`,
        `Bozulma: ${analysis.invalidation?.price ?? '-'}`,
        `Fonlama: ${context.fundingRate ?? 'Yetersiz veri'}`,
        `Acik pozisyon: ${context.openInterest ?? 'Yetersiz veri'}`,
        'Uyari: Bu rapor arastirma analizidir; gercek emir gonderilmez.'
      ];
      const pdf = createTextPdf(lines);
      response.writeHead(200, {
        'content-type': 'application/pdf',
        'content-disposition': 'attachment; filename="OKKA-KRIPTO-ONE-BTCUSDT-Analiz.pdf"',
        'cache-control': 'no-store'
      });
      return response.end(pdf);
    }

    const requested = url.pathname === '/' ? '/index.html' : url.pathname;
    const filePath = path.resolve(publicDir, `.${requested}`);
    if (!filePath.startsWith(publicDir + path.sep)) return json(response, 403, { error: 'Forbidden' });
    const content = await readFile(filePath);
    const type = requested.endsWith('.html') ? 'text/html; charset=utf-8'
      : requested.endsWith('.css') ? 'text/css; charset=utf-8'
      : requested.endsWith('.js') ? 'text/javascript; charset=utf-8'
      : 'application/octet-stream';
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    return response.end(content);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Server error';
    const unavailable = message.includes('providers unavailable') || message.includes('fetch failed');
    return json(response, unavailable ? 502 : 500, {
      error: message,
      dataMode: 'real-market',
      liveTrading: false
    });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`OKKA KRIPTO ONE: http://127.0.0.1:${port}`);
  console.log('Live trading: disabled');
});
