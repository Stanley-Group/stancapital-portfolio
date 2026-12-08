"""Replay synthetic quotes and annotate anomalies without rewriting the input."""

import argparse
import csv
import json
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path

ROOT = Path(__file__).resolve().parent


@dataclass(frozen=True)
class Quote:
    instrument: str
    sequence: int
    timestamp: datetime
    price: Decimal


class SequenceQualityTracker:
    """Track the highest sequence and latest timestamp seen per instrument."""

    def __init__(self, *, contiguous: bool):
        self.contiguous = contiguous
        self.last_sequence = {}
        self.last_timestamp = {}

    def observe(self, quote: Quote):
        previous_sequence = self.last_sequence.get(quote.instrument)
        previous_timestamp = self.last_timestamp.get(quote.instrument)
        flags = {"replayed"}
        if previous_sequence is not None:
            if self.contiguous and quote.sequence > previous_sequence + 1:
                flags.add("gap_detected")
            elif quote.sequence <= previous_sequence:
                flags.add("out_of_order")
        if previous_timestamp is not None and quote.timestamp < previous_timestamp:
            flags.add("out_of_order")
        self.last_sequence[quote.instrument] = (
            quote.sequence if previous_sequence is None else max(previous_sequence, quote.sequence)
        )
        self.last_timestamp[quote.instrument] = (
            quote.timestamp if previous_timestamp is None else max(previous_timestamp, quote.timestamp)
        )
        return sorted(flags)


def read_quotes(path: Path):
    columns = ["instrument", "sequence", "timestamp", "price"]
    with path.open(encoding="utf-8-sig", newline="") as file:
        rows = csv.DictReader(file)
        if rows.fieldnames != columns:
            raise ValueError("expected instrument,sequence,timestamp,price columns")
        for line, row in enumerate(rows, start=2):
            try:
                instrument = row["instrument"].strip()
                sequence = int(row["sequence"])
                timestamp = datetime.fromisoformat(row["timestamp"])
                price = Decimal(row["price"])
                if (None in row or not instrument or sequence < 1 or
                        timestamp.utcoffset() != timedelta(0) or not price.is_finite() or price <= 0):
                    raise ValueError
            except (AttributeError, TypeError, ValueError, InvalidOperation) as error:
                raise ValueError(f"row {line}: expected instrument, positive sequence, UTC and positive price") from error
            yield Quote(instrument, sequence, timestamp, price)


def build_replay_report(path: Path, *, contiguous: bool = True):
    tracker = SequenceQualityTracker(contiguous=contiguous)
    records = []
    for quote in read_quotes(path):
        records.append({
            "instrument": quote.instrument,
            "sequence": quote.sequence,
            "timestamp": quote.timestamp.isoformat(),
            "price": str(quote.price),
            "flags": tracker.observe(quote),
        })
    if not records:
        raise ValueError("expected at least one replay record")
    return {
        "fixture": path.name,
        "sequence_contract": "contiguous" if contiguous else "increasing",
        "records": records,
        "summary": {
            "quotes": len(records),
            "gap_events": sum("gap_detected" in row["flags"] for row in records),
            "out_of_order_events": sum("out_of_order" in row["flags"] for row in records),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=ROOT / "sample_quotes.csv")
    parser.add_argument("--sequence-contract", choices=("contiguous", "increasing"), default="contiguous")
    args = parser.parse_args()
    try:
        report = build_replay_report(args.csv, contiguous=args.sequence_contract == "contiguous")
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
