# Data dictionary

All rows are generated as **Synthetic Remote Sensing Data**. T1 is the baseline scenario and T2 is the follow-up. The 192-column by 128-row local grid has no geographic coordinates. The upper-left cell is `(0, 0)`. Its linear row-major index is `row × 192 + column`.

## Class codes

| Code | English | 中文 | Simulator meaning |
| ---: | --- | --- | --- |
| 0 | Forest | 森林 | Woody canopy on synthetic ridges or restored margins |
| 1 | Grassland | 草地 | Non-crop herbaceous cover and forest or water margins |
| 2 | Cropland | 农田 | Field parcels with varying crop vigor and soil exposure |
| 3 | Water | 水体 | River, reservoir and pond cells |
| 4 | Built-up | 建设用地 | Settlement clusters and their expansion zones |
| 5 | Bare ground | 裸地 | Exposed soil in quarries, degraded margins and reservoir drawdown |

## Raster fields

| Field | Type | Unit and notes |
| --- | --- | --- |
| `truth[i]` | Uint8 | Synthetic reference class code |
| `features[8*i+0…4]` | Float32 | Blue, Green, Red, NIR, SWIR reflectance fractions, clipped to 0.002–0.85 before Float32 storage |
| `features[8*i+5…7]` | Float32 | NDVI, NDWI, NDBI, dimensionless values in [−1, +1]. NaN means missing |
| `labels[i]` | Uint8 | Random forest predicted class code |
| `confidence[i]` | Float32 | Fraction of trees voting for the winning class |
| `spatial.split[i]` | Uint8 | 0 = unused training pool, 1 = held-out test, 2 = excluded buffer, 3 = actual training sample |
| `spatial.train`, `spatial.test` | Integer arrays | Linear cell indices. Training indices refer to T1 |
| `deltas[i]` | Float32 | T2 NDVI minus T1 NDVI, theoretical range [−2, +2] |
| `flags[i]` | Uint8 bitmask | 1 = changed class, 2 = new built-up, 4 = water loss, 8 = water gain, 16 = hotspot. Flags can coexist |

## Settings

| Key | Allowed values | Default | Meaning |
| --- | --- | ---: | --- |
| `urban` | 0–100, step 1 | 42 | Follow-up settlement growth intensity |
| `degradation` | 0–100, step 1 | 27 | Follow-up forest margin loss intensity |
| `restoration` | 0–100, step 1 | 20 | Follow-up revegetation intensity |
| `noise` | 0–100, step 1 | 30 | Pixel noise amplitude control for both observations |
| `samples` | 120–3,600, step 60 | 1,440 | Target count of distinct training cells |
| `trees` | 5–55, step 2 | 25 | Number of trained trees |
| `depth` | 2–16, step 1 | 9 | Maximum node depth, with the root at depth zero |
| `mtry` | 1–8, step 1 | 3 | Candidate feature count per split |

Numeric inputs are clamped to the allowed range and snapped to their step. Nonfinite or nonnumeric inputs fall back to defaults. Scenario controls are intensities. Their values do not represent percentages of land area.

## CSV analysis export

The UTF-8 CSV contains metadata, aggregate validation, spectra, index summaries, transitions and scenario totals. The English field names and units are stable across interface languages.

| Column | Meaning |
| --- | --- |
| `data_origin` | Synthetic data designation repeated in each row |
| `section` | `metadata`, `settings`, `training`, `area`, `validation`, `confusion`, `spectra`, `index`, `histogram`, `transitions` or `change` |
| `epoch` | T1, T2, T1→T2 or blank for run-wide metadata |
| `source` | Prediction, reference, held-out evaluation, reflectance, or blank for settings and run-wide metadata |
| `measure` | Statistical measure or configuration key |
| `group` | Class or index, when applicable |
| `destination` | Destination class, spectral band, or histogram interval, when applicable |
| `value` | Numeric result or metadata text. An empty value represents an undefined metric |
| `unit` | Cells, ha, fraction, index, m or metadata-specific unit |

Confusion-matrix rows store cell counts by reference → prediction. Transition rows store hectares by T1 → T2. Each valid normalized index is summarized into 24 equally sized bins across [−1, +1]. Bins include their lower edge and exclude their upper edge, except the last bin which includes +1. The PNG output is a rendered map image with a local scale indicator. The HTML report embeds its comparison maps and tabular results.
