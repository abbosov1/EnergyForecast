# Day-ahead uncertainty and selection stability · 2026-12-27

The current browser displays point forecasts and threshold comparisons. Their precision is not a confidence interval. The preceding historical comparison selected fixed zone methods on one 28-day validation period; that does not show that method choice is stable under an earlier selection period, or that demand peaks stay within a useful band.

This separate CPU diagnostic uses the pinned public UCI Tetouan dataset (52,416 ten-minute observations; 8,736 hourly averages, same source-calendar convention; SHA-256 verified against `sources.json`). No new data, model artifact, browser behavior or Hugging Face release changed.

## Strict rolling-origin day blocks

- Training: 6,384 feature-eligible hours, ending 2017-10-07 23:00.
- Method selection: Oct 8–Nov 4, 672 hours; choose fixed weekly naive, HGB, or fixed equal-weight blend by MAE per zone.
- Calibration: Nov 5–Dec 2, 672 hours; freeze method, compute daily maximum absolute errors across all 24 hours. At target 90%, the finite-sample rank is `ceil((28+1)*.90)=27` (27th smallest of 28 day maxima). Use this fixed radius on each forecast hour, clipping the lower demand bound at zero. Calibrate weekly naive independently on the exact same period for comparison.
- Historical test: Dec 3–30, 672 hours. Each one-day forecast can use only previously observed demand; earlier test days become history for later forecast origins. Do not select methods/radii on these already seen labels. This is **not** a 28-day-ahead recursive forecast.

Calendar boundaries are disjoint; no timestamp gaps or non-finite/negative readings are accepted. Whole-day coverage counts a day only if **all 24 observations** lie within the band, not an average of 24 hour-level success flags.

## Actual measured CPU diagnostic

| Zone | Validation-selected method | Test MAE selected / weekly | Calibrated radius selected / weekly | Whole test days covered selected / weekly | Mean interval width selected / weekly |
|---|---|---:|---:|---:|---:|
| 1 | HGB | 825.77 / 730.38 | 5561.16 / 4811.28 | 28/28 / 28/28 | 11122.32 / 9622.56 |
| 2 | 50/50 blend | 801.89 / 781.87 | 4034.04 / 4798.94 | 27/28 / 27/28 | 8068.08 / 9597.87 |
| 3 | HGB | 549.21 / 555.61 | 6460.24 / 8017.35 | 28/28 / 28/28 | 12920.47 / 15960.29 |
| Equal-zone mean / total days | | 725.62 / **689.29** | | 83/84 / 83/84 | 10703.62 / 11726.91 |

Actual hourly coverage is 99.80% for selected methods and 99.75% for weekly naive; these impressive-looking values mask very wide bands and a missed day in zone 2 (four hours above the selected upper band, five above the weekly upper band). Both achieved 83 of 84 zone-days on an already seen historical test, but the selected methods performed **worse** on point MAE than weekly naive. Relative to the prior experiment, the training cutoff and selection interval change; do not interpret differences as a new model accuracy gain. We do not promote this candidate.

The 90% target is a calibration design choice, not a promise. Serial demand observations and days are not exchangeable; weather/seasonal regime shifts can change future errors. The test sample is small and reused; empirical coverage is not proof of future coverage and interval width matters for operations. A new labeled later aggregate-demand period, genuine per-feeder validation, and width/coverage evaluation against a simple weekly baseline are needed before showing uncertainty bands or operational threshold confidence in production. Do not transfer Tetouan intervals onto unknown-region CSVs.

## Reproduce

Tested CPU versions: NumPy 2.3.5, pandas 2.2.3, scikit-learn 1.8.0.

```sh
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 python interval_diagnostic.py
python -m unittest test_energy test_interval_diagnostic
```

The command uses the existing checksum-pinned public source downloader and prints per-zone aggregate results only. Unit tests use fictional arrays to check the finite-sample rank, whole-day vs hourly distinction, input rejection, and that perturbing historical test labels cannot change selected methods or calibration radii. No calibration values or trained weights are deployed.
