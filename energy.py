"""Next-day hourly demand at three Tetouan feeders. No future weather inputs."""

from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor


ZONE_COLUMNS = ["Zone 1 Power Consumption", "Zone 2  Power Consumption",
                "Zone 3  Power Consumption"]


def hourly_demand(df):
    """Require complete, ordered 10-minute observations before resampling."""
    if len(df) == 0 or any(c not in df for c in ["DateTime", *ZONE_COLUMNS]):
        raise ValueError("Missing dated zone readings")
    dates = pd.DatetimeIndex(pd.to_datetime(df["DateTime"], format="%m/%d/%Y %H:%M", errors="raise"))
    if dates.hasnans or dates[0].minute != 0 or dates[0].hour != 0 or dates[-1].hour != 23 or dates[-1].minute != 50:
        raise ValueError("Complete midnight-to-midnight days required")
    if not dates.equals(pd.date_range(dates[0], dates[-1], freq="10min")):
        raise ValueError("Duplicate, unordered, off-grid or missing 10-minute observations")
    numeric = df[ZONE_COLUMNS].apply(pd.to_numeric, errors="raise")
    if not np.isfinite(numeric.to_numpy()).all() or (numeric < 0).any().any():
        raise ValueError("Non-finite or negative demand")
    numeric.index = dates
    return numeric.resample("h").mean()


def features(y):
    return pd.DataFrame(dict(hour=y.index.hour, weekday=y.index.dayofweek,
        month=y.index.month, yesterday=y.shift(24), week=y.shift(168),
        two_weeks=y.shift(336), mean=y.shift(24).rolling(168).mean())).dropna()


def fit_model(x,y):
    return HistGradientBoostingRegressor(loss="absolute_error", max_iter=95,
        max_leaf_nodes=15, random_state=42, early_stopping=False).fit(x,y)


def train():
    df = pd.read_csv(Path(__file__).parent / "data/power.zip")
    hourly = hourly_demand(df)
    out = []
    for number, col in enumerate(hourly):
        y = hourly[col]
        x = features(y)
        y = y.loc[x.index]
        split = len(y) - 28 * 24
        model = fit_model(x.iloc[:split], y.iloc[:split])
        truth = y.iloc[split:].to_numpy()
        pred = model.predict(x.iloc[split:])
        weekly = x.week.iloc[split:].to_numpy()

        def mae(a):
            return round(float(np.abs(truth - a).mean()), 2)

        out.append(
            dict(
                zone=number + 1,
                mae=mae(pred),
                baseline_mae=mae(weekly),
                mape=round(float(np.mean(np.abs(pred[truth > 0] / truth[truth > 0] - 1))), 4) if (truth > 0).any() else None,
                at=str(x.index[-24]),
                forecast=pred[-24:].round().astype(int).tolist(),
                actual=truth[-24:].round().astype(int).tolist(),
                baseline=weekly[-24:].round().astype(int).tolist(),
            )
        )
    return dict(
        metrics=dict(
            records=len(df),
            hours=len(hourly),
            holdout_hours=len(truth),
            mae=float(np.mean([z["mae"] for z in out])),
        ),
        zones=out,
    )


def validation_policy(hourly):
    """Choose each zone's fixed method on an earlier period, never test errors."""
    out = []
    horizon = 28 * 24
    if len(hourly) < 336 + 2 * horizon + 24:
        raise ValueError("Insufficient history for separate train/validation/test")
    for number, col in enumerate(hourly):
        x = features(hourly[col])
        y = hourly[col].loc[x.index]
        cut = len(x) - 2*horizon
        test = len(x) - horizon
        model = fit_model(x.iloc[:cut], y.iloc[:cut])

        def errors(x_part, y_part):
            truth = y_part.to_numpy()
            tree = model.predict(x_part)
            weekly = x_part.week.to_numpy()
            return {name: float(np.abs(truth-pred).mean()) for name,pred in
                (("weekly",weekly),("tree",tree),("blend",(tree+weekly)/2))}

        val = errors(x.iloc[cut:test], y.iloc[cut:test])
        # In an exact tie prefer the simple weekly baseline. No test inputs in selection.
        method = min(val, key=val.get)
        final = errors(x.iloc[test:], y.iloc[test:])
        out.append(dict(zone=number+1, method=method,
            validation_mae=val, test_mae=final, selected_test_mae=final[method]))
    return dict(train_hours=cut, validation_hours=horizon, test_hours=horizon,
        train_end=str(x.index[cut-1]), validation_start=str(x.index[cut]),
        validation_end=str(x.index[test-1]), test_start=str(x.index[test]),
        test_end=str(x.index[-1]), zones=out,
        mean_selected_test_mae=float(np.mean([z["selected_test_mae"] for z in out])),
        mean_weekly_test_mae=float(np.mean([z["test_mae"]["weekly"] for z in out])))


if __name__ == "__main__":
    # Materialize and verify the user project's pinned public aggregate data.
    from experiment import materialize
    import json
    materialize("data/power.zip", check=True)
    hourly = hourly_demand(pd.read_csv(Path(__file__).parent / "data/power.zip"))
    print(json.dumps(validation_policy(hourly), indent=2, allow_nan=False))
