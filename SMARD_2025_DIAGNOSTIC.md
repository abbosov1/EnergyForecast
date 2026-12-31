# SMARD Germany, independent retrospective method check (2026-12-31)

**Outcome: keep the fixed weekly baseline.** This offline diagnostic uses a different national grid and does not validate Tetouan's deployed estimator, Uzbekistan demand, future availability or an operational as-issued forecast. No production data, model, app, threshold or deployment changed.

## Source and exact local input

Source: **Bundesnetzagentur | SMARD.de**, CC BY 4.0 ([data use](https://www.smard.de/en/datennutzung); [download](https://www.smard.de/en/downloadcenter/download-market-data/); [hourly/quarter-hour energy](https://www.smard.de/page/en/wiki-article/5884/203918/energy-and-power); [clock change](https://www.smard.de/en/how-changing-the-clock-is-processed-in-smard-data-211236)). Retrieved 31 December 2026 via the official selective UI: Electricity consumption → Actual consumption → Country: Germany → Hour → CSV. This evaluates only the primary `grid load [MWh] Calculated resolutions` column, not residual, hydro-pumped storage, or forecast. MWh per complete physical hour is numerically equal to mean MW over that hour; there is no inference about intrahour peaks.

| Export | Picker From/To | Visible summary | Bytes | SHA-256 |
|---|---|---|---:|---|
| DST preflight | 10/26/2025 – 10/26/2025 | 10/25/2025 – 10/26/2025 | 2,158 | `b427294322ee076bc2a72355a3cf7fca3d74b1f7a2020723cfa84a068e79aafc` |
| Guarded year | 01/01/2025 – 01/01/2026 | 12/31/2024 – 01/01/2026 | 704,402 | `6eeb52337462e458c34362d374840a5215ac747a1d30cf1a2d96d31a5a0bbce0` |

The 24 preflight rows exactly match the year export (zero-based rows 7152–7175). The year export contains 8,784 rows (UTC start 2024-12-31 19:00 through 2026-01-01 18:00); no missing/negative/non-finite primary values, and every UTC start is consecutive. Europe/Berlin local timestamps contain 23 rows on March 30 and 25 on October 26. The two 02:00 starts on October 26 occur in ordered succession, with grid loads 40,843.99 and 40,237.03 MWh. The documented order and observed contiguous UTC sequence resolve the first to CEST (+02:00), second to CET (+01:00). The nominal local end label is start+1 local hour even at the clock change; true interval duration is determined by the contiguous UTC starts. No deduplication, relabeling as UTC without conversion or imputation. Only UTC year 2025 retained: 8,760 rows, 24 guard rows excluded. Primary annual mean 53,175.349807 MWh.

## Fixed chronological experiment

The first 336 hours are warmup. Fit HGB on 4,008 eligible January–June hours, July–September validation 2,208 hours, October–December test 2,208. Fixed HGB (100 iterations, 15 leaves, learning rate 0.08, L2=1, no early stopping, seed 42). Features are load at lags 48, 168 and 336 hours; 168-hour mean ending 48 hours before target; UTC hour/weekday/month and Berlin hour/weekday. Sensitivity replaces lag 48 and the mean endpoint with 72. Predictions are interpreted as issued at UTC midnight; newest candidate feature in the 48-hour experiment is at least 25 hours before issue, the fixed 168-hour baseline at least 145 hours before issue. No observations newer than the assumed cutoff, and all methods score identical target rows. Past observed test-period lags are used only after the assumed delay; this is retrospective, publication vintages and real-time latency/revisions are unknown. The fixed weekly baseline is a 168 elapsed-hour lag, not same local clock-hour around DST. Threshold is the training-period 90th percentile of all 4,344 January–June values (66,828.407 MWh); events use strictly `forecast > threshold` and `actual > threshold`.

| Method | Validation MAE (MWh) | Test MAE (MWh) | Test predicted events | TP | FP | FN |
|---|---:|---:|---:|---:|---:|---:|
| 168-hour baseline | 1,376.40 | 2,849.80 | 333 | 238 | 95 | 95 |
| fixed HGB, 48h | 2,135.69 | 3,278.09 | 232 | 195 | 37 | 138 |
| fixed HGB, 72h sensitivity | 2,598.44 | 3,097.24 | 266 | 206 | 60 | 127 |

Validation has zero observed and predicted exceedances for every method, so it cannot establish event sensitivity. Test has 333 observed events. Both candidate variants are worse than the weekly baseline on validation and test MAE, and both miss more test threshold events. Do not select or promote a candidate based on the test; no tuning or generalized accuracy claim.

## Reproduce (offline)

Obtain the official CSV through the filters above. Files are not committed; publication data may be revised, so verify the SHA-256 if reproducing these exact historical numbers. With Python 3.12, NumPy 2.3.5 and scikit-learn 1.8.0 already installed:

```bash
python -m unittest test_smard_2025.py
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 python evaluate_smard_2025.py /path/to/local/smard.csv
```

Synthetic parser tests cover repeated autumn folds, the absent spring hour, missing/reordered/duplicate timestamps, invalid grid loads and malformed source schema; these tests are not accuracy evidence. The evaluator outputs aggregate JSON and source digest, reads only the explicit local path and never downloads data. No real-time forecast vintage, model asset, raw CSV, deployment or production change is included.
