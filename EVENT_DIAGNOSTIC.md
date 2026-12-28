# Historical threshold-event and peak timing reliability · 2026-12-28

The app's peak/threshold comparison is a point-forecast comparison, not a guarantee. This opt-in CPU diagnostic checks whether low historical MAE actually translates into useful threshold alerts or accurate peak timing. No code in the inference path, dataset, model weights, demo or default forecast behavior changes.

## Frozen chronological protocol

- Same pinned, public UCI Tetouan aggregate data: 52,416 ten-minute rows, 8,736 complete hourly averages, Jan 1–Dec 30 2017. Exact archive size 1,401,688 bytes; SHA-256 `3c4bf684161180937043a9fb65701a83d44b740b0d42f0492b6e7aec57ddbbfe`.
- Train the existing fixed HGB on 7,056 feature-eligible hours through Nov 4 inclusive. Per-zone threshold is the 90th percentile of **all observed training-period hourly demand** (Jan 1–Nov 4), fixed before scoring test outcomes. This is a statistical cutoff, not a measured physical capacity.
- Choose the MAE policy from weekly naive, HGB and fixed 50/50 blend on Nov 5–Dec 2 only (672 hours), consistent with the previous selection diagnostic.
- Evaluate Dec 3–30 (672 hours, 28 days per zone). Each midnight forecast uses previously observed values only; earlier test days can supply history for later origins. These are already examined historical test dates, **not independent validation or a 28-day-ahead forecast**. Never retune the threshold or method based on this test.
- Hourly event: demand strictly greater than threshold; equality does not exceed. Daily event: any of the 24 hours exceeds the threshold. Peak timing: absolute difference in hour-of-day of observed/predicted maxima; first maximum wins ties. Precision and recall are undefined when their denominators are zero (JSON null), not perfect scores.

## Actual measured results

Training q90 values in original demand units:

| Zone | Threshold | Actual test event hours | Actual test event days | Validation MAE-selected method |
|---|---:|---:|---:|---|
| 1 | 42956.74 | 1 | 1 | Blend |
| 2 | 27206.03 | 179 | 28 | Blend |
| 3 | 27491.37 | 0 | 0 | HGB |

Hourly event counts and daily peak timing:

| Zone | Method | TP | FP | FN | TN | Precision | Recall | Peak hour MAE (h) | Exact peak days |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Weekly | 0 | 0 | 1 | 671 | — | 0% | 0.143 | 24/28 |
| 1 | HGB | 0 | 0 | 1 | 671 | — | 0% | 0.321 | 21/28 |
| 1 | Blend | 0 | 0 | 1 | 671 | — | 0% | 0.107 | 25/28 |
| 2 | Weekly | 164 | 9 | 15 | 484 | 94.80% | 91.62% | 0.250 | 22/28 |
| 2 | HGB | 174 | 6 | 5 | 487 | 96.67% | 97.21% | 0.571 | 17/28 |
| 2 | Blend | 168 | 6 | 11 | 487 | 96.55% | 93.85% | 0.321 | 21/28 |
| 3 | Weekly | 0 | 0 | 0 | 672 | — | — | 0.893 | 14/28 |
| 3 | HGB | 0 | 0 | 0 | 672 | — | — | 0.857 | 13/28 |
| 3 | Blend | 0 | 0 | 0 | 672 | — | — | 0.750 | 16/28 |

Daily event confusion (TP/FP/FN/TN) is identical across all three methods within each zone: zone 1 **0/0/1/27**, zone 2 **28/0/0/0**, zone 3 **0/0/0/28**. Zone 1 misses the only observed event despite 671/672 non-event hours correctly classified. Zone 3 has no positive events, so recall cannot be assessed; zone 2 has no negative days, so detecting every day is not evidence of discrimination. On zone 2, HGB detected more event hours than the preselected blend but is **not** selected on this reused historical test. Lower point MAE does not by itself establish better alert reliability or peak-hour correctness.

The results support no promotion, operational alert guarantee, current forecast, or model quality improvement. A real feeder capacity, new representative labeled periods with both event and non-event examples, and appropriate cost-sensitive event validation would be needed before operational use.

## Reproduce locally

Uses existing `energy.py` preprocessing/features/fixed model functions. Requires the **already available** pinned archive; this script performs no downloads, writes or artifact export. Python environment used: NumPy 2.3.5, pandas 2.2.3, scikit-learn 1.8.0.

```sh
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 python event_diagnostic.py data/power.zip
python -m unittest test_energy.py
```

Prints aggregate JSON only, including complete confusion counts, precision/recall, peak timing and validation/test MAEs. Synthetic regression fixtures cover exact-threshold equality, no-positive and no-alert denominators, tied first peak, and malformed/incomplete peak timing inputs.
