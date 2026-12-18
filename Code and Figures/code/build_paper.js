const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, ExternalHyperlink, Table, TableRow, TableCell,
  AlignmentType, WidthType, BorderStyle, ShadingType, SectionType, HeadingLevel,
} = require("docx");

const FONT = "Times New Roman";
const PAGE_W = 11906, MX = 1008, GAP = 360;
const COLW = Math.floor((PAGE_W - 2 * MX - GAP) / 2); // 4765

// inline markup: ⟦italic⟧  ⟪bold⟫
function plainRuns(text, base) {
  // turn GitHub URLs into real hyperlinks
  const out = [];
  text.split(/(https:\/\/github\.com\/[A-Za-z0-9_\-\/\.]*[A-Za-z0-9])/).forEach((p) => {
    if (!p) return;
    if (p.startsWith("https://github.com/"))
      out.push(new ExternalHyperlink({ link: p, children: [new TextRun({ text: p, font: FONT, color: "0563C1", underline: {}, ...base })] }));
    else out.push(new TextRun({ text: p, font: FONT, ...base }));
  });
  return out;
}
function runs(str, base = {}) {
  const out = [];
  const re = /(⟦[^⟧]*⟧|⟪[^⟫]*⟫)/g;
  str.split(re).forEach((part) => {
    if (!part) return;
    if (part.startsWith("⟦")) out.push(new TextRun({ text: part.slice(1, -1), italics: true, font: FONT, ...base }));
    else if (part.startsWith("⟪")) out.push(new TextRun({ text: part.slice(1, -1), bold: true, font: FONT, ...base }));
    else out.push(...plainRuns(part, base));
  });
  return out;
}
const body = (t) => new Paragraph({
  children: runs(t, { size: 20 }), alignment: AlignmentType.JUSTIFIED,
  spacing: { after: 80, line: 228 }, indent: { firstLine: 200 },
});
const h1 = (t) => new Paragraph({
  heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER,
  children: [new TextRun({ text: t, font: FONT, size: 18, allCaps: true })],
});
const h2 = (t) => new Paragraph({
  heading: HeadingLevel.HEADING_2,
  children: [new TextRun({ text: t, font: FONT, size: 20, italics: true })],
});
const caption = (t) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED, spacing: { before: 40, after: 140 },
  children: runs(t, { size: 16 }),
});
const tableTitle = (num, t) => [
  new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 100, after: 0 },
    children: [new TextRun({ text: `TABLE ${num}`, font: FONT, size: 16, allCaps: true })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { after: 60 },
    children: [new TextRun({ text: t, font: FONT, size: 16, allCaps: true })] }),
];
function fig(path, wPx, hPx) {
  return new Paragraph({
    alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 80, after: 0 },
    children: [new ImageRun({ type: "png", data: fs.readFileSync(path), transformation: { width: wPx, height: hPx },
      altText: { title: "figure", description: "figure", name: "figure" } })],
  });
}

// ---------- tables
const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const line = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
function cell(text, w, o = {}) {
  return new TableCell({
    width: { size: w, type: WidthType.DXA }, columnSpan: o.span,
    borders: { top: o.top ? line : none, bottom: o.bottom ? line : none, left: none, right: none },
    margins: { top: 20, bottom: 20, left: 40, right: 40 },
    shading: o.shade ? { type: ShadingType.CLEAR, fill: "EEEEEE", color: "auto" } : undefined,
    children: text.split("\n").map((ln) => new Paragraph({ alignment: o.left ? AlignmentType.LEFT : AlignmentType.CENTER,
      children: runs(ln, { size: 15, bold: o.bold }) })),
  });
}
function table(widths, rows) {
  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
    rows: rows.map((r) => new TableRow({ cantSplit: true, children: r })),
  });
}

// ---- Table I
const w1 = [1165, 720, 720, 720, 720, 720];
const rowsI = [
  ["GBSG2 (n = 686): AUC₁ at 36 mo, AUC₂ at 60 mo"],
  ["Cox", ".684", ".667", ".734", ".723", ".151"],
  ["Spline-Cox", ".690", ".674", ".739", ".731", ".151"],
  ["Interaction-Cox", ".675", ".656", ".719", ".696", ".154"],
  ["Piecewise-Cox", ".686", ".669", ".730", ".728", ".151"],
  ["Spline+piecewise", ".690", ".674", ".733", ".738", ".151"],
  ["EN-Cox", ".684", ".668", ".731", ".715", ".151"],
  ["RSF", ".689", ".673", ".728", ".729", ".151"],
  ["GB-Cox", ".692", ".674", ".736", ".720", ".150"],
  ["Neural Cox", ".680", ".663", ".729", ".719", ".154"],
  ["METABRIC (n = 1,903): AUC₁ at 60 mo, AUC₂ at 120 mo"],
  ["Cox", ".636", ".639", ".636", ".683", ".183"],
  ["Spline-Cox", ".649", ".647", ".661", ".699", ".181"],
  ["Interaction-Cox", ".640", ".639", ".656", ".687", ".183"],
  ["Piecewise-Cox", ".644", ".642", ".693", ".692", ".180"],
  ["Spline+piecewise", ".656", ".649", ".713", ".705", ".177"],
  ["EN-Cox", ".636", ".639", ".635", ".683", ".183"],
  ["RSF", ".646", ".640", ".673", ".693", ".180"],
  ["GB-Cox", ".645", ".643", ".659", ".690", ".183"],
  ["Neural Cox", ".648", ".645", ".667", ".697", ".181"],
];
const t1rows = [new TableRow({ children: ["Model", "C", "Uno C", "AUC₁", "AUC₂", "IBS"].map((t, i) =>
  cell(t, w1[i], { bold: true, left: i === 0, top: true, bottom: true })) })];
