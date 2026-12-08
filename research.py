"""Reproduce a small research report from a synthetic daily-price fixture."""

import argparse
import csv
import json
import math
import sqlite3
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FIELDS = ["date", "open", "close"]
SIGNALS = """
WITH lagged AS (
    SELECT date, open, close,
           LAG(close) OVER (ORDER BY date) AS previous_close,
           AVG(close) OVER (ORDER BY date ROWS BETWEEN 3 PRECEDING AND 1 PRECEDING)
               AS previous_three_close_mean,
           COUNT(close) OVER (ORDER BY date ROWS BETWEEN 3 PRECEDING AND 1 PRECEDING)
               AS observations
    FROM prices
)
SELECT date, open, close, previous_close, previous_three_close_mean,
       previous_close > previous_three_close_mean AS position
FROM lagged
WHERE observations = 3
ORDER BY date;
"""


def load_prices(path):
    prices, dates = [], set()
    with path.open(newline="", encoding="utf-8-sig") as data:
        reader = csv.DictReader(data)
        if reader.fieldnames != FIELDS:
            raise ValueError("expected exactly date,open,close columns")
        for number, row in enumerate(reader, 2):
            try:
                stamp = date.fromisoformat(row["date"])
                if stamp.isoformat() != row["date"]:
                    raise ValueError
                opening, close = float(row["open"]), float(row["close"])
            except (ValueError, TypeError) as error:
                raise ValueError(f"row {number}: invalid date or price") from error
            if None in row or not all(math.isfinite(p) and p > 0 for p in (opening, close)):
                raise ValueError(f"row {number}: expected two finite positive prices")
            if stamp in dates:
                raise ValueError(f"row {number}: duplicate date")
            dates.add(stamp)
            prices.append((stamp.isoformat(), opening, close))
    if len(prices) < 4:
        raise ValueError("at least four distinct observations are required")
    return prices


def query_signals(prices):
    with sqlite3.connect(":memory:") as db:
        db.execute("CREATE TABLE prices(date TEXT PRIMARY KEY, open REAL NOT NULL, close REAL NOT NULL)")
        db.executemany("INSERT INTO prices VALUES (?, ?, ?)", prices)
        return db.execute(SIGNALS).fetchall()


def simulate(rows, fee_bps, always_in=False):
    if isinstance(fee_bps, bool) or not isinstance(fee_bps, int) or not 0 <= fee_bps < 10000:
        raise ValueError("fee must be an integer from 0 to 9,999 basis points")
    wealth, max_wealth, max_drawdown = 1.0, 1.0, 0.0
    ledger = []
    fee_factor = (1 - fee_bps / 10000) ** 2
    for stamp, opening, close, prev, mean, position in rows:
        position = int(always_in or position)
        gross = close / opening - 1 if position else 0.0
        net = (1 + gross) * fee_factor - 1 if position else 0.0
        wealth *= 1 + net
        max_wealth = max(wealth, max_wealth)
        max_drawdown = max(max_drawdown, 1 - wealth / max_wealth)
        ledger.append({"date": stamp, "open": opening, "close": close, "previous_close": prev,
                       "previous_three_close_mean": mean, "position": position, "gross_return": gross,
                       "net_return": net, "equity": wealth})
    return {"sessions": len(ledger), "long_sessions": sum(row["position"] for row in ledger),
            "total_return": wealth - 1, "max_drawdown": max_drawdown, "ledger": ledger}


def build_report(path, fee_bps=10):
    prices = load_prices(path)
    signals = query_signals(prices)
    baseline = simulate(signals, fee_bps, always_in=True)
    return {"synthetic_example": path.resolve() == (ROOT / "sample_prices.csv").resolve(),
            "input_rows": len(prices), "warmup_rows": len(prices) - len(signals),
            "fee_bps_per_leg": fee_bps, "strategy": simulate(signals, fee_bps),
            "same_window_benchmark": {k: v for k, v in baseline.items() if k != "ledger"},
            "sensitivity": [{"fee_bps_per_leg": cost, "total_return": simulate(signals, cost)["total_return"]}
                            for cost in (0, 10, 30)]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=ROOT / "sample_prices.csv")
    parser.add_argument("--fee-bps", type=int, default=10, help="transaction cost per leg in basis points")
    args = parser.parse_args()
    try:
        print(json.dumps(build_report(args.csv, args.fee_bps), ensure_ascii=False, indent=2))
    except (ValueError, OSError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
