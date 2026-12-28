"""Opt-in historical operational threshold diagnostic; not a deployment forecast."""
import argparse
import hashlib
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd

from energy import hourly_demand, features, fit_model, ZONE_COLUMNS

EXPECTED_SHA = "3c4bf684161180937043a9fb65701a83d44b740b0d42f0492b6e7aec57ddbbfe"
EXPECTED_BYTES = 1401688


def confusion(actual, forecast, threshold):
    """Strict exceedance, as in the browser: equality is not an alert."""
    a, p = np.asarray(actual), np.asarray(forecast)
    if a.shape != p.shape or not a.size or not np.isfinite(a).all() or not np.isfinite(p).all() or not np.isfinite(threshold):
        raise ValueError("Finite, matching nonempty observations required")
    truth, alert = a > threshold, p > threshold
    tp = int(np.sum(truth & alert))
    fp = int(np.sum(~truth & alert))
    fn = int(np.sum(truth & ~alert))
    tn = int(np.sum(~truth & ~alert))
    return dict(tp=tp, fp=fp, fn=fn, tn=tn,
                precision=tp / (tp + fp) if tp + fp else None,
                recall=tp / (tp + fn) if tp + fn else None)


def peak_timing(actual, forecast):
    """Absolute local-clock hour error; first maximum resolves ties."""
    a, p = np.asarray(actual), np.asarray(forecast)
    if a.ndim != 1 or a.shape != p.shape or not a.size or a.size % 24 or not np.isfinite(a).all() or not np.isfinite(p).all():
        raise ValueError("Complete, matching finite 24-hour days required")
    delta = np.abs(a.reshape(-1, 24).argmax(1) - p.reshape(-1, 24).argmax(1))
    return dict(mae_hours=float(delta.mean()), exact_days=int(np.sum(delta == 0)), days=len(delta))


def evaluate(hourly):
    expected = pd.date_range("2017-01-01 00:00", "2017-12-30 23:00", freq="h")
    if not hourly.index.equals(expected) or list(hourly.columns) != ZONE_COLUMNS:
        raise ValueError("Expected original dated Tetouan three-zone series")
    out = []
    for zone, col in enumerate(ZONE_COLUMNS, 1):
        s = hourly[col]
        x = features(s)
        y = s.loc[x.index]
        tr, va, te = x.loc[:"2017-11-04"], x.loc["2017-11-05":"2017-12-02"], x.loc["2017-12-03":"2017-12-30"]
        if (len(tr), len(va), len(te)) != (7056, 672, 672):
            raise ValueError("Chronological split differs from frozen protocol")
        threshold = float(s.loc[:"2017-11-04"].quantile(.90))
        model = fit_model(tr, y.loc[tr.index])

        def predictions(part):
            tree, weekly = model.predict(part), part.week.to_numpy()
            return {"weekly": weekly, "tree": tree, "blend": (weekly + tree) / 2}

        validation = {k: float(np.abs(y.loc[va.index].to_numpy() - p).mean())
                      for k, p in predictions(va).items()}
        selected = min(validation, key=validation.get)
        truth = y.loc[te.index].to_numpy()
        diagnostics = {}
        for method, p in predictions(te).items():
            diagnostics[method] = dict(mae=float(np.abs(truth - p).mean()),
                hourly=confusion(truth, p, threshold),
                daily_peak=confusion(truth.reshape(-1, 24).max(1), p.reshape(-1, 24).max(1), threshold),
                peak_hour=peak_timing(truth, p))
        out.append(dict(zone=zone, training_q90=threshold, selected_method=selected,
                        validation_mae=validation, historical_test=diagnostics))
    return dict(protocol="reused historical test; rolling day-ahead; not independent",
                train_through="2017-11-04", validation=["2017-11-05", "2017-12-02"],
                test=["2017-12-03", "2017-12-30"], zones=out)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Existing pinned UCI data/power.zip; no automatic download")
    path = parser.parse_args().archive
    if path.stat().st_size != EXPECTED_BYTES:
        raise ValueError("Pinned source archive size mismatch")
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != EXPECTED_SHA:
        raise ValueError("Pinned source archive hash mismatch")
    result = evaluate(hourly_demand(pd.read_csv(io.BytesIO(raw), compression="zip")))
    print(json.dumps(result, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
