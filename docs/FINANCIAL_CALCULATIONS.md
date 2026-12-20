# Financial calculation specification

All calculations live in `packages/trading-engine`. Both web and mobile import the same functions. Arithmetic uses `Decimal.js` (40 digits, half-up rounding) and only converts to JavaScript numbers at the UI boundary.

## Sign convention

| Field | Convention |
| --- | --- |
| `grossPnl` | `> 0` profit, `< 0` loss |
| `commission`, `fundingFee` | stored **positive** and subtracted |
| `swap` | normally positive (cost) but may be negative (broker credit); subtracted as-is |
| `netPnl` | `grossPnl − commission − swap − fundingFee` |
| `initialRisk` | positive amount of account currency at risk |
| `rMultiple` | `netPnl / initialRisk` (negative = loss) |
| break-even | `netPnl` rounds to `0.00` |

## Instrument specifications

A spec contains `contractSize`, `pipSize`, `tickSize`, `tickValue`, quote/base currencies and an optional quote→account conversion rate. Reference templates (EURUSD 100 000 / 0.0001, XAUUSD 100 oz / 0.01, BTCUSDT 1 coin / 0.01) are **industry defaults, not broker facts**. `resolveBrokerSpec()` applies broker-specific overrides on top of global ones without mutating defaults. Unknown instruments require an explicit category and user-supplied spec.

Conversion resolution order: explicit rate → same currency → base-currency inverse using the trade price → spec rate → stablecoin parity (flagged as assumed). No exotic FX rate is ever invented; callers must supply one.

## Formulas

- **Units** = `quantity` when supplied, else `|lotSize| × contractSize`.
- **Gross P&L (quote)** = `direction × (exit − entry) × units`, direction `+1` for buy, `−1` for sell.
- **Gross P&L (account)** = quote P&L × quote→account rate.
- **Initial risk** = `|entry − stopLoss| × units × conversionRate`; `0` when no stop is recorded.
- **R-multiple** = `netPnl / initialRisk`; `0` when risk is zero (never `Infinity`/`NaN`).
- **Risk/reward** = `|takeProfit − entry| / |entry − stopLoss|`; `0` on zero denominator.
- **Win rate** = `wins / closedTrades × 100`.
- **Profit factor** = `grossProfit / |grossLoss|`; `∞` when there are no losses and gross profit is positive (UI renders `∞`).
- **Expectancy** = `winRateFraction × averageWin − lossRateFraction × averageLoss`.
- **Average win / loss** computed from **net** P&L of winning/losing closed trades.
- **Maximum drawdown**: starting balance is the first point; running peak is updated on each closed trade; drawdown = `peak − balance`; percent is relative to the peak.
- **Position size**: `riskAmount = balance × risk% / 100` (or explicit amount); `riskPerLot = |entry − stop| × contractSize × conversionRate`; `lots = floor(riskAmount / riskPerLot / lotStep) × lotStep` — always rounds down so the planned risk is never exceeded.
- **Daily / monthly P&L** group closed trades by exit date/month.
- **Equity** = `balance + floatingPnl`; floating P&L of open positions is never added to realized statistics.

## Zero denominators, break-even, and costs

Every division goes through `safeDiv()`, which returns `0` for a zero denominator. Break-even uses cent-level rounding. Costs are validated as non-negative in Zod and in SQL CHECK constraints.

## Tests

`pnpm --filter @tradelog/trading-engine test` covers long/short symmetry, instrument-specific contract sizes, conversion, costs, R-multiples, floating P&L, zero denominators, drawdown, streaks, open-trade exclusion and position sizing across all three markets.
