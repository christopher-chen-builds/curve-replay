import unittest
from scripts.build import audit, bp


class TestAudit(unittest.TestCase):
    def test_precision(self):
        self.assertIsNone(bp(" "))
        self.assertEqual(bp("0.10"), 10)
        self.assertEqual(bp("4.03"), 403)
        with self.assertRaises(ValueError):
            bp("4.031")

    def test_calendar(self):
        rows = audit()
        dates = [row[0] for row in rows]
        self.assertEqual(dates, sorted(set(dates)))
        self.assertNotIn("2024-07-04", dates)
        self.assertNotIn("2023-03-11", dates)
        self.assertEqual(dates[dates.index("2024-01-12") + 1], "2024-01-16")
        self.assertEqual(rows[-1][1:], [367, 359, 348, 347, 355, 373, 394, 418, 479, 484])
