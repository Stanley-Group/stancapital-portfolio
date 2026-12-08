from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from replay import ROOT, build_replay_report


class ReplayTest(unittest.TestCase):
    def test_gaps_and_out_of_order_rows_are_flagged_in_arrival_order(self):
        report = build_replay_report(ROOT / "sample_quotes.csv")
        rows = report["records"]
        self.assertEqual([row["sequence"] for row in rows], [1, 10, 3, 2, 11, 4])
        self.assertEqual(rows[0]["flags"], ["replayed"])
        self.assertEqual(rows[1]["flags"], ["replayed"])
        self.assertEqual(rows[2]["flags"], ["gap_detected", "replayed"])
        self.assertEqual(rows[3]["flags"], ["out_of_order", "replayed"])
        self.assertEqual(rows[4]["flags"], ["out_of_order", "replayed"])
        self.assertEqual(rows[5]["flags"], ["replayed"])
        self.assertEqual(report["summary"], {"quotes": 6, "gap_events": 1, "out_of_order_events": 2})

    def test_increasing_sequence_feed_does_not_treat_skips_as_gaps(self):
        report = build_replay_report(ROOT / "sample_quotes.csv", contiguous=False)
        self.assertEqual(report["summary"]["gap_events"], 0)
        self.assertEqual(report["summary"]["out_of_order_events"], 2)

    def test_invalid_price_and_non_utc_timestamp_are_rejected(self):
        with TemporaryDirectory() as directory:
            fixture = Path(directory) / "quotes.csv"
            for timestamp, price in [
                ("2026-01-05T01:00:00+00:00", "NaN"),
                ("2026-01-05T01:00:00+08:00", "12.25"),
            ]:
                with self.subTest(timestamp=timestamp, price=price):
                    fixture.write_text(
                        f"instrument,sequence,timestamp,price\nDEMO-A,1,{timestamp},{price}\n",
                        encoding="utf-8",
                    )
                    with self.assertRaisesRegex(ValueError, "row 2"):
                        build_replay_report(fixture)


if __name__ == "__main__":
    unittest.main()
