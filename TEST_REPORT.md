# EcoWatch AI test report

**Observed on December 27, 2026.** Windows, Node.js 24.19.0 and headless Chrome 159.0.8154.113. The application was launched through the delivered `index.html` file URL with browser network emulation set to offline.

## Numerical verification

All eight cases in `tests/core.test.cjs` passed.

| Test | Observation |
| --- | --- |
| Index formulas and invalid input | A known five-band vector yielded NDVI 0.6666667, NDWI −0.4705882 and NDBI −0.25. The tests covered ±1 endpoints, near-zero denominators, negative values, NaN, infinity and denominator overflow. |
| Learned decision boundary | The forest separated two held-out probes in a controlled dataset. Reversing the training labels reversed both predictions. Training with an empty sample raised an explicit error. |
| Spatial split | All 6,144 test cells belonged to the six specified blocks. The default training sample contained 1,440 distinct cells with 240 per class. No sampled point was in a test block or within three cells of one under Chebyshev distance. |
| Scoring | A hand-built confusion matrix verified overall accuracy, precision, recall and F1, including undefined metrics. Direct cell-by-cell recomputation matched T1 and T2 accuracy. |
| Determinism and raster math | Independent default runs reproduced the synthetic rasters, samples, predictions, confidence, and change outputs. Checks recomputed all three indices for every cell in both scenes. Histogram totals and class counts reconciled with the scene size. |
| Scenario controls | In isolated extreme-setting comparisons, urban expansion increased T2 built-up area, degradation decreased T2 forest, and recovery increased T2 forest. T1 labels stayed identical under those controls. Changing noise varied features and preserved reference labels. |
| Change arithmetic | Transition totals equaled 24,576 cells for both sources. Transition counts and bit flags independently reconciled, as did net water change and mean ΔNDVI. Every flagged hotspot met the documented neighborhood rule. |
| Parameter limits | All-minimum and all-maximum runs completed with valid predictions, 120 and 3,600 training cells respectively, and the same 6,144 held-out positions. Malformed settings were sanitized. All-missing index summaries used null means and empty bins. |

## Browser verification

- Loaded and trained the delivered standalone HTML offline. The default metrics matched the numerical run. The monitored page reported zero HTTP(S) requests, zero captured runtime exceptions and zero error-level console events.
- Switched natural and false color, all five bands, all three indices, predicted and reference land cover, both periods, and the histogram selection. Used real mouse and keyboard events to inspect cells.
- Verified all 36 confusion matrix entries were rendered, one per-class row existed for each of six land cover classes, and the split, error and confidence layers updated. Selected T2 to verify its held-out score.
- Switched predicted and reference change analyses and exercised class, urban, water, NDVI difference and hotspot overlays. Verified all 36 transition table entries rendered.
- Downloaded the CSV and checked the origin label, T2 score and reference-transition rows. Downloaded the HTML report and reopened it offline with both embedded raster images and the expected reference-change area. Checked exported PNG dimensions and signatures for the single-map and two-map layouts.
- Staged new urban, noise, sample and forest settings and confirmed visible results held steady until **Run analysis**. The completed run used 3,600 training cells and showed differences from the prior run. Reset then re-ran to reproduce the default comparison.
- Switched English and Simplified Chinese. Tested all three views at an emulated 390 CSS pixel width, with no page-level horizontal overflow. Verified the mobile settings shortcut and reviewed the mobile screenshot.

## Observed default experiment

| Synthetic held-out metric | T1 | T2 |
| --- | ---: | ---: |
| Overall accuracy | 84.26% | 83.69% |
| Macro precision | 87.72% | 86.37% |
| Macro recall | 88.12% | 85.64% |
| Macro F1 | 87.89% | 85.97% |

| Comparison measure | Predicted labels | Synthetic reference labels |
| --- | ---: | ---: |
| Changed cover | 5,404 cells / 486.36 ha | 1,911 cells / 171.99 ha |
| New built-up area | 792 cells / 71.28 ha | 671 cells / 60.39 ha |
| Net water change | −17.10 ha | −16.83 ha |
| Potential hotspots | 1,201 cells / 108.09 ha | 1,226 cells / 110.34 ha |

Both comparisons share the same mean ΔNDVI of −0.005987 because it is derived from the two reflectance fields. The substantial difference in changed cover illustrates error propagation in post-classification change detection.

## Screenshot evidence

| Captured PNG | Dimensions |
| --- | ---: |
| `01-natural-color.png` | 2,160 × 1,680 |
| `02-land-cover.png` | 2,160 × 1,680 |
| `03-spatial-validation.png` | 2,160 × 2,355 |
| `04-change-analysis.png` | 2,160 × 2,040 |
| `05-mobile-ndvi.png` | 1,170 × 2,532 |
| `06-devpost-thumbnail.png` | 2,520 × 1,680 |

Visual review covered the map and scale overlays, the confusion matrix, the error layer, aligned comparison maps, the transition matrix, the Chinese mobile layout and the 3:2 thumbnail. Capture heights were increased for the evaluation and change tabs to include the full diagnostic or transition evidence.

## Reproduction and limits

Run `node --test --test-isolation=none tests/core.test.cjs` and `node tests/browser.cjs ../../work` from the project folder. The managed Windows session timed out on initial Edge startup. The successful local Chrome test used a temporary browser profile and the opt-in `ECOWATCH_TEST_ISOLATED=1` launch setting. This confines the alternate launch configuration to the controlled test runner. The delivered HTML uses standard browser settings.

During review, the index selector was synchronized with the histogram, and index arithmetic gained an explicit overflow guard. Numerical and browser suites were rerun afterward. The tested browser and emulated mobile scope is specified above. Physical phones, Firefox and Safari were outside this test run. All model performance figures describe the delivered synthetic scenes.
