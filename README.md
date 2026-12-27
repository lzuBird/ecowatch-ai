# EcoWatch AI

**Machine Learning-Based Land Cover Classification and Ecological Monitoring Platform**

EcoWatch AI is an offline remote sensing lab for AI for Humanity 2026, AI for Sustainability. It generates two registered multispectral scenes, trains a random forest in the browser and compares land cover, vegetation and water across periods. All imagery and labels are **Synthetic Remote Sensing Data**. The application is an educational and research-methods prototype.

**[Open the live EcoWatch AI demo](https://lzubird.github.io/ecowatch-ai/)**

## Run the application

1. Extract the ZIP to a normal folder and open [index.html](index.html) in a current desktop browser. The HTML file is self-contained and runs over a local file URL. The first analysis starts automatically.
2. In **Explore imagery**, select T1 or T2 and switch among natural color, false color, predicted land cover, reference classes, individual bands and indices. Click a map cell or focus the map and use arrow keys to inspect labels, vote agreement and index values.
3. In **Model evaluation**, inspect test metrics, the confusion matrix, test-block and buffer geometry, held-out errors and tree-vote confidence. Switch periods to compare spatial holdout performance and follow-up transfer.
4. In **Change analysis**, compare the aligned maps and select a change overlay. Switch between predictions and synthetic reference labels to see how classification uncertainty affects change estimates.
5. Adjust scenario or forest settings and select **Run analysis**. The interface marks pending changes until processing completes. The model summary shows changes in T1/T2 test accuracy and predicted change area versus the preceding run. **Reset** restores the control defaults. Run again to apply them.
6. Use **Export** to download a tidy analysis CSV, a self-contained HTML report or a map PNG. The CSV carries both change sources. The report uses the selected source in Change analysis. In Change analysis the PNG includes both maps. **中文** switches the interface to Simplified Chinese.

On a narrow screen, **Settings** jumps to the scenario controls. Modern Chrome or Edge supports the full offline workflow. No API key, cloud service, live basemap, npm package or separate data download is needed.

## Default experiment

The default run generates 24,576 cells at 30 m resolution in each period, trains on 1,440 T1 samples and evaluates 6,144 spatially held-out cells per period. The random forest uses 25 trees, maximum depth nine and three candidate features per split. The four default scenario intensities are 42 urban expansion, 27 vegetation degradation, 20 greening recovery and 30 sensor noise, each on a 0–100 control scale.

| Synthetic held-out metric | T1 | T2 |
| --- | ---: | ---: |
| Overall accuracy | 84.3% | 83.7% |
| Macro precision | 87.7% | 86.4% |
| Macro recall | 88.1% | 85.6% |
| Macro F1 | 87.9% | 86.0% |

## Project files

| File | Purpose |
| --- | --- |
| [PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md) | English Devpost project story |
| [METHODOLOGY.md](METHODOLOGY.md) | Scene synthesis, formulas, spatial validation and change logic |
| [DATA_DICTIONARY.md](DATA_DICTIONARY.md) | Data fields, units, settings and export schema |
| [MODEL_CARD.md](MODEL_CARD.md) | Intended use, evidence and limitations |
| [TEST_REPORT.md](TEST_REPORT.md) | Observed numerical and browser tests |
| [RESPONSIBLE_AI.md](RESPONSIBLE_AI.md) | Bias, uncertainty and evaluation considerations |
| [AI_DISCLOSURE.md](AI_DISCLOSURE.md) | AI-assisted development and code provenance |
| [SUBMISSION_GUIDE.md](SUBMISSION_GUIDE.md) | Chinese Devpost submission guide |
| `src/` | Editable browser application source |
| `tests/` | Repeatable numerical and browser checks |
| `screenshots/` | Actual English desktop and Chinese mobile browser captures |

## Rebuild and test

Node.js 24 was used for the build and tests. Running the finished HTML needs only a browser.

```text
node build.cjs
node --test --test-isolation=none tests/core.test.cjs
node tests/browser.cjs ../../work --screenshots
```

The browser runner uses an installed Chromium executable. Set `ECOWATCH_BROWSER` if it is in a custom location. The optional `--screenshots` flag replaces the delivered captures. Omit the flag to keep them.
