import importlib
import tempfile
import unittest
from pathlib import Path

research = importlib.import_module("research")


class ResearchTest(unittest.TestCase):
    def test_signal_uses_only_prior_closes(self):
        data = [("2026-01-01", 1, 1), ("2026-01-02", 2, 2), ("2026-01-03", 3, 3),
                ("2026-01-04", 4, 100)]
        first = research.query_signals(data)[0]
        second = research.query_signals([*data[:-1], ("2026-01-04", 4, 0.01)])[0]
        self.assertEqual(first[3:], (3, 2.0, 1))
        self.assertEqual(first[3:], second[3:])

    def test_fees_apply_twice_only_on_long_days(self):
        signal = [("2026-01-04", 100, 110, 103, 102, 1), ("2026-01-05", 90, 10, 100, 102, 0)]
        result = research.simulate(signal, 10)
        self.assertAlmostEqual(result["total_return"], 1.1 * 0.999 ** 2 - 1)
        self.assertEqual(result["ledger"][1]["net_return"], 0)

    def test_duplicate_and_invalid_prices_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "test.csv"
            file.write_text("date,open,close\n2026-01-01,100,102\n2026-01-01,99,100\n")
            with self.assertRaisesRegex(ValueError, "duplicate"):
                research.load_prices(file)
            file.write_text("date,open,close\n2026-01-01,NaN,102\n")
            with self.assertRaisesRegex(ValueError, "positive"):
                research.load_prices(file)

    def test_default_report_counts_and_fee_sensitivity(self):
        report = research.build_report(research.ROOT / "sample_prices.csv")
        self.assertEqual(report["input_rows"], 16)
        self.assertEqual(report["strategy"]["sessions"], 13)
        costs = [entry["total_return"] for entry in report["sensitivity"]]
        self.assertGreater(costs[0], costs[1])
        self.assertGreater(costs[1], costs[2])
        self.assertAlmostEqual(report["strategy"]["total_return"], costs[1])


if __name__ == "__main__":
    unittest.main()
