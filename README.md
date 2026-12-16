# OKKA KRİPTO ONE

OKKA KRİPTO ONE is a research terminal for observed cryptocurrency market structure. It combines
real public market data, a closed-candle pattern engine, conditional projection scenarios and a
TradingView chart integration.

> This is not a trading system and it does not place orders. It does not fabricate predictions or
> probability rates. Heuristic confidence fields remain `null` until out-of-sample calibration.

## Working prototype

- Binance public spot OHLCV integration
- Closed-candle ascending/descending triangle detection
- Rising support and horizontal resistance boundaries
- Volume-confirmed and unconfirmed breakout states
- Invalidation, completion level and bullish/bearish/neutral scenarios
- TradingView Advanced Chart embed
- Local SVG candle view with projected support/resistance boundaries
- Health, market-data and analysis API
- Print/PDF report action

## Run

Node.js 20 or newer is required.

```powershell
npm install
npm start
```

Open `http://localhost:3000`.

## Test

```powershell
npm test
```

The engine validates OHLCV structure before analysis. Tests use deterministic synthetic candles
and are explicitly marked as simulations.

## API

- `GET /api/health`
- `GET /api/klines?symbol=BTCUSDT&interval=1h&limit=300`
- `GET /api/analyze?symbol=BTCUSDT&interval=1h&limit=300`

Binance public endpoints are read-only. API keys are not needed. The server can be started with
`PORT=3000`.

## Security and trading

- No private API keys are stored or required.
- No exchange order endpoint is implemented.
- Live trading is disabled by design.
- `.env` values must be kept outside source control.

## Source review status

The account repositories `kripto-market-analiz`, `kripto-ANAL-Z`,
`KR-PTO-AL-VE-SAT-ANAL-Z` and `OKKA-KR-PTO` were reviewed. Their upstream/fork license
metadata could not be verified: no `LICENSE` file or GitHub license identifier was found for the
relevant repositories. Therefore this prototype is an original implementation and does not copy
source files or algorithms from those repositories. Public API endpoints and broadly understood
market concepts may be reproduced as interoperable protocols.

The original repositories are not modified or deleted.

## Module roadmap

1. Core infrastructure
2. TradingView integration
3. Dynamic formation engine
4. Conditional completion engine
5. Projection rendering
6. Invalidation alerts
7. Alternative scenarios
8. Support/resistance
9. Breakout/retest
10. False breakout
11. Chart formations
12. Candlestick formations
13. Harmonic patterns
14. Elliott waves
15. Technical indicators
16. Multi-timeframe
17. Crypto scanner
18. Liquidity/order book
19. Spot/futures
20. OKKA QUANT
21. Macro
22. News/sentiment
23. Buy/sell signals
24. Targets/risk
25. Success calibration
26. Backtesting
27. Report graphics
28. PDF archive
29. Notifications
30. Paper trading
31. Security/API management
32. Windows desktop
33. Performance
