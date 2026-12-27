# EcoWatch AI — Machine Learning-Based Land Cover Classification and Ecological Monitoring Platform

**Track:** AI for Sustainability  
**Tagline:** Train and audit land cover models in an offline remote sensing lab.

## Inspiration

When two land cover maps disagree, the landscape may have changed, the classifier may have made a mistake, or both may be true. That distinction matters when students or conservation teams use imagery to screen areas for follow-up. EcoWatch AI was designed to make those sources of disagreement visible in a small, reproducible experiment.

## What it does

EcoWatch AI generates two aligned scenes of **Synthetic Remote Sensing Data** with forests, grasslands, croplands, water, built-up land and bare ground. Users can inspect natural-color and false-color imagery, five individual bands, NDVI, NDWI and NDBI. A configurable random forest trains inside the browser and predicts land cover and tree-vote agreement for every cell. Users can compare both periods, highlight urban expansion or water change, inspect a land cover transition matrix and export the analysis.

## How we built it

The prototype bundles a seeded scene generator, a JavaScript random forest, Canvas maps and plots, and an English and Simplified Chinese interface into one HTML file. The scene generator combines a winding river, water bodies, ridge vegetation, field parcels and settlement clusters with spatially correlated reflectance variation. A Web Worker performs training when the browser allows it. The complete workflow runs from a local file.

## AI and machine learning methodology

The forest uses five simulated reflectance bands and three normalized difference indices. Each tree grows from a bootstrap sample. At each node, a random subset of features supplies candidate thresholds, which are scored by reduction in Gini impurity. The class with the most tree votes wins. The fraction of trees voting for the winning class measures vote agreement.

Training samples come from T1. Six fixed 32 × 32 blocks are withheld in both periods, with a three-cell exclusion buffer around them. The default run uses 1,440 training samples and 6,144 held-out cells per period. It yields 84.3% overall accuracy and 87.9% macro F1 on synthetic T1, and 83.7% overall accuracy and 86.0% macro F1 on synthetic T2.

## Environmental impact

The lab gives students and early-stage environmental teams a way to practice evaluating map uncertainty before applying such workflows to real studies. In the default scenario, model predictions flag 486.4 hectares of apparent change while the simulator’s reference labels contain 172.0 hectares of change. Seeing both estimates helps users examine where post-classification comparison may overstate change and where locally validated evidence would matter.

## Challenges

Neighboring cells share terrain and spectral structure, so a random pixel split can make an evaluation optimistic. EcoWatch uses a spatial holdout with an exclusion buffer. Grassland and cropland also share parts of their spectral response, which creates meaningful confusion. The prototype combines a compact implementation with visible evidence about those errors.

## Accomplishments

- A reproducible offline pipeline from multispectral simulation to trained predictions and ecological change summaries.
- Test-only error maps, full confusion matrices, per-class precision, recall and F1, and a T1-to-T2 transfer check.
- Parallel views of predicted change and simulated reference change, with CSV, HTML report and PNG exports.
- Numerical and browser test evidence and screenshots of the running prototype.

## Responsible AI considerations

The project discloses its synthetic data, generative AI assistance and evaluation limits. Class-balanced training improves access to rare labels during fitting, while test support retains the distribution of the spatial holdout. Test metrics remain conditional on a single simulated landscape. Vote agreement can be high when the model is wrong. The browser workflow uses generated data and stores no user accounts or real site coordinates.

## Limitations

Synthetic imagery does not reproduce the full diversity of real landscapes, clouds, shadows, sensor response, seasonal effects or label uncertainty. The spatial buffer reduces local overlap, and longer-range spatial dependence can remain. Repeated tuning against the same holdout makes the results exploratory. Change areas and hotspots have no operational validity outside the simulated scenario.

## What's next

A field-ready follow-up would ingest documented open reflectance imagery with provenance, mask clouds and shadows, and evaluate against independently labeled regions and dates. It would quantify area uncertainty and benchmark change detection against surveyed or separately validated change labels.

## Built with

HTML, CSS, JavaScript, Canvas 2D, Web Workers, random forest classification and Node.js verification tools.

## AI assistance disclosure

The participant provided the project brief. OpenAI Codex generated and iterated on the application, test code and documentation, and ran the tests and screenshot capture. See [AI_DISCLOSURE.md](AI_DISCLOSURE.md) for scope and provenance.
