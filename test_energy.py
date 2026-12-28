import unittest
import numpy as np
import pandas as pd
from energy import hourly_demand, features, ZONE_COLUMNS

class EnergyDataTests(unittest.TestCase):
    def setUp(self):
        dates = pd.date_range("2017-01-01", periods=144, freq="10min")
        self.df = pd.DataFrame({"DateTime": dates.strftime("%m/%d/%Y %H:%M"),
                                **{c: np.arange(144, dtype=float) for c in ZONE_COLUMNS}})
    def test_complete_day(self):
        hourly = hourly_demand(self.df)
        self.assertEqual(len(hourly), 24)
        self.assertEqual(hourly.iloc[0,0], 2.5)
        self.assertEqual(hourly.iloc[-1,0], 140.5)
    def test_refuse_partial_duplicate_or_bad_labels(self):
        for bad in [self.df.drop(index=3), pd.concat([self.df.iloc[:2],self.df.iloc[1:]]),
                    self.df.iloc[::-1], self.df.assign(**{ZONE_COLUMNS[0]: -1}),
                    self.df.assign(**{ZONE_COLUMNS[1]: np.nan}),
                    self.df.assign(**{ZONE_COLUMNS[1]: np.inf})]:
            with self.subTest(bad=bad.shape), self.assertRaises(ValueError):
                hourly_demand(bad)
    def test_day_ahead_features_never_read_forecast_day(self):
        y = pd.Series(np.arange(360, dtype=float), index=pd.date_range("2017-01-01",periods=360,freq="h"))
        baseline=features(y).iloc[-24:]
        replaced=y.copy()
        replaced.iloc[-24:]=100000
        pd.testing.assert_frame_equal(baseline,features(replaced).iloc[-24:])
        self.assertEqual(baseline.iloc[0]["week"],168)
        self.assertEqual(baseline.iloc[23]["yesterday"],335)

class PeakEventTests(unittest.TestCase):
    def test_strict_exceedance_confusion(self):
        from event_diagnostic import confusion
        result = confusion([1, 2, 3, 4], [3, 2, 1, 4], 2)
        self.assertEqual(result, dict(tp=1, fp=1, fn=1, tn=1,
                                      precision=.5, recall=.5))

    def test_undefined_denominators_are_not_perfect_scores(self):
        from event_diagnostic import confusion
        self.assertEqual(confusion([1, 2], [1, 2], 2),
                         dict(tp=0, fp=0, fn=0, tn=2, precision=None, recall=None))
        self.assertEqual(confusion([1, 3], [1, 2], 2),
                         dict(tp=0, fp=0, fn=1, tn=1, precision=None, recall=0.0))
        self.assertEqual(confusion([1, 2], [3, 2], 2),
                         dict(tp=0, fp=1, fn=0, tn=1, precision=0.0, recall=None))

    def test_peak_timing_and_first_maximum(self):
        from event_diagnostic import peak_timing
        truth = np.zeros(48)
        forecast = np.zeros(48)
        truth[[2, 4, 23 + 24]] = 5
        forecast[[2, 20 + 24]] = 5
        self.assertEqual(peak_timing(truth, forecast),
                         dict(mae_hours=1.5, exact_days=1, days=2))
        for a, p in [(truth[:-1], forecast[:-1]), (truth, forecast[:-1]),
                     (truth, np.full(48, np.nan))]:
            with self.assertRaises(ValueError):
                peak_timing(a, p)


if __name__ == "__main__":
    unittest.main()
