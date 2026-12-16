import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinanceKlines } from './binance.mjs';
import { analyze } from './pattern-engine.mjs';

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

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json(response, 200, {
        status: 'ok',
        liveTrading: false,
        simulation: false,
        dataSource: 'Binance public REST'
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
      return json(response, 200, {
        symbol: options.symbol,
        interval: options.interval,
        dataMode: 'real-market',
        liveTrading: false,
        analysis: analyze(candles)
      });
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