rowsI.forEach((r, k) => {
  if (r.length === 1) t1rows.push(new TableRow({ children: [cell(`⟦${r[0]}⟧`, 4765, { span: 6, left: true, shade: true })] }));
  else t1rows.push(new TableRow({ children: r.map((t, i) => cell(t, w1[i], { left: i === 0, bottom: k === rowsI.length - 1 })) }));
});
const table1 = new Table({ width: { size: 4765, type: WidthType.DXA }, columnWidths: w1, rows: t1rows });

// ---- Table II
const w2 = [900, 1600, 460, 540, 540, 725];
const rowsII = [
  ["GBSG2"],
  ["Spline-Cox", "+0.006 [−0.012, +0.024]", ".48", "1.00", ".97", "N"],
  ["Interaction", "−0.009 [−0.029, +0.012]", ".37", "1.00", ".97", "N"],
  ["Piecewise", "+0.002 [−0.007, +0.011]", ".70", "1.00", ".97", "Y"],
  ["Spl+piece.", "+0.006 [−0.012, +0.024]", ".49", "1.00", ".97", "N"],
  ["EN-Cox", "−0.001 [−0.008, +0.007]", ".89", "1.00", ".97", "Y"],
  ["RSF", "+0.005 [−0.018, +0.029]", ".65", "1.00", ".97", "N"],
  ["GB-Cox", "+0.008 [−0.017, +0.033]", ".51", "1.00", ".97", "N"],
  ["Neural Cox", "−0.004 [−0.018, +0.010]", ".53", "1.00", ".97", "Y"],
  ["METABRIC"],
  ["Spline-Cox", "+0.012 [+0.002, +0.022]", ".022", "0.47", ".060", "N"],
  ["Interaction", "+0.004 [−0.009, +0.018]", ".52", "1.00", ".64", "Y"],
  ["Piecewise", "+0.008 [+0.005, +0.011]", "<.001", "0.005", ".001", "Y"],
  ["Spl+piece.", "+0.019 [+0.007, +0.031]", ".004", "0.11", ".021", "N"],
  ["EN-Cox", "0.000 [−0.001, +0.000]", ".50", "1.00", ".64", "Y"],
  ["RSF", "+0.010 [−0.015, +0.035]", ".41", "1.00", ".56", "N"],
  ["GB-Cox", "+0.009 [−0.007, +0.024]", ".24", "1.00", ".39", "N"],
  ["Neural Cox", "+0.011 [−0.005, +0.027]", ".15", "1.00", ".27", "N"],
];
const t2rows = [new TableRow({ children: ["Model vs Cox", "ΔC [95% CI]", "p", "Holm", "BH", "Eq."].map((t, i) =>
  cell(t, w2[i], { bold: true, left: i === 0, top: true, bottom: true })) })];
rowsII.forEach((r, k) => {
  if (r.length === 1) t2rows.push(new TableRow({ children: [cell(`⟦${r[0]}⟧`, 4765, { span: 6, left: true, shade: true })] }));
  else t2rows.push(new TableRow({ children: r.map((t, i) => cell(t, w2[i], { left: i === 0, bottom: k === rowsII.length - 1 })) }));
});
const table2 = new Table({ width: { size: 4765, type: WidthType.DXA }, columnWidths: w2, rows: t2rows });

// ---- Table III (calibration slope)
const w3 = [765, 1000, 1000, 1000, 1000];
const rowsIII = [
  ["Cox", "0.91\n(.76–1.06)", "0.90\n(.73–1.06)", "0.97\n(.86–1.09)", "0.97\n(.87–1.08)"],
  ["Spline-Cox", "1.02\n(.85–1.19)", "1.00\n(.82–1.21)", "1.02\n(.93–1.12)", "1.02\n(.93–1.12)"],
  ["Int.", "0.94\n(.78–1.13)", "0.93\n(.77–1.15)", "0.86\n(.75–.99)", "0.87\n(.74–.97)"],
  ["Piecewise", "0.87\n(.74–1.03)", "1.01\n(.85–1.20)", "0.56\n(.48–.66)", "0.97\n(.88–1.09)"],
  ["S+PW", "0.87\n(.71–1.00)", "1.00\n(.83–1.19)", "0.56\n(.48–.64)", "0.95\n(.82–1.05)"],
  ["EN-Cox", "0.97\n(.81–1.14)", "0.96\n(.79–1.20)", "0.98\n(.83–1.07)", "0.98\n(.87–1.09)"],
  ["RSF", "1.05\n(.80–1.20)", "1.17\n(.95–1.39)", "0.60\n(.49–.69)", "0.89\n(.82–1.01)"],
  ["GB-Cox", "1.06\n(.90–1.28)", "1.06\n(.88–1.31)", "0.94\n(.83–1.06)", "0.94\n(.86–1.06)"],
  ["Neural", "1.23\n(1.06–1.51)", "1.22\n(1.05–1.43)", "0.87\n(.79–.95)", "0.87\n(.79–.97)"],
];
const t3rows = [new TableRow({ children: ["Model", "GBSG2 36 mo", "GBSG2 60 mo", "META. 60 mo", "META. 120 mo"].map((t, i) =>
  cell(t, w3[i], { bold: true, left: i === 0, top: true, bottom: true })) })];
