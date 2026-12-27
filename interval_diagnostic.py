"""Historical next-day uncertainty diagnostic for pinned Tetouan data.

Validation chooses the point method; a later calibration period quantifies
day-block errors; the final historical test is never used for either.
No trained artifact or production confidence interval is emitted.
"""
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd

from energy import hourly_demand, features, fit_model

HOURS_PER_DAY = 24
PERIOD_HOURS = 28 * HOURS_PER_DAY
COVERAGE = 0.90


def daily_errors(truth, prediction):
    y=np.asarray(truth,dtype=float)
    pred=np.asarray(prediction,dtype=float)
    if (y.ndim!=1 or pred.shape!=y.shape or not len(y) or len(y)%HOURS_PER_DAY or
        not np.isfinite(y).all() or not np.isfinite(pred).all() or (y<0).any() or (pred<0).any()):
        raise ValueError("Aligned, finite, nonnegative complete days required")
    return np.abs(y-pred).reshape(-1,HOURS_PER_DAY)


def calibrated_radius(truth,prediction,coverage=COVERAGE):
    """Finite-sample rank on daily maxima, no interpolation or test data."""
    scores=daily_errors(truth,prediction).max(axis=1)
    if not 0<coverage<1:
        raise ValueError("Coverage must be strictly between zero and one")
    rank=math.ceil((len(scores)+1)*coverage)
    if rank>len(scores):
        raise ValueError("Too few calibration days for requested coverage")
    return float(np.sort(scores)[rank-1])


def evaluate_intervals(truth,prediction,radius):
    errors=daily_errors(truth,prediction)
    y=np.asarray(truth,dtype=float)
    pred=np.asarray(prediction,dtype=float)
    if not np.isfinite(radius) or radius<0:
        raise ValueError("Radius must be finite and nonnegative")
    lower=np.maximum(0,pred-radius)
    upper=pred+radius
    if not np.isfinite(upper).all():
        raise ValueError("Nonfinite intervals")
    inside=((y>=lower)&(y<=upper)).reshape(-1,HOURS_PER_DAY)
    return dict(mae=float(errors.mean()),days=int(len(inside)),whole_days_covered=int(inside.all(axis=1).sum()),
        whole_day_coverage=float(inside.all(axis=1).mean()),hourly_coverage=float(inside.mean()),
        mean_width=float(np.mean(upper-lower)),
        below=int((y<lower).sum()),above=int((y>upper).sum()))


def evaluate(hourly):
    idx=hourly.index
    if (hourly.empty or not isinstance(idx,pd.DatetimeIndex) or idx.tz is not None or len(idx)%HOURS_PER_DAY or
        len(idx)<336+3*PERIOD_HOURS+HOURS_PER_DAY or idx[0]!=idx[0].normalize() or
        not idx.equals(pd.date_range(idx[0],idx[-1],freq="h"))):
        raise ValueError("Complete hourly source-calendar days required")
    if not np.isfinite(hourly.to_numpy(dtype=float)).all() or (hourly<0).any().any():
        raise ValueError("Finite nonnegative demand required")
    zones=[]
    for i,col in enumerate(hourly.columns):
        y=hourly[col]
        x=features(y)
        if not x.index.equals(idx[336:]):
            raise ValueError("Feature timestamps do not match complete source hours")
        y=y.loc[x.index]
        select_start=len(x)-3*PERIOD_HOURS
        calibrate_start=len(x)-2*PERIOD_HOURS
        test_start=len(x)-PERIOD_HOURS
        if (select_start<=0 or any(x.index[j].hour for j in (select_start,calibrate_start,test_start))):
            raise ValueError("Train/selection/calibration/test boundaries must be complete days")
        model=fit_model(x.iloc[:select_start],y.iloc[:select_start])
        def preds(left,right):
            subset=x.iloc[left:right]
            tree=model.predict(subset)
            weekly=subset.week.to_numpy()
            return {"weekly":weekly,"tree":tree,"blend":(tree+weekly)/2}
        selection=preds(select_start,calibrate_start)
        selection_truth=y.iloc[select_start:calibrate_start].to_numpy()
        scores={k:float(daily_errors(selection_truth,v).mean()) for k,v in selection.items()}
        # Deterministic selection, ties favor the simple weekly baseline.
        chosen=min(scores,key=scores.get)
        cal=preds(calibrate_start,test_start)
        cal_truth=y.iloc[calibrate_start:test_start].to_numpy()
        fixed_radii={method:calibrated_radius(cal_truth,cal[method]) for method in set(("weekly",chosen))}
        test=preds(test_start,len(x))
        truth=y.iloc[test_start:].to_numpy()
        # No test-based choice; compare the fixed selected method and baseline.
        zones.append(dict(zone=i+1,selected_method=chosen,selection_mae=scores,
            selected_radius=fixed_radii[chosen],weekly_radius=fixed_radii["weekly"],
            selected_test=evaluate_intervals(truth,test[chosen],fixed_radii[chosen]),
            weekly_test=evaluate_intervals(truth,test["weekly"],fixed_radii["weekly"])))
    return dict(target_whole_day_coverage=COVERAGE,calibration_days=28,test_days=28,
        train_hours=select_start,selection_hours=PERIOD_HOURS,calibration_hours=PERIOD_HOURS,test_hours=PERIOD_HOURS,
        train_end=str(x.index[select_start-1]),selection_start=str(x.index[select_start]),
        selection_end=str(x.index[calibrate_start-1]),calibration_start=str(x.index[calibrate_start]),
        calibration_end=str(x.index[test_start-1]),test_start=str(x.index[test_start]),
        test_end=str(x.index[-1]),zones=zones,
        caveat="Historical daily-block coverage diagnostic; serial dependence and previously seen test period mean no future guarantee.")


def main():
    from experiment import materialize
    materialize("data/power.zip",check=True)
    hourly=hourly_demand(pd.read_csv(Path(__file__).parent/"data/power.zip"))
    print(json.dumps(evaluate(hourly),indent=2,allow_nan=False))


if __name__=="__main__":
    main()
