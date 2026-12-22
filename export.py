"""Next-day hourly demand at three Tetouan feeders. No future weather inputs."""

from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor


from trees import pack
import json

def train():
    df = pd.read_csv(
        Path(__file__).parent / "data/power.zip",
        parse_dates=["DateTime"],
        index_col="DateTime",
    )
    hourly = df.iloc[:, -3:].resample("h").mean()
    if hourly.isna().any().any():
        raise ValueError("Gaps in hourly series")
    out = []
    for number, col in enumerate(hourly):
        y = hourly[col]
        x = pd.DataFrame(
            dict(
                hour=y.index.hour,
                weekday=y.index.dayofweek,
                month=y.index.month,
                yesterday=y.shift(24),
                week=y.shift(168),
                two_weeks=y.shift(336),
                mean=y.shift(24).rolling(168).mean(),
            )
        ).dropna()
        y = y.loc[x.index]
        split = len(y) - 28 * 24
        model = HistGradientBoostingRegressor(
            loss="absolute_error",
            max_iter=95,
            max_leaf_nodes=15,
            random_state=42,
            early_stopping=False,
        ).fit(x.iloc[:split], y.iloc[:split])
        truth = y.iloc[split:].to_numpy()
        pred = model.predict(x.iloc[split:])
        weekly = x.week.iloc[split:].to_numpy()

        def mae(a):
            return round(float(np.abs(truth - a).mean()), 2)

        out.append(dict(pack(model),history=y.iloc[split-336:].round(5).tolist(),
                        start=str(y.index[split]),mae=mae(pred),baseline=mae(weekly)))
    (Path(__file__).parent / "webapp/model.json").write_text(json.dumps(out,separators=(",",":")))
if __name__ == "__main__":
    train()
