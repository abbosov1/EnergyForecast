"""Synthetic CSV parser controls; no download or real model data."""
import csv
import io
import unittest
from datetime import datetime, timezone

from evaluate_smard_2025 import HEADER, parse_rows, retained_year


def line(start, end, grid="42,001.25"):
    return [start, end, grid, "42002", "1", "-1"]


def parse(data, header=HEADER):
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(header)
    w.writerows(data)
    return parse_rows(csv.DictReader(io.StringIO(buf.getvalue()), delimiter=";"))


AUTUMN = [
    line("Oct 26, 2025 1:00 AM", "Oct 26, 2025 2:00 AM"),
    line("Oct 26, 2025 2:00 AM", "Oct 26, 2025 3:00 AM", "40,843.99"),
    line("Oct 26, 2025 2:00 AM", "Oct 26, 2025 3:00 AM", "40,237.03"),
    line("Oct 26, 2025 3:00 AM", "Oct 26, 2025 4:00 AM"),
]
SPRING = [
    line("Mar 30, 2025 1:00 AM", "Mar 30, 2025 2:00 AM"),
    line("Mar 30, 2025 3:00 AM", "Mar 30, 2025 4:00 AM"),
]


class SmardParser(unittest.TestCase):
    def test_fall_order_both_folds(self):
        data = parse(AUTUMN)
        self.assertEqual([x[0] for x in data], [
            datetime(2025, 10, 25, 23, tzinfo=timezone.utc),
            datetime(2025, 10, 26, 0, tzinfo=timezone.utc),
            datetime(2025, 10, 26, 1, tzinfo=timezone.utc),
            datetime(2025, 10, 26, 2, tzinfo=timezone.utc)])
        self.assertEqual([x[1] for x in data][1:3], [40843.99, 40237.03])

    def test_spring_gap_is_real_clock(self):
        self.assertEqual([x[0].hour for x in parse(SPRING)], [0, 1])
        with self.assertRaises(ValueError):
            parse([SPRING[0], line("Mar 30, 2025 2:00 AM", "Mar 30, 2025 3:00 AM"), SPRING[1]])

    def test_missing_reordered_duplicate(self):
        for data in (AUTUMN[:2]+AUTUMN[3:], AUTUMN[:1]+AUTUMN[2:],
                     AUTUMN[::-1], AUTUMN[:3]+AUTUMN[2:], [AUTUMN[0]]*2):
            with self.subTest(data=data), self.assertRaises(ValueError):
                parse(data)

    def test_invalid_target(self):
        for value in ("", "nan", "inf", "-1", "4,2", "1e4", "12.3.4"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse([line("Jan 1, 2025 1:00 AM", "Jan 1, 2025 2:00 AM", value)])

    def test_source_and_nominal_end(self):
        with self.assertRaises(ValueError):
            parse(AUTUMN, HEADER[:-1])
        with self.assertRaises(ValueError):
            parse([line("Jan 1, 2025 1:00 AM", "Jan 1, 2025 3:00 AM")])
        with self.assertRaises(ValueError):
            retained_year(parse(AUTUMN))


if __name__ == "__main__":
    unittest.main()
