# Model card

**Model:** EcoWatch AI random forest  
**Task:** Six-class land cover classification  
**Implementation:** JavaScript CART-style forest with bootstrapping, Gini splitting and node-wise feature subsampling  
**Data:** Synthetic Remote Sensing Data  
**Intended users:** Remote sensing students, instructors and researchers prototyping validation workflows

## Intended use

Explore how sensor noise, model capacity, sample size and spatial holdouts affect a land cover pipeline. Review errors before interpreting post-classification change. The prototype should be used for education and workflow verification. Operational mapping, environmental enforcement, land transactions, restoration targeting and assessments of real places require separately validated observations and workflows.

## Input, fit and output

The input vector contains five simulated reflectance features and NDVI, NDWI and NDBI. The default forest uses 25 trees, a maximum depth of nine, three candidate features per node and a minimum of four bootstrap observations per leaf. It reads 1,440 T1 training labels drawn as 240 unique spatial samples per class. Each period receives a six-class prediction and per-cell vote agreement. The model is retrained on each applied settings run. No pretrained weights are bundled.

## Default spatial holdout

Six full blocks and a surrounding three-cell buffer are excluded from training. Both periods are tested on the same 6,144 withheld locations. T2 shows synthetic temporal transfer from a T1-only model.

| Metric | T1 | T2 |
| --- | ---: | ---: |
| Accuracy | 84.3% | 83.7% |
| Macro precision | 87.7% | 86.4% |
| Macro recall | 88.1% | 85.6% |
| Macro F1 | 87.9% | 86.0% |

In T1, 394 held-out grassland cells were predicted as cropland, and 360 cropland cells were predicted as grassland. The per-class table and support counts are available in the application and CSV. The results characterize a reproducible synthetic experiment and are conditional on its seed, settings and spatial geometry.

## Known limitations

- **Simulator bias.** Profiles, landforms, noise and label changes encode modeling assumptions. The generator supplies both labels and spectral distributions, which can favor classes with distinctive simulated profiles, such as water.
- **Spatial dependence.** Separation prevents direct overlap and near adjacency, while shared environmental structure can persist across train and test blocks.
- **Distribution shift.** The model has no evidence on real sensors, dates, terrain, atmospheric conditions or unobserved land cover types.
- **Imbalance.** Class-balanced training changes the training class prior. Rare classes can still be spatially concentrated, and test support varies from class to class.
- **Confidence.** A large share of votes can reflect agreement among similarly biased trees. The share is not calibrated against independent data.
- **Test reuse.** One holdout is appropriate for this interactive demonstration. Parameter tuning against it prevents an unbiased final performance estimate.