rowsIII.forEach((r, k) => t3rows.push(new TableRow({ children: r.map((t, i) => cell(t, w3[i], { left: i === 0, bottom: k === rowsIII.length - 1 })) })));
const table3 = new Table({ width: { size: 4765, type: WidthType.DXA }, columnWidths: w3, rows: t3rows });

// ---------- front matter
const front = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 240 },
    children: [new TextRun({ text: "Relaxing Proportional Hazards versus Machine Learning for Survival Prediction in Breast Cancer: A Nested Cross-Validation Comparison",
      font: FONT, size: 36, bold: true })] }),
];
const abstractBlock = [
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 228 },
    children: [
      new TextRun({ text: "Abstract—", font: FONT, size: 18, bold: true, italics: true }),
      ...runs("Machine-learning (ML) survival models are often assumed to outperform the Cox model for breast cancer prognosis, but a standard Cox baseline may be a weak comparator when hazards are non-proportional or effects are nonlinear. We compared a standard Cox baseline, five Cox-family extensions (spline, interaction, piecewise, spline+piecewise, elastic-net) and three ML models (random survival forest, gradient-boosted Cox, neural Cox) on two public cohorts, GBSG2 (n = 686, recurrence-free survival) and METABRIC (n = 1,903), using nested cross-validation (3 × 5 outer folds) with comparable tuning, Holm and Benjamini–Hochberg adjustment, equivalence tests, calibration slopes and tuned learning curves. On GBSG2 no model differed from Cox. On METABRIC, where proportional hazards were violated, piecewise Cox improved on Cox (ΔC +0.008, 95% CI +0.005 to +0.011, Holm p = 0.005) and spline+piecewise Cox improved more (ΔC +0.019, BH q = 0.021). ML models showed nominal gains of +0.009 to +0.011 whose intervals included zero, and power for the forest and boosting models was limited. We found no consistent small-sample advantage for ML. Cox extensions that relax proportional hazards and linearity deserve a place among the baselines in ML survival studies. The piecewise models were motivated by diagnostics on the same data, so external validation is needed.", { size: 18, bold: true }),
    ] }),
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: 160 },
    children: [
      new TextRun({ text: "Index Terms—", font: FONT, size: 18, bold: true, italics: true }),
      new TextRun({ text: "survival analysis, breast cancer, proportional hazards, machine learning, calibration, equivalence testing", font: FONT, size: 18, bold: true }),
    ] }),
];

