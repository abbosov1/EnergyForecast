"""Offline, retrospective 2025 SMARD German actual grid-load diagnostic.

Requires an explicitly provided local SMARD CSV; never downloads data or changes app assets.
"""
import argparse
import csv
import hashlib
import io
import json
import math
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

UTC = timezone.utc
BERLIN = ZoneInfo("Europe/Berlin")
HOUR = timedelta(hours=1)
BEGIN = datetime(2025, 1, 1, tzinfo=UTC)
TRAIN_END = datetime(2025, 7, 1, tzinfo=UTC)
VALID_END = datetime(2025, 10, 1, tzinfo=UTC)
END = datetime(2026, 1, 1, tzinfo=UTC)
FOLD = datetime(2025, 10, 26, 2)
HEADER = [
    "Start date", "End date", "grid load [MWh] Calculated resolutions",
    "Grid load incl. hydro pumped storage [MWh] Calculated resolutions",
    "Hydro pumped storage [MWh] Calculated resolutions",
    "Residual load [MWh] Calculated resolutions",
]
# Use fixed English abbreviations, independent of the machine's date locale.
MONTHS = dict(zip("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(), range(1, 13)))
DATE = re.compile(r"([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) (\d{1,2}):00 (AM|PM)")
NUMBER = re.compile(r"(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?")

def local_date(value):
    m = DATE.fullmatch(value or "")
    if not m or m[1] not in MONTHS or not 1 <= int(m[4]) <= 12:
        raise ValueError("Expected SMARD English hourly local timestamp")
    hour = int(m[4]) % 12 + (12 if m[5] == "PM" else 0)
    return datetime(int(m[3]), MONTHS[m[1]], int(m[2]), hour)

def parse_rows(reader):
    """Validate source row order and resolve only the documented 2025 autumn fold."""
    if reader.fieldnames != HEADER:
        raise ValueError("Unexpected SMARD CSV header")
    history, observed = [], Counter()
    for row in reader:
        if None in row or any(v is None for v in row.values()):
            raise ValueError("Malformed CSV row")
        start = local_date(row[HEADER[0]])
        end = local_date(row[HEADER[1]])
        # SMARD end labels are nominal local start+1, including clock changes.
        if end - start != HOUR:
            raise ValueError("Unexpected nominal hourly end label")
        count = observed[start]
        if count and (start != FOLD or count != 1):
            raise ValueError("Unexpected duplicate local timestamp")
        observed[start] += 1
        u = start.replace(tzinfo=BERLIN, fold=count).astimezone(UTC)
        if u.astimezone(BERLIN).replace(tzinfo=None) != start:
            raise ValueError("Nonexistent local timestamp")
        if history and u - history[-1][0] != HOUR:
            raise ValueError("Missing or unordered UTC hour")
        value = row[HEADER[2]]
        if not NUMBER.fullmatch(value):
            raise ValueError("Missing, negative or malformed primary grid load")
        load = float(value.replace(",", ""))
        if not math.isfinite(load):
            raise ValueError("Nonfinite primary grid load")
        history.append((u, load))
    if not history:
        raise ValueError("Missing observations")
    # Passing through the autumn clock transition requires both distinct folds.
    if history[0][0] <= FOLD.replace(tzinfo=BERLIN, fold=0).astimezone(UTC) <= history[-1][0]:
        if observed[FOLD] != 2:
            raise ValueError("Incomplete autumn fold")
    return history

def retained_year(raw):
    retained = [(t, y) for t, y in raw if BEGIN <= t < END]
    if len(retained) != 8760 or retained[0][0] != BEGIN or retained[-1][0] != END - HOUR:
        raise ValueError("Need full contiguous UTC 2025 history")
    return retained

def evaluate(rows):
    import numpy as np
    import sklearn
    from sklearn.ensemble import HistGradientBoostingRegressor
    times = [t for t, _ in rows]
    y = np.asarray([v for _, v in rows])
    indices = np.arange(336, len(y))
    threshold = float(np.quantile(y[:int((TRAIN_END-BEGIN)/HOUR)], .90))
    target = y[indices]
    baseline = y[indices - 168]
    train = np.array([times[i] < TRAIN_END for i in indices])
    valid = np.array([TRAIN_END <= times[i] < VALID_END for i in indices])
    test = ~(train | valid)
    def score(mask, pred):
        a, b = target[mask], pred[mask]
        truth, alert = a > threshold, b > threshold
        return {"hours": int(mask.sum()), "mae_mwh": float(np.mean(abs(a-b))),
                "observed": int(truth.sum()), "predicted": int(alert.sum()),
                "tp": int((truth & alert).sum()), "fp": int((~truth & alert).sum()),
                "fn": int((truth & ~alert).sum())}
    runs = {}
    for delay in (48, 72):
        features = []
        for i in indices:
            t, local = times[i], times[i].astimezone(BERLIN)
            issue = t.replace(hour=0)
            if issue - times[i-delay] < timedelta(hours=delay-23):
                raise ValueError("Noncausal feature")
            features.append([y[i-delay], y[i-168], y[i-336],
                             np.mean(y[i-delay-167:i-delay+1]), t.hour, t.weekday(),
                             t.month, local.hour, local.weekday()])
        x = np.asarray(features)
        model = HistGradientBoostingRegressor(max_iter=100, max_leaf_nodes=15,
                    learning_rate=.08, l2_regularization=1., early_stopping=False,
                    random_state=42)
        model.fit(x[train], target[train])
        pred = model.predict(x)
        runs[str(delay)] = {name: {"weekly168": score(mask, baseline),
                                  "fixed_hgb": score(mask, pred)}
                            for name, mask in (("validation", valid), ("test", test))}
    return {"numpy": np.__version__, "sklearn": sklearn.__version__,
            "training_hours": int(train.sum()), "threshold_training_p90_mwh": threshold,
            "delay_hours": runs}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="Local, explicitly obtained SMARD CSV")
    args = parser.parse_args()
    data = args.csv.read_bytes()
    raw = parse_rows(csv.DictReader(io.StringIO(data.decode("utf-8-sig")), delimiter=";"))
    rows = retained_year(raw)
    result = {"source": "Bundesnetzagentur | SMARD.de", "license": "CC BY 4.0",
              "unit": "MWh per complete hourly interval",
              "source_sha256": hashlib.sha256(data).hexdigest(), "source_bytes": len(data),
              "raw_hours": len(raw), "raw_first_utc": raw[0][0].isoformat(),
              "raw_last_utc": raw[-1][0].isoformat(), "utc_2025_hours": len(rows),
              "excluded_boundary_hours": len(raw)-len(rows),
              "retrospective_not_as_issued": True, **evaluate(rows)}
    print(json.dumps(result, indent=2, allow_nan=False))

if __name__ == "__main__":
    main()
