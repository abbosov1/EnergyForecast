import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
from interval_diagnostic import calibrated_radius,evaluate_intervals,evaluate,PERIOD_HOURS


class IntervalDiagnostics(unittest.TestCase):
    def test_non_interpolated_day_max_quantile(self):
        # 28 daily blocks, 90% finite-sample rank ceil(29*.9)=27.
        truth=np.repeat(np.arange(1,29),24).astype(float)
        self.assertEqual(calibrated_radius(truth,np.zeros(len(truth))),27)
        with self.assertRaisesRegex(ValueError,"Too few"):
            calibrated_radius(truth[:24],np.zeros(24))
        for target in (0,1,-.1,np.nan):
            with self.assertRaises(ValueError):calibrated_radius(truth,np.zeros(len(truth)),target)
    def test_whole_days_not_independent_hours(self):
        truth=np.ones(48);truth[-1]=3
        result=evaluate_intervals(truth,np.zeros(48),2)
        self.assertEqual(result["whole_days_covered"],1)
        self.assertEqual(result["whole_day_coverage"],.5)
        self.assertEqual(result["hourly_coverage"],47/48)
        self.assertEqual(result["mean_width"],2)  # nonnegative lower limit
        self.assertEqual(result["above"],1)
        for bad_y,bad_pred in [(truth[:-1],np.zeros(47)),(truth,np.zeros(47)),
                                (truth,np.full(48,np.nan)),(truth,np.full(48,-1))]:
            with self.assertRaises(ValueError):evaluate_intervals(bad_y,bad_pred,2)
        with self.assertRaises(ValueError):evaluate_intervals(truth,np.zeros(48),-1)
    def test_test_labels_cannot_change_choice_or_radius(self):
        n=336+3*PERIOD_HOURS+48
        idx=pd.date_range("2017-01-01",periods=n,freq="h")
        y=100+np.arange(n)%24+np.arange(n)//24%7
        hourly=pd.DataFrame({"zone":y.astype(float)},index=idx)
        changed=hourly.copy()
        changed.iloc[-PERIOD_HOURS:]=5000
        class Model:
            def predict(self,part):return part.yesterday.to_numpy()
        with patch("interval_diagnostic.fit_model",side_effect=lambda *_: Model()) as fit:
            before=evaluate(hourly)
            after=evaluate(changed)
            self.assertEqual(fit.call_count,2)
            # Fit receives only hours before the selection interval.
            self.assertEqual(len(fit.call_args_list[0].args[0]),48)
            self.assertEqual(len(fit.call_args_list[1].args[0]),48)
        for a,b in zip(before["zones"],after["zones"]):
            self.assertEqual(a["selected_method"],b["selected_method"])
            self.assertEqual(a["selected_radius"],b["selected_radius"])
            self.assertEqual(a["weekly_radius"],b["weekly_radius"])
            self.assertNotEqual(a["selected_test"]["mae"],b["selected_test"]["mae"])
        with self.assertRaisesRegex(ValueError,"Complete hourly"):
            evaluate(hourly.drop(hourly.index[3]))