const main = [
  ...abstractBlock,
  h1("I. Introduction"),
  body("Prognostic models estimate a patient’s probability of relapse or death over time and support adjuvant treatment and follow-up decisions in breast cancer. The Cox proportional hazards (PH) model [1] remains the standard approach: it is transparent, fast to fit and easy to validate, but it assumes log-linear covariate effects and hazard ratios that are constant over follow-up."),
  body("Machine-learning (ML) survival models, including random survival forests [2], gradient boosting [3] and neural networks [4], [5], relax these assumptions and are widely expected to predict better [6]. The evidence is mixed. A systematic review of clinical prediction models found no consistent performance benefit of ML over logistic regression [7], and comparisons for time-to-event data are often limited by a weak comparator (a standard Cox baseline with untransformed inputs), unequal tuning effort, single train/test splits and little attention to calibration [7], [8]."),
  body("There is a further problem of interpretation. When an ML model beats a standard Cox baseline, the gain may come from nonlinearity, from interactions, or from covariate effects that change over follow-up. Each has a simple counterpart inside the Cox framework: splines, interaction terms, and period-specific or time-varying coefficients [9], [10]. A benchmark that leaves these out cannot say whether ML is needed."),
  body("We therefore compare, under one nested cross-validation protocol with comparable tuning, a standard Cox baseline, five Cox-family extensions (spline, interaction, piecewise, spline-plus-piecewise and elastic-net) and three ML models on two public breast cancer cohorts. Our contributions are: (i) a benchmark that treats Cox extensions as first-class competitors; (ii) paired comparisons with Holm and Benjamini–Hochberg adjustment, equivalence tests and power statements, instead of rankings of point estimates; (iii) a direct test of the PH-violation explanation, with Schoenfeld plots; and (iv) calibration with bootstrap intervals and a tuned learning curve on both cohorts. We used TRIPOD+AI [13] as a reporting guide and PROBAST [12] as a framework for discussing risk of bias; a completed checklist is not included."),
  body("⟪Scope.⟫ The cohorts are primary breast cancer with recurrence or survival endpoints. Whether the conclusions carry over to other endpoints, such as progression-free survival (PFS) in metastatic disease, is not tested here."),

  h1("II. Related Work"),
  body("⟪Cox-family models.⟫ Departures from PH and linearity have long been handled inside the Cox framework through stratification, time-varying coefficients and flexible covariate terms [9], [10]. Penalised Cox models [14] control overfitting in the linear setting. These options are standard in biostatistics but are seldom included as baselines in ML benchmarks."),
  body("⟪ML survival models.⟫ Random survival forests [2] average cumulative-hazard estimates over trees; gradient boosting [3] can optimise the Cox partial likelihood with tree base learners; DeepSurv [4] and related Cox-based or discrete-time networks [5], [15] train neural networks on survival likelihoods. Surveys [6], [16] catalogue these methods and their use in cancer prognosis."),
  body("⟪Benchmarks and evidence.⟫ Kvamme et al. [5] compared neural and Cox-based models on several datasets, including METABRIC and GBSG, and Spooner et al. [8] compared ML survival methods on high-dimensional clinical data. For binary outcomes, Christodoulou et al. [7] found no consistent benefit of ML over logistic regression. We add to this evidence by pairing each ML model with tuned Cox extensions and by testing equivalence and power, rather than relying on significance alone."),
  body("⟪Reporting and validity.⟫ TRIPOD [11], its AI extension [13] and PROBAST [12] set expectations for reporting and bias assessment in prediction-model studies, and calibration is repeatedly identified as a neglected aspect of performance [17]. We report calibration slopes with intervals and state limitations against these criteria."),

  h1("III. Data and Methods"),
  h2("A. Cohorts"),
  body("Both cohorts are publicly available, previously published datasets; no new patient data were collected. ⟦GBSG2⟧ [18]: 686 node-positive primary breast cancer patients, 299 recurrence events (43.6%), median observed time 35.6 months (maximum 87.4). Covariates: age, menopausal status, tumour size, grade, number of positive nodes, progesterone and oestrogen receptor levels, and hormonal therapy. The endpoint is recurrence-free survival."),
  body("⟦METABRIC⟧ [19]: the curated 1,904-patient file distributed with the DeepSurv repository. One record with zero follow-up was removed (n = 1,903; 1,103 events, 58.0%; median observed time 114.9 months). Covariates: expression of ⟦MKI67, EGFR, PGR, ERBB2⟧, ER status, age, and hormone therapy, radiotherapy and chemotherapy indicators. The file does not document its endpoint; the high event rate and the dominance of age suggest all-cause survival, but we could not verify this and refer to it only as “survival”."),
  h2("B. Preprocessing"),
  body("Receptor levels and node counts were log(1 + x) transformed for every model. Categorical variables were one-hot encoded. Standardisation was fitted on training data only, inside every outer and inner fold. Neither dataset has missing values."),
  h2("C. Models"),
  body("All models used scikit-survival [20] unless stated, and each was tuned by the same 3-fold inner cross-validation on Harrell’s C [22]. ⟦Cox⟧: ridge ∈ {10⁻³, 0.1, 1, 10}. ⟦Spline-Cox⟧: cubic B-splines (4 knots) on continuous covariates, ridge ∈ {0.1, 1, 10}. ⟦Interaction-Cox⟧: all pairwise interactions, ridge ∈ {1, 10, 100}. ⟦Piecewise-Cox⟧: separate ridge Cox models on [0, c] and (c, ∞), with c fixed in advance at the first evaluation horizon (36 mo in GBSG2, 60 mo in METABRIC), ridge ∈ {0.1, 1, 10}; the risk score is the negative predicted survival at the second horizon. ⟦Spline+piecewise⟧: both devices combined, ridge ∈ {1, 10, 30}. ⟦EN-Cox⟧: penalty ∈ {0.001, …, 0.3} (6 values), L1 ratio ∈ {0.1, 0.5, 0.9}. ⟦RSF⟧: 100 trees, minimum leaf size ∈ {5, 15, 40}. ⟦GB-Cox⟧: learning rate 0.05, subsample 0.7, depth ∈ {1, 2, 3}, trees ∈ {100, 200}; this grid is narrower than the others. ⟦Neural Cox⟧: our NumPy multilayer perceptron trained on the Breslow partial likelihood with Adam [21], hidden layers ∈ {(16), (32, 16), (64, 32)}, L2 ∈ {10⁻³, 10⁻², 10⁻¹}, epochs ∈ {150, 300}. It is DeepSurv-style [4] but is not the DeepSurv or pycox package, which we could not install in our environment. We verified its analytic gradient against finite differences with tied times (maximum relative error 1.3 × 10⁻⁹) and confirmed that its linear form reproduces Cox PH (risk-score correlation 1.00, C = 0.7006 for both on GBSG2)."),
  h2("D. Evaluation"),
  body("⟪Nested cross-validation.⟫ Outer: 5-fold stratified by event status, repeated 3 times (15 test folds, seeds 2026–2028). ⟪Metrics.⟫ Harrell’s C [22]; Uno’s C [23] truncated at the 90th training-time percentile; time-dependent AUC [24] at 36 and 60 months (GBSG2) or 60 and 120 months (METABRIC); and the IPCW integrated Brier score (IBS) [25] over the 10th–80th percentiles of test event times. ⟪Comparison.⟫ Each model was compared with Cox by the Nadeau–Bengio corrected resampled t-test [26]. P-values are adjusted by Holm [27] (family-wise) and Benjamini–Hochberg [28] (false-discovery rate) within each cohort across 32 comparisons (8 models × C, AUC₁, AUC₂, IBS). ⟪Equivalence.⟫ We declare equivalence to Cox if the 90% corrected interval for ΔC lies within ±0.02 (two one-sided tests [29]); this margin is our own choice, not derived from clinical outcomes. We also report the minimum detectable ΔC at 80% power. ⟪Robustness.⟫ A patient-level paired bootstrap (500 resamples of test patients within the five first-repeat folds) complements the fold-based test. ⟪Calibration.⟫ Out-of-fold predictions from the first repeat were pooled (predictions from repeats 2 and 3 were not retained). The calibration slope [30] is the coefficient of log(−log Ŝ(h)) in a Cox model, with 100-resample bootstrap intervals; grouped calibration error (five risk groups against Kaplan–Meier) is reported as a point estimate only, because percentile bootstrap intervals for an absolute error are biased upward. ⟪PH and importance.⟫ Schoenfeld tests [31] with plots of the estimated time-varying coefficient (scaled Schoenfeld residual plus the fitted coefficient, binned over time; lifelines [32]); permutation importance on held-out folds. ⟪Learning curve.⟫ Training subsets (50–400 patients in GBSG2, 100–800 in METABRIC) were drawn from the training folds of the first two repeats (10 folds), each tuned with the same inner cross-validation; the largest point is the full training fold from the main cross-validation. ⟪Reproducibility.⟫ Python 3.12.3, scikit-survival 0.28.0, scikit-learn 1.9.1, lifelines 0.30.3, NumPy 2.5.4; all seeds are fixed in the public code (https://github.com/TAMIM-IQBAL0110/Breast-Cancer-survival)."),

  h1("IV. Results"),
  h2("A. Discrimination and error"),
  body("Table I gives fold-averaged metrics. On GBSG2 all nine models lie within 0.017 in Harrell’s C (0.675–0.692), inside the fold-to-fold standard deviation (0.021–0.030). On METABRIC the range is 0.636 (Cox, EN-Cox) to 0.656 (spline+piecewise). Spline+piecewise Cox also had the best 60-month AUC (0.713 versus 0.636 for Cox and 0.659–0.673 for the ML models) and the lowest IBS (0.177). Interaction terms alone did not help (GBSG2 C = 0.675, METABRIC 0.640)."),
  ...tableTitle("I", "Cross-validated performance (mean of 15 outer folds)"),
  table1,
  caption("C: Harrell’s C; Uno C: truncated IPCW C; AUC₁/AUC₂: time-dependent AUC at the horizons named in each block; IBS: integrated Brier score (lower is better). Standard deviations across folds: 0.012–0.030 for C, 0.005–0.008 for IBS."),
  h2("B. Paired comparisons, equivalence and power"),
  body("On GBSG2, no model differed from Cox in any metric (all Holm p = 1.00, BH q ≥ 0.89; Table II). On METABRIC, the piecewise Cox model was significantly better than Cox in C (+0.008, 95% CI +0.005 to +0.011, Holm p = 0.005) and IBS (−0.003, Holm p < 0.001). Spline+piecewise Cox gained more (ΔC +0.019 [+0.007, +0.031]; IBS −0.006), significant under BH (q = 0.021 for C, 0.013 for IBS) but not under Holm (p = 0.11 and 0.056). Spline Cox (ΔC +0.012, BH q = 0.060) and the three ML models (+0.009 to +0.011, BH q ≥ 0.27) were nominally better but not significant. The 60-month AUC gains of the piecewise models (+0.057, +0.078) are partly an artefact of design, because they fit the first 60 months separately; the C and IBS gains do not depend on that. Moving the change point to 36 months still gave significant gains (ΔC +0.003, p = 0.001; ΔIBS −0.003, p < 0.001). A patient-level bootstrap agreed (spline +0.014 [+0.006, +0.022], piecewise +0.007 [+0.003, +0.011]; the RSF, GB-Cox and neural Cox intervals included zero)."),
  ...tableTitle("II", "Paired differences in C versus Cox (15 folds)"),
  table2,
  caption("ΔC with 95% CI from the corrected resampled t-test; p unadjusted; Holm and BH adjusted over 32 comparisons per cohort; Eq.: equivalence to Cox within ±0.02 in C (Y/N)."),
  body("Equivalence within ±0.02 was shown for EN-Cox (both cohorts), piecewise Cox, interaction Cox (METABRIC) and neural Cox (GBSG2) only. For RSF and GB-Cox the 90% intervals extended beyond ±0.02, and the minimum detectable ΔC at 80% power was 0.033–0.036 for RSF and 0.021–0.035 for GB-Cox. “No significant difference” for these models therefore does not mean “no benefit”."),
  fig("figs/fig1_cindex.png", 317, 326),
  caption("Fig. 1. Harrell’s C over the 15 outer folds; top: GBSG2, bottom: METABRIC. Spl: spline Cox; Int: interaction Cox; PW: piecewise Cox; S+PW: spline+piecewise; EN: elastic-net Cox; GB: gradient-boosted Cox; NN: neural Cox."),
  h2("C. Calibration"),
  body("All models were close to the diagonal (Fig. 2). Grouped calibration error ranged from 0.011 to 0.049 on GBSG2 and from 0.010 to 0.033 on METABRIC; on METABRIC spline Cox and RSF had the lowest errors at both horizons (0.010–0.014), and Cox was among the highest (0.025, 0.032). Calibration slopes (Table III) were compatible with 1 for most models, except that neural Cox was under-dispersed on GBSG2 (1.22–1.23, intervals excluding 1) and slightly over-dispersed on METABRIC (0.87), as was interaction Cox (0.86–0.87). Three METABRIC slopes at 60 months were low: piecewise Cox (0.56), spline+piecewise (0.56) and RSF (0.60), despite good grouped calibration at that horizon. We read this as a property of the statistic, which regresses full-follow-up hazards on a 60-month prediction and is ill-posed when effects change over time, not as miscalibration at 60 months."),
  fig("figs/fig2_calibration.png", 317, 326),
  caption("Fig. 2. Calibration of out-of-fold predicted survival (five risk groups) against Kaplan–Meier estimates for four representative models."),
  ...tableTitle("III", "Calibration slope (95% bootstrap CI)"),
  table3,
  caption("Pooled out-of-fold predictions from the first repeat; 100 bootstrap resamples. META.: METABRIC; Int: interaction Cox; S+PW: spline+piecewise."),
  h2("D. Proportional hazards and importance"),
  body("In GBSG2 only age (p = 0.048) and grade III (p = 0.045) were nominally non-proportional, which is unremarkable among nine unadjusted tests, and the binned time-varying estimate for age was noisy around its fitted value (Fig. 3). In METABRIC, PH was rejected for age and EGFR (both p < 0.0001), hormone therapy (p = 0.008), ERBB2 (p = 0.012) and ER status (p = 0.030). Fig. 3 shows the nature of the violation for age: the estimated log hazard ratio per standard deviation rose from about 0.35 at 17–50 months to about 0.85 at 233 months (fitted value 0.59), so age matters more later in follow-up, which fits a role for competing mortality. The EGFR and hormone-therapy trends were small. Permutation importance (Fig. 4) was consistent across models: log node count dominated GBSG2 (drop in C 0.069–0.084) followed by progesterone receptor; age dominated METABRIC (0.090–0.096), followed by chemotherapy for Cox, piecewise Cox and neural Cox (0.034–0.039), whereas RSF ranked EGFR second (0.017)."),
  fig("figs/fig5_schoenfeld.png", 317, 299),
  caption("Fig. 3. Estimated time-varying log hazard ratio per SD (scaled Schoenfeld residual plus fitted coefficient; grey: residuals, red: 8 time bins with 95% CI, dashed: constant-effect Cox coefficient)."),
  fig("figs/fig3_importance.png", 317, 441),
  caption("Fig. 4. Permutation importance (drop in Harrell’s C on held-out folds); top: GBSG2, bottom: METABRIC."),
  h2("E. Learning curves"),
  body("Fig. 5 shows tuned learning curves with ±1 standard-error bands (10 overlapping folds, so the bands are indicative only). On METABRIC at n = 100, spline and piecewise Cox led (0.615–0.616 versus 0.609 for Cox and 0.598–0.607 for the ML models); at n = 800 and at the full training fold (n = 1,522) spline Cox (0.648, 0.650), RSF (0.644, 0.649) and neural Cox (0.641, 0.649) were close, ahead of Cox (0.635, 0.637). On GBSG2, RSF was nominally best at n = 50 (0.657 versus 0.639 for Cox and GB-Cox and 0.605–0.616 for the others), but the bands overlapped, and from n = 100 on all models were within 0.03 of each other and within about 0.015 from n = 200. We therefore find no consistent small-sample advantage for ML, and the ranking of models at very small n is not stable."),
  fig("figs/fig4_learning.png", 317, 226),
  caption("Fig. 5. Held-out Harrell’s C versus training-set size (tuned models; mean ± 1 SE over 10 folds, 15 at the largest size); left: GBSG2, right: METABRIC."),

  h1("V. Discussion"),
  body("⟪Main finding.⟫ On GBSG2 nothing beat a standard Cox baseline. On METABRIC, where PH was violated, the clearest gains came from Cox models that allow effects to change over follow-up and to be nonlinear; the best model, spline+piecewise Cox, reached C = 0.656 against 0.645–0.648 for the ML models. The ML models showed nominal gains of similar size to the single-device Cox extensions, but their intervals include zero, and we did not test them directly against the extensions. The practical message is that a flexible model should be compared with Cox variants that relax PH or linearity, not only with plain Cox."),
  body("⟪How firm is it?⟫ The piecewise models were motivated by Schoenfeld diagnostics on the same data, the second change point (36 months) and the spline+piecewise combination were added after seeing earlier results, and only the piecewise model survives Holm adjustment (the combined model survives BH only). This is exploratory evidence with unquantified analyst degrees of freedom. The PH violation for age is visible in Fig. 3 but modest in size, the absolute C gains are small (0.008–0.019), and the 60-month AUC gains partly reflect horizon-specific fitting. Replication on an independent cohort is required."),
  body("⟪Equivalence and power.⟫ Where intervals include zero, the data do not settle whether ML helps. The RSF and GB-Cox comparisons could only exclude gains larger than about 0.02–0.036 in C, and the ±0.02 margin is arbitrary; a clinically derived margin would be better."),
  body("⟪Calibration and interpretability.⟫ No model was clearly miscalibrated, apart from under- and over-dispersion of neural Cox and interaction Cox. Models agreed on the main drivers, so extra flexibility revealed no new signal. Chemotherapy and hormone therapy in METABRIC are treatment indicators subject to confounding by indication, so their importance reflects who was treated, not what treatment does."),
  body("⟪Limitations (against TRIPOD+AI and PROBAST).⟫ (1) Two public single-source cohorts, no external validation, and an undocumented METABRIC endpoint. (2) Few covariates (8–9), limiting scope for interactions. (3) Tuning grids are small, and the GB-Cox grid is narrower than the others. (4) The neural model is a custom implementation, numerically verified but not compared with a reference package. (5) The 15 folds overlap in training data, so the corrected t-test is approximate. (6) Calibration and importance come from one repeat, with 100 bootstrap resamples, and we did not compute an integrated calibration index. (7) Stratified Cox, SHAP and clinical-utility analyses were not performed. (8) The repository is a research snapshot without a formal release or DOI."),
  body("⟪Implications for other endpoints.⟫ Whether similar results hold for metastatic PFS, which involves treatment lines, interval-censored assessment and informative censoring, cannot be inferred from these cohorts."),

  h1("VI. Conclusion"),
  body("Under a common nested cross-validation protocol, ML survival models did not significantly outperform a standard Cox baseline on two public breast cancer cohorts, whereas Cox models that relax PH and linearity did on the cohort with PH violations. The evidence for ML is inconclusive rather than negative, because power was limited. Future work should replicate this on independent and other-endpoint cohorts, compare ML models directly with the best Cox extension, and evaluate clinical utility. Code, seeds, environment details and per-fold results are available at https://github.com/TAMIM-IQBAL0110/Breast-Cancer-survival; GBSG2 is bundled with scikit-survival and the METABRIC file is the one distributed with the DeepSurv repository."),

  h1("References"),
  ...[
    "D. R. Cox, “Regression models and life-tables,” ⟦J. R. Stat. Soc. B⟧, vol. 34, no. 2, pp. 187–220, 1972.",
    "H. Ishwaran, U. B. Kogalur, E. H. Blackstone and M. S. Lauer, “Random survival forests,” ⟦Ann. Appl. Stat.⟧, vol. 2, no. 3, pp. 841–860, 2008.",
    "J. H. Friedman, “Greedy function approximation: a gradient boosting machine,” ⟦Ann. Stat.⟧, vol. 29, no. 5, pp. 1189–1232, 2001.",
    "J. L. Katzman et al., “DeepSurv: personalized treatment recommender system using a Cox proportional hazards deep neural network,” ⟦BMC Med. Res. Methodol.⟧, vol. 18, art. 24, 2018.",
    "H. Kvamme, Ø. Borgan and I. Scheel, “Time-to-event prediction with neural networks and Cox regression,” ⟦J. Mach. Learn. Res.⟧, vol. 20, no. 129, pp. 1–30, 2019.",
    "P. Wang, Y. Li and C. K. Reddy, “Machine learning for survival analysis: a survey,” ⟦ACM Comput. Surv.⟧, vol. 51, no. 6, art. 110, 2019.",
    "E. Christodoulou et al., “A systematic review shows no performance benefit of machine learning over logistic regression for clinical prediction models,” ⟦J. Clin. Epidemiol.⟧, vol. 110, pp. 12–22, 2019.",
    "A. Spooner et al., “A comparison of machine learning methods for survival analysis of high-dimensional clinical data for dementia prediction,” ⟦Sci. Rep.⟧, vol. 10, art. 20410, 2020.",
    "T. M. Therneau and P. M. Grambsch, ⟦Modeling Survival Data: Extending the Cox Model⟧. New York: Springer, 2000.",
    "F. E. Harrell, ⟦Regression Modeling Strategies⟧, 2nd ed. Cham: Springer, 2015.",
    "G. S. Collins, J. B. Reitsma, D. G. Altman and K. G. M. Moons, “Transparent reporting of a multivariable prediction model for individual prognosis or diagnosis (TRIPOD),” ⟦Ann. Intern. Med.⟧, vol. 162, no. 1, pp. 55–63, 2015.",
    "R. F. Wolff et al., “PROBAST: a tool to assess the risk of bias and applicability of prediction model studies,” ⟦Ann. Intern. Med.⟧, vol. 170, no. 1, pp. 51–58, 2019.",
    "G. S. Collins et al., “TRIPOD+AI statement: updated guidance for reporting clinical prediction models that use regression or machine learning methods,” ⟦BMJ⟧, vol. 385, art. e078378, 2024.",
    "N. Simon, J. Friedman, T. Hastie and R. Tibshirani, “Regularization paths for Cox’s proportional hazards model via coordinate descent,” ⟦J. Stat. Softw.⟧, vol. 39, no. 5, pp. 1–13, 2011.",
    "M. F. Gensheimer and B. Narasimhan, “A scalable discrete-time survival model for neural networks,” ⟦PeerJ⟧, vol. 7, art. e6257, 2019.",
    "K. Kourou, T. P. Exarchos, K. P. Exarchos, M. V. Karamouzis and D. I. Fotiadis, “Machine learning applications in cancer prognosis and prediction,” ⟦Comput. Struct. Biotechnol. J.⟧, vol. 13, pp. 8–17, 2015.",
    "B. Van Calster et al., “Calibration: the Achilles heel of predictive analytics,” ⟦BMC Med.⟧, vol. 17, art. 230, 2019.",
    "M. Schumacher et al., “Randomized 2 × 2 trial evaluating hormonal treatment and the duration of chemotherapy in node-positive breast cancer patients,” ⟦J. Clin. Oncol.⟧, vol. 12, no. 10, pp. 2086–2093, 1994.",
    "C. Curtis et al., “The genomic and transcriptomic architecture of 2,000 breast tumours reveals novel subgroups,” ⟦Nature⟧, vol. 486, pp. 346–352, 2012.",
    "S. Pölsterl, “scikit-survival: a library for time-to-event analysis built on top of scikit-learn,” ⟦J. Mach. Learn. Res.⟧, vol. 21, no. 212, pp. 1–6, 2020.",
    "D. P. Kingma and J. Ba, “Adam: a method for stochastic optimization,” in ⟦Proc. ICLR⟧, 2015.",
    "F. E. Harrell et al., “Evaluating the yield of medical tests,” ⟦JAMA⟧, vol. 247, no. 18, pp. 2543–2546, 1982.",
    "H. Uno, T. Cai, M. J. Pencina, R. B. D’Agostino and L. J. Wei, “On the C-statistics for evaluating overall adequacy of risk prediction procedures with censored survival data,” ⟦Stat. Med.⟧, vol. 30, no. 10, pp. 1105–1117, 2011.",
    "H. Uno, T. Cai, L. Tian and L. J. Wei, “Evaluating prediction rules for t-year survivors with censored regression models,” ⟦J. Am. Stat. Assoc.⟧, vol. 102, no. 478, pp. 527–537, 2007.",
    "E. Graf, C. Schmoor, W. Sauerbrei and M. Schumacher, “Assessment and comparison of prognostic classification schemes for survival data,” ⟦Stat. Med.⟧, vol. 18, pp. 2529–2545, 1999.",
    "C. Nadeau and Y. Bengio, “Inference for the generalization error,” ⟦Mach. Learn.⟧, vol. 52, pp. 239–281, 2003.",
    "S. Holm, “A simple sequentially rejective multiple test procedure,” ⟦Scand. J. Stat.⟧, vol. 6, no. 2, pp. 65–70, 1979.",
    "Y. Benjamini and Y. Hochberg, “Controlling the false discovery rate: a practical and powerful approach to multiple testing,” ⟦J. R. Stat. Soc. B⟧, vol. 57, no. 1, pp. 289–300, 1995.",
    "D. J. Schuirmann, “A comparison of the two one-sided tests procedure and the power approach for assessing the equivalence of average bioavailability,” ⟦J. Pharmacokinet. Biopharm.⟧, vol. 15, pp. 657–680, 1987.",
    "E. W. Steyerberg et al., “Assessing the performance of prediction models: a framework for traditional and novel measures,” ⟦Epidemiology⟧, vol. 21, no. 1, pp. 128–138, 2010.",
    "P. M. Grambsch and T. M. Therneau, “Proportional hazards tests and diagnostics based on weighted residuals,” ⟦Biometrika⟧, vol. 81, no. 3, pp. 515–526, 1994.",
    "C. Davidson-Pilon, “lifelines: survival analysis in Python,” ⟦J. Open Source Softw.⟧, vol. 4, no. 40, art. 1317, 2019.",
  ].map((t, i) => new Paragraph({
    alignment: AlignmentType.JUSTIFIED, spacing: { after: 40, line: 216 },
    indent: { left: 300, hanging: 300 }, children: runs(`[${i + 1}]  ${t}`, { size: 16 }),
  })),
];

const A4 = { width: PAGE_W, height: 16838 };
const doc = new Document({
  creator: "", title: "Relaxing proportional hazards versus machine learning in breast cancer survival prediction",
  styles: {
    default: { document: { run: { font: FONT, size: 20 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 18, allCaps: true }, paragraph: { spacing: { before: 160, after: 80 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 20, italics: true }, paragraph: { spacing: { before: 100, after: 60 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  sections: [
    { properties: { page: { size: A4, margin: { top: 1080, bottom: 1080, left: MX, right: MX } } }, children: front },
    { properties: { type: SectionType.CONTINUOUS, column: { count: 2, space: GAP, equalWidth: true },
        page: { size: A4, margin: { top: 1080, bottom: 1080, left: MX, right: MX } } }, children: main },
  ],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync("../paper/QPAIN_ML_vs_Cox_Breast_Cancer_Survival.docx", b); console.log("ok"); });
