# Methodology

## Domain and simulation

Two co-registered periods use an identical, fictional 192 × 128 raster with 30 × 30 m cells in a local Cartesian grid. Each cell is 900 m² or 0.09 ha. The frame represents 2,211.84 simulated hectares. Column and row indices increase rightward and downward. No real geographic coordinate system applies. Periods T1 and T2 are scenario states without calendar dates.

The deterministic seed is 48127. Spatial structures include sinuous river banks, a reservoir and a pond, ridge-based forest, textured grasslands, parcel-based cropland, settlement clusters and exposed quarry soil. Multi-scale interpolated noise perturbs boundaries. Each synthetic label has a reflectance profile with different responses across five bands. Soil mixing, neighboring class mixtures, spatial brightness, vegetation vigor, agricultural variation and sensor-like noise produce spectral overlap. The simulator clips reflectance to 0.002–0.85 before deriving features. This model approximates selected spatial and spectral patterns for teaching.

T2 applies the urban, degradation and recovery controls to simulated settlements, marginal forest and susceptible areas near water or quarries. The controls are intensities on a scale of 0–100. A predefined reservoir drawdown and modest pond expansion occur in T2. T2 also varies canopy vigor and pixel-level noise to make apparent change possible even at a cell with stable reference land cover. The noise slider changes the noise amplitude in both periods and leaves labels intact. Geometry and the baseline labels remain fixed when only scenario controls change.

## Spectral indices and rendering

| Index | Formula | Interpretation |
| --- | --- | --- |
| NDVI | `(NIR - Red) / (NIR + Red)` | Simulated red absorption and NIR canopy response |
| NDWI | `(Green - NIR) / (Green + NIR)` | McFeeters open-water formulation |
| NDBI | `(SWIR - NIR) / (SWIR + NIR)` | Built-up spectral contrast that can overlap with bare ground |

The variables are dimensionless simulated reflectances in named bands. Each index ranges from −1 to +1 for valid nonnegative operands. The implementation marks nonfinite or negative operands and denominators of 0.000001 or less as missing. Histograms and means skip missing indices. All generated reflectance values are finite and positive, so the current model pipeline receives finite features. An external-data implementation would need explicit nodata masking before fitting.

Natural-color uses red, green and blue. False-color maps NIR, red and green to display channels. Both use fixed display stretches for consistent visual comparison. Maps are rendered on Canvas using cell-preserving nearest-neighbor scaling. The NDVI difference color scale saturates beyond ±0.5 while the arithmetic difference retains its theoretical range of −2 to +2.

## Spatial split and sampling

The grid is divided into 24 blocks arranged in six columns by four rows. Block sides are 32 cells, or 960 m. Fixed zero-based row-major IDs 1, 5, 9, 12, 16 and 20 form the test set of 6,144 cells. A three-cell Chebyshev exclusion margin around the test blocks keeps training samples out of the immediately surrounding area. The unused training pool and exclusion buffer are visible in the split map.

For T1, eligible positions are shuffled independently within each class using a seeded generator, then drawn round-robin until the sample target is reached. Once a class is exhausted, other classes fill the remaining slots. The training count is capped by total eligibility. The test set contains every cell in the six held-out blocks. It preserves the local class distribution. T2 uses the same excluded positions to evaluate the T1 model under synthetic temporal change on unseen locations. These are two related evaluations of one grid, so they do not establish regional or cross-sensor generalization.

## JavaScript random forest

1. Assemble eight features per cell in order. Use Blue, Green, Red, NIR, SWIR, NDVI, NDWI and NDBI.
2. For each tree, draw a bootstrap sample with replacement from the selected training positions, using as many draws as there are training positions.
3. At each node, randomly choose a new subset of the eight features without replacement. Sort the node’s samples by each candidate feature and score thresholds between distinct adjacent values. The implementation maximizes `sum(left_count²) / left_size + sum(right_count²) / right_size`, equivalent to maximizing weighted Gini reduction over thresholds at that node.
4. Stop at the selected maximum depth, at a pure node, when no split improves impurity, or when a split would violate the minimum leaf size of four bootstrap observations. The leaf votes for its most frequent class.
5. Predict both full scenes with the T1 forest. The class with the most votes wins. Ties select the lowest class code. Vote confidence is the winning vote fraction and is uncalibrated.

The tree learner uses only features from sampled T1 training cells. Coordinates, period, class IDs and rule outputs are absent from the feature array. T1 class labels are training targets. T2 labels are used for reference change and evaluation only.

## Evaluation

The confusion matrix counts test cells with reference classes in rows and predictions in columns. Overall accuracy is the diagonal sum divided by all evaluated cells. Per class, precision is `TP / (TP + FP)`, recall is `TP / (TP + FN)` and F1 is `2 TP / (2 TP + FP + FN)`. Undefined denominators display as a dash and are omitted from the corresponding, equally weighted macro mean. Support counts test reference cells. Full-map confidence describes agreement. The error overlay colors errors only within the held-out blocks.

The split is fixed and visible throughout tuning. The results are exploratory if a user iterates on the settings using this same test set. A one-time, independently collected validation sample would be needed for a defensible accuracy claim outside this lab.

## Ecological change

The change table compares per-cell land cover between T1 and T2. Source can be T1/T2 predictions or T1/T2 generated reference labels. The selected source supplies the land cover transition matrix, water transitions, urban expansion and vegetation-class gains or losses. Forest, grassland and cropland form the vegetation-cover group. New built-up area is any non-built-up → built-up transition. Net water change is water gain minus loss. Counts become hectares by multiplying by 0.09.

NDVI difference is T2 NDVI minus T1 NDVI from the two reflectance scenes. This calculation is shared across change sources. The hotspot screen identifies changed cells with absolute NDVI difference of at least 0.15 and at least five changed cells in their 3 × 3 neighborhood, including the center. Edge cells are excluded from the neighborhood screen. Model disagreement, spectral noise and vigor changes can influence hotspots.

## Method references

- NASA Disasters Mapping Portal, Landsat NDVI. [Dataset and formula](https://science.data.nasa.gov/disasters/data-gallery/landsat-ndvi)
- Geoscience Australia, Digital Earth Australia tools, band indices. [McFeeters NDWI definition](https://knowledge.dea.ga.gov.au/_modules/dea_tools/bandindices/)
- Zha, Gao and Ni (2003), *Use of normalized difference built-up index in automatically mapping urban areas from TM imagery*. [DOI](https://doi.org/10.1080/01431160304987)
- Breiman (2001), *Random Forests*. [DOI](https://doi.org/10.1023/A:1010933404324)
- Roberts et al. (2017), *Cross-validation strategies for data with temporal, spatial, hierarchical, or phylogenetic structure*. [DOI](https://doi.org/10.1111/ecog.02881)
