// Pure mapping helpers from Lackner RMD projection data (result.rows)
// and mathematical presets into official Desmos API expressions.
// Does NOT duplicate or alter any RMD financial calculation logic.

import { getRbdAge } from "./rmd";

// =====================================================
// IRS TABLE III (ages 70–120) FOR DESMOS FORMULA EXPLORER
// Matches server/services/rmdCalculator.js Uniform Lifetime Table.
// Used ONLY inside the interactive Mathematical Graphing explorer;
// authoritative Financial Projection results always come from the backend.
// =====================================================

export const IRS_TABLE_III_FACTORS = [
  28.9, 27.9, 27.4, 26.5, 25.5, 24.6, 23.7, 22.9, 22.0, 21.1,
  20.2, 19.4, 18.5, 17.7, 16.8, 16.0, 15.2, 14.4, 13.7, 12.9,
  12.2, 11.5, 10.8, 10.1, 9.5, 8.9, 8.4, 7.8, 7.3, 6.8,
  6.4, 6.0, 5.6, 5.2, 4.9, 4.6, 4.3, 4.1, 3.9, 3.7,
  3.5, 3.4, 3.3, 3.1, 3.0, 2.9, 2.8, 2.7, 2.5, 2.3,
  2.0,
];

export const FORMULA_EXPLORER_LEGEND = [
  { symbol: "B₀", label: "Starting Balance ($)" },
  { symbol: "g", label: "Annual Growth Rate" },
  { symbol: "tᵣ", label: "Tax Rate" },
  { symbol: "a₀", label: "Starting RMD Age" },
  { symbol: "y₀", label: "Start Year" },
  { symbol: "F", label: "IRS Table III Factors (70–120)" },
  { symbol: "B(k)", label: "Ending Balance Formula" },
  { symbol: "R(k)", label: "Annual RMD Formula" },
  { symbol: "T(k)", label: "Estimated Tax Formula" },
];

const clampNumber = (value, min, max, fallback) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
};

const getFormulaSeed = (inputs) => {
  const birthYear = clampNumber(inputs?.year_Birth_Owner, 1900, 2025, 1953);
  const startAge = Math.floor(getRbdAge(birthYear));
  const startYear = birthYear + startAge;
  const balanceStart = clampNumber(inputs?.balance_Start, 10000, 50_000_000, 1_000_000);
  const growthDecimal = clampNumber((Number(inputs?.growth_Rate) || 0) / 100, -0.15, 0.25, 0.06);
  const taxDecimal = clampNumber((Number(inputs?.tax_Rate) || 0) / 100, 0, 0.6, 0.24);

  return {
    startAge: clampNumber(startAge, 70, 95, 73),
    startYear,
    balanceStart: Math.round(balanceStart),
    growthDecimal: Math.round(growthDecimal * 10000) / 10000,
    taxDecimal: Math.round(taxDecimal * 10000) / 10000,
  };
};

/**
 * Builds Desmos-native RMD Formula Explorer expressions with live sliders,
 * the IRS Uniform Lifetime Table III list, and exact closed-form equations
 * (no recursion depth limits in Desmos).
 *
 * Seeded from the user's current inputs so sliders start where their plan is.
 */
export const buildRmdFormulaExplorerExpressions = (dimension, inputs) => {
  const { startAge, startYear, balanceStart, growthDecimal, taxDecimal } = getFormulaSeed(inputs);
  const sliderBalanceMax = Math.max(5_000_000, Math.ceil((balanceStart * 2.5) / 500_000) * 500_000);
  const firstFactor = IRS_TABLE_III_FACTORS[Math.max(0, Math.min(50, startAge - 70))] || 26.5;
  const estimatedFirstRmd = Math.max(1000, balanceStart / firstFactor);

  const sharedDefinitions = [
    {
      id: "explorer-slider-b0",
      latex: `B_0 = ${balanceStart}`,
      sliderBounds: { min: "50000", max: String(sliderBalanceMax), step: "25000" },
    },
    {
      id: "explorer-slider-g",
      latex: `g = ${growthDecimal}`,
      sliderBounds: { min: "-0.05", max: "0.15", step: "0.005" },
    },
    {
      id: "explorer-slider-tr",
      latex: `t_r = ${taxDecimal}`,
      sliderBounds: { min: "0", max: "0.5", step: "0.01" },
    },
    {
      id: "explorer-slider-a0",
      latex: `a_0 = ${startAge}`,
      sliderBounds: { min: "70", max: "90", step: "1" },
    },
    {
      id: "explorer-table-iii",
      latex: `F = [${IRS_TABLE_III_FACTORS.join(", ")}]`,
      hidden: true,
    },
    {
      id: "explorer-factor-fn",
      latex: "f(a) = F[\\max(1, \\min(51, a - 69))]",
      hidden: true,
    },
    {
      id: "explorer-balance-fn",
      latex:
        "B(k) = \\left\\{k \\le 0 : B_0, B_0 \\prod_{j=1}^{k} \\left(1 - \\frac{1}{f(a_0 + j - 1)}\\right)(1 + g)\\right\\}",
      hidden: true,
    },
    {
      id: "explorer-rmd-fn",
      latex: "R(k) = \\frac{B(k - 1)}{f(a_0 + k - 1)}",
      hidden: true,
    },
    {
      id: "explorer-tax-fn",
      latex: "T(k) = R(k) \\cdot t_r",
      hidden: true,
    },
  ];

  if (dimension === "3d") {
    const balanceScale = Math.max(1, Math.round((balanceStart * 1.4) / 4));
    const rmdScale = Math.max(1, Math.round((estimatedFirstRmd * 2.5) / 4));

    return [
      ...sharedDefinitions,
      {
        id: "explorer-3d-curve",
        latex: `[((k - 18) \\cdot 0.22, \\frac{B(k)}{${balanceScale}}, \\frac{R(k)}{${rmdScale}}) for k = [1...35]]`,
        color: "#7c3aed",
        points: false,
        lines: true,
        lineWidth: 1.5,
      },
    ];
  }

  return [
    ...sharedDefinitions,
    {
      id: "explorer-slider-y0",
      latex: `y_0 = ${startYear}`,
      sliderBounds: { min: "2000", max: "2060", step: "1" },
    },
    {
      id: "explorer-2d-balance-curve",
      latex: "[(y_0 + k - 1, B(k)) for k = [1...35]]",
      color: "#7c3aed",
      points: true,
      lines: true,
      lineWidth: 3,
      pointOpacity: 0.9,
    },
    {
      id: "explorer-2d-rmd-curve",
      latex: "[(y_0 + k - 1, R(k)) for k = [1...35]]",
      color: "#10b981",
      points: true,
      lines: true,
      lineWidth: 2.5,
      pointOpacity: 0.9,
    },
    {
      id: "explorer-2d-tax-curve",
      latex: "[(y_0 + k - 1, T(k)) for k = [1...35]]",
      color: "#f43f5e",
      points: true,
      lines: true,
      lineWidth: 2.5,
      pointOpacity: 0.9,
    },
  ];
};

export const computeFormulaExplorer2DBounds = (inputs) => {
  const { startYear, balanceStart } = getFormulaSeed(inputs);
  const top = Math.max(balanceStart * 1.38, 100000);
  return {
    left: startYear - 6,
    right: startYear + 37,
    bottom: -top * 0.14,
    top,
  };
};

// =====================================================
// MATHEMATICAL GRAPHING PRESETS
// =====================================================

export const MATH_PRESETS_2D = [
  { id: "quad", label: "y = x²", latex: "y = x^2", color: "#7c3aed" },
  { id: "linear", label: "y = 2x + 5", latex: "y = 2x + 5", color: "#2563eb" },
  { id: "sin", label: "y = sin(x)", latex: "y = \\sin(x)", color: "#10b981" },
  { id: "log", label: "y = log(x)", latex: "y = \\log(x)", color: "#f59e0b" },
];

export const MATH_PRESETS_3D = [
  { id: "paraboloid", label: "z = x² + y²", latex: "z = x^2 + y^2", color: "#7c3aed" },
  { id: "wave", label: "z = sin(x)·cos(y)", latex: "z = \\sin(x)\\cos(y)", color: "#06b6d4" },
  { id: "saddle", label: "z = x² − y²", latex: "z = x^2 - y^2", color: "#f43f5e" },
];

export const DEFAULT_MATH_BOUNDS_2D = {
  left: -10,
  right: 10,
  bottom: -6,
  top: 10,
};

export const buildMathExpressions = (dimension, presetIds) => {
  const catalog = dimension === "3d" ? MATH_PRESETS_3D : MATH_PRESETS_2D;
  const active = Array.isArray(presetIds)
    ? catalog.filter((p) => presetIds.includes(p.id))
    : catalog;

  return active.map((preset) => ({
    id: `math-${dimension}-${preset.id}`,
    latex: preset.latex,
    color: preset.color,
  }));
};

// =====================================================
// FINANCIAL PROJECTION SERIES (2D)
// =====================================================

export const FINANCIAL_SERIES_2D = [
  {
    id: "endBalance",
    column: "b_1",
    label: "Ending Balance",
    color: "#7c3aed",
    accessor: (r) => r.endBalance,
  },
  {
    id: "beginBalance",
    column: "a_1",
    label: "Beginning Balance",
    color: "#2563eb",
    accessor: (r) => r.beginBalance,
  },
  {
    id: "rmd",
    column: "w_1",
    label: "Annual RMD",
    color: "#10b981",
    accessor: (r) => r.rmd,
  },
  {
    id: "tax",
    column: "t_1",
    label: "Taxes",
    color: "#f43f5e",
    accessor: (r) => r.tax,
  },
  {
    id: "netRmd",
    column: "n_1",
    label: "Net After-Tax RMD",
    color: "#06b6d4",
    accessor: (r) => (Number(r.rmd) || 0) - (Number(r.tax) || 0),
  },
  {
    id: "growth",
    column: "g_1",
    label: "Annual Growth",
    color: "#f59e0b",
    accessor: (r) => r.growth,
  },
];

export const FINANCIAL_VIEW_PRESETS_2D = [
  {
    id: "overview",
    label: "All Key Series",
    series: ["endBalance", "beginBalance", "rmd", "tax", "netRmd", "growth"],
  },
  {
    id: "balance",
    label: "Balance vs Year",
    series: ["endBalance", "beginBalance"],
  },
  {
    id: "withdrawals",
    label: "RMD vs Year",
    series: ["rmd", "netRmd"],
  },
  {
    id: "taxes",
    label: "Taxes vs Year",
    series: ["tax"],
  },
];

// Dynamic Y-axis label for 2D Financial Projection based on active view
export const getFinancial2DYAxisLabel = (activeView2d) => {
  switch (activeView2d) {
    case "balance":
      return "Account Balance ($)";
    case "withdrawals":
      return "Annual RMD Withdrawal ($)";
    case "taxes":
      return "Estimated Taxes ($)";
    case "overview":
    default:
      return "USD ($)";
  }
};

export const TABLE_COLUMN_LEGEND_2D = [
  { symbol: "x₁", label: "Projection Year" },
  { symbol: "b₁", label: "Ending Balance" },
  { symbol: "a₁", label: "Beginning Balance" },
  { symbol: "w₁", label: "Annual RMD" },
  { symbol: "t₁", label: "Estimated Taxes" },
  { symbol: "n₁", label: "Net After-Tax RMD" },
  { symbol: "g₁", label: "Annual Growth" },
];

export const TABLE_COLUMN_LEGEND_3D = [
  { symbol: "Y₁", label: "Projection Year" },
  { symbol: "B₁", label: "Ending Balance ($)" },
  { symbol: "W₁", label: "Annual RMD ($)" },
  { symbol: "T₁", label: "Estimated Taxes ($)" },
];

/**
 * Plain-English client explanation matching the currently active graph.
 */
export const getGraphExplanation = ({
  mode,
  dimension,
  mathSubMode = "equations",
  activeView2d = "overview",
  visibleSeries2d = [],
}) => {
  if (mode === "math") {
    if (mathSubMode === "explorer") {
      return {
        label:
          dimension === "3d"
            ? "3D Interactive RMD Formula Explorer"
            : "2D Interactive RMD Formula Explorer",
        description:
          "Live RMD calculator built directly with Desmos sliders, the IRS Uniform Lifetime Table III, and exact compounding formulas. Drag B₀ (starting balance), g (growth rate), tᵣ (tax rate), or a₀ (starting age) right inside Desmos to see the curves respond immediately.",
        axes:
          dimension === "3d"
            ? "Interactive exploration model (X: projection year offset, Y: ending balance, Z: annual RMD withdrawal). For authoritative projections across all 6 IRS scenarios, switch to Financial Projection."
            : "Interactive exploration model (X-axis: Projection Year, Y-axis: USD ($)) showing Ending Balance (purple), Annual RMD (green), and Estimated Tax (red). For authoritative projections across all 6 IRS scenarios, switch to Financial Projection.",
        columns: FORMULA_EXPLORER_LEGEND,
      };
    }

    if (dimension === "3d") {
      return {
        label: "3D Mathematical Graphing",
        description:
          "Plot and explore three-dimensional surfaces and equations interactively. Edit expressions directly in Desmos, or click any example above, and drag to rotate or scroll to zoom.",
        axes: "X, Y, and Z axes represent mathematical variables.",
        columns: [],
      };
    }

    return {
      label: "2D Mathematical Graphing",
      description:
        "Enter and explore mathematical equations in real time using the official Desmos graphing calculator. Edit equations directly in the expression list, zoom in on curves, and pan freely across the coordinate plane.",
      axes: "X-axis and Y-axis represent mathematical variables.",
      columns: [],
    };
  }

  if (dimension === "3d") {
    return {
      label: "3D Financial Projection",
      description:
        "Explore the relationship between projection years, account balances, and annual withdrawals in a three-dimensional view.",
      axes: "X-axis: Projection Year · Y-axis: Account Balance · Z-axis: Annual RMD Withdrawal (scaled to fit the 3D view; exact dollar figures appear in the table).",
      columns: TABLE_COLUMN_LEGEND_3D,
    };
  }

  if (activeView2d === "balance") {
    return {
      label: "Balance vs Year",
      description:
        "Shows how your retirement account balance changes throughout the projection period.",
      axes: "X-axis: Projection Year · Y-axis: Account Balance ($), comparing beginning and ending balances each year.",
      columns: TABLE_COLUMN_LEGEND_2D,
    };
  }

  if (activeView2d === "withdrawals") {
    return {
      label: "RMD vs Year",
      description:
        "Shows the annual required minimum distributions calculated for your retirement account.",
      axes: "X-axis: Projection Year · Y-axis: Annual RMD Withdrawal ($), alongside your net after-tax withdrawal.",
      columns: TABLE_COLUMN_LEGEND_2D,
    };
  }

  if (activeView2d === "taxes") {
    return {
      label: "Taxes vs Year",
      description:
        "Shows the estimated taxes associated with your annual distributions.",
      axes: "X-axis: Projection Year · Y-axis: Estimated Taxes ($), based on your selected tax rate assumption.",
      columns: TABLE_COLUMN_LEGEND_2D,
    };
  }

  if (activeView2d === "custom") {
    const selectedLabels = FINANCIAL_SERIES_2D.filter((s) => visibleSeries2d.includes(s.id)).map(
      (s) => s.label,
    );
    return {
      label: "Custom Financial Selection",
      description:
        selectedLabels.length > 0
          ? `Compares ${selectedLabels.join(", ")} across your retirement projection period.`
          : "Select one or more financial series above to display on the graph.",
      axes: "X-axis: Projection Year · Y-axis: Selected Financial Metric ($).",
      columns: TABLE_COLUMN_LEGEND_2D,
    };
  }

  return {
    label: "All Key Series",
    description:
      "Compares how your ending account balance, annual RMD withdrawals, estimated taxes, and annual investment growth evolve together throughout your projection period.",
    axes: "X-axis: Projection Year · Y-axis: USD ($). Because withdrawals and taxes are smaller than total account balance, choose RMD vs Year or Taxes vs Year to zoom directly into them.",
    columns: TABLE_COLUMN_LEGEND_2D,
  };
};

const round2 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
};

const toStr = (value) => String(round2(value));

const getRows = (result) =>
  Array.isArray(result?.rows) ? result.rows.filter((r) => r && Number.isFinite(Number(r.year))) : [];

/**
 * Builds Desmos 2D expressions populated directly from result.rows.
 * Uses a single native Desmos table plus connected series expressions.
 */
export const buildFinancial2DExpressions = (
  result,
  visibleSeries = ["endBalance", "beginBalance", "rmd", "tax", "netRmd", "growth"],
) => {
  const rows = getRows(result);
  if (rows.length === 0) return [];

  const visibleSet = new Set(visibleSeries);

  const tableColumns = [
    {
      latex: "x_1",
      values: rows.map((r) => String(Number(r.year))),
    },
    ...FINANCIAL_SERIES_2D.map((series) => ({
      latex: series.column,
      values: rows.map((r) => toStr(series.accessor(r))),
      hidden: true,
    })),
  ];

  // Put plotted series first followed by the raw backend data table
  // using official Desmos expression/table items (no fragile folder state patching).
  const expressions = FINANCIAL_SERIES_2D.map((series) => ({
    id: `rmd-2d-series-${series.id}`,
    latex: `(x_1, ${series.column})`,
    color: series.color,
    points: true,
    lines: true,
    pointOpacity: 0.9,
    lineWidth: series.id === "endBalance" ? 3 : 2.5,
    hidden: !visibleSet.has(series.id),
  }));

  expressions.push({
    id: "rmd-2d-table",
    type: "table",
    columns: tableColumns,
  });

  return expressions;
};

/**
 * Computes comfortable 2D graphpaper bounds framing all visible financial series.
 */
export const computeFinancial2DBounds = (
  result,
  visibleSeries = ["endBalance", "beginBalance", "rmd", "tax", "netRmd", "growth"],
) => {
  const rows = getRows(result);
  if (rows.length === 0) return null;

  const years = rows.map((r) => Number(r.year));
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  const yearSpan = Math.max(maxYear - minYear, 1);

  const activeSeries = FINANCIAL_SERIES_2D.filter((s) => visibleSeries.includes(s.id));
  const targetSeries = activeSeries.length > 0 ? activeSeries : [FINANCIAL_SERIES_2D[0]];

  let minVal = 0;
  let maxVal = 0;

  rows.forEach((row) => {
    targetSeries.forEach((series) => {
      const val = round2(series.accessor(row));
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    });
  });

  const valSpan = Math.max(maxVal - minVal, 1000);

  // Extra left/bottom padding keeps the curve clear of Desmos's pinned
  // Y-axis tick numbers and vertical axis label when x=0 is off-screen.
  return {
    left: minYear - Math.max(4, yearSpan * 0.16),
    right: maxYear + Math.max(2, yearSpan * 0.08),
    bottom: minVal < 0 ? minVal - valSpan * 0.14 : -valSpan * 0.14,
    top: maxVal + valSpan * 0.15,
  };
};

// =====================================================
// FINANCIAL PROJECTION (3D)
// =====================================================

const chooseNiceUnit = (maxAbsValue) => {
  if (maxAbsValue >= 1_000_000) return { divisor: 1_000_000, label: "$M" };
  if (maxAbsValue >= 100_000) return { divisor: 100_000, label: "$100K" };
  if (maxAbsValue >= 10_000) return { divisor: 10_000, label: "$10K" };
  if (maxAbsValue >= 1_000) return { divisor: 1_000, label: "$K" };
  return { divisor: 1, label: "$" };
};

/**
 * Builds Desmos 3D expressions from the actual projection rows.
 * - X-axis: Year (centered/offset cleanly inside the 3D viewport cube)
 * - Y-axis: Account Balance (scaled using nice dollar units)
 * - Z-axis: Annual RMD Withdrawal (scaled using nice dollar units)
 *
 * Also stores exact unscaled projection columns in the table so users
 * can inspect raw Year, Balance, Withdrawal, and Tax figures in Desmos.
 */
export const buildFinancial3DExpressions = (
  result,
  visibleSeries = ["endBalance", "beginBalance", "rmd", "tax", "netRmd", "growth"],
) => {
  const rows = getRows(result);
  if (rows.length === 0) {
    return { expressions: [], scaleInfo: null };
  }

  const visibleSet = new Set(visibleSeries);

  const startYear = Number(rows[0].year);
  const endYear = Number(rows[rows.length - 1].year);
  const yearSpan = Math.max(endYear - startYear, 1);

  const balances = rows.map((r) => round2(r.endBalance));
  const beginBalances = rows.map((r) => round2(r.beginBalance));
  const withdrawals = rows.map((r) => round2(r.rmd));
  const taxes = rows.map((r) => round2(r.tax));
  const netWithdrawals = rows.map((r) => round2((Number(r.rmd) || 0) - (Number(r.tax) || 0)));
  const growths = rows.map((r) => round2(r.growth));

  const minBalance = Math.min(...balances);
  const maxBalance = Math.max(...balances);
  const minWithdrawal = Math.min(...withdrawals);
  const maxWithdrawal = Math.max(...withdrawals);

  const balanceScaleMax = Math.max(
    ...balances.map(Math.abs),
    ...beginBalances.map(Math.abs),
    1,
  );
  const withdrawalScaleMax = Math.max(
    ...withdrawals.map(Math.abs),
    ...taxes.map(Math.abs),
    ...netWithdrawals.map(Math.abs),
    ...growths.map(Math.abs),
    1,
  );

  const balanceUnit = chooseNiceUnit(balanceScaleMax);
  const withdrawalUnit = chooseNiceUnit(withdrawalScaleMax);

  // Fit comfortably inside Desmos 3D's default [-5, 5] cube with padding so
  // NO curve is ever clipped at the walls or ceiling on first load.
  const xHalf = 4;
  const xScale = yearSpan > 0 ? (xHalf * 2) / yearSpan : 1;
  const zHeight = 4;
  const balZScale = zHeight / balanceScaleMax;
  const flowZScale = zHeight / withdrawalScaleMax;

  const yearMid = (startYear + endYear) / 2;

  const scaledX = rows.map((r) => round2((Number(r.year) - yearMid) * xScale));
  const scaledEndBal = balances.map((b) => round2(b * balZScale));
  const scaledBegBal = beginBalances.map((b) => round2(b * balZScale));
  const scaledRmd = withdrawals.map((w) => round2(w * flowZScale));
  const scaledTax = taxes.map((t) => round2(t * flowZScale));
  const scaledNet = netWithdrawals.map((n) => round2(n * flowZScale));
  const scaledGrowth = growths.map((g) => round2(g * flowZScale));

  // Six parallel 3D lanes along Y (-3.75 to +3.75, 1.5 apart):
  // X = Year (-4..+4), Y = Series Lane, Z = Scaled Value (0..+4).
  const expressions = [
    {
      id: "rmd-3d-series-endBalance",
      latex: "(x_1, -3.75, b_1)",
      color: "#7c3aed",
      points: false,
      lines: true,
      lineWidth: 1.5,
      hidden: !visibleSet.has("endBalance"),
    },
    {
      id: "rmd-3d-series-beginBalance",
      latex: "(x_1, -2.25, a_1)",
      color: "#2563eb",
      points: false,
      lines: true,
      lineWidth: 1.5,
      hidden: !visibleSet.has("beginBalance"),
    },
    {
      id: "rmd-3d-series-rmd",
      latex: "(x_1, -0.75, w_1)",
      color: "#10b981",
      points: false,
      lines: true,
      lineWidth: 1.5,
      hidden: !visibleSet.has("rmd"),
    },
    {
      id: "rmd-3d-series-tax",
      latex: "(x_1, 0.75, t_1)",
      color: "#f43f5e",
      points: false,
      lines: true,
      lineWidth: 1.5,
      hidden: !visibleSet.has("tax"),
    },
    {
      id: "rmd-3d-series-netRmd",
      latex: "(x_1, 2.25, n_1)",
      color: "#06b6d4",
      points: false,
      lines: true,
      lineWidth: 1.5,
      hidden: !visibleSet.has("netRmd"),
    },
    {
      id: "rmd-3d-series-growth",
      latex: "(x_1, 3.75, g_1)",
      color: "#f59e0b",
      points: false,
      lines: true,
      lineWidth: 1.5,
      hidden: !visibleSet.has("growth"),
    },
    {
      id: "rmd-3d-raw-table",
      type: "table",
      columns: [
        { latex: "Y_1", values: rows.map((r) => String(Number(r.year))), hidden: true },
        { latex: "B_1", values: balances.map(String), hidden: true },
        { latex: "W_1", values: withdrawals.map(String), hidden: true },
        { latex: "T_1", values: taxes.map(String), hidden: true },
      ],
    },
    {
      id: "rmd-3d-plot-table",
      type: "table",
      columns: [
        { latex: "x_1", values: scaledX.map(String), hidden: true },
        { latex: "b_1", values: scaledEndBal.map(String), hidden: true },
        { latex: "a_1", values: scaledBegBal.map(String), hidden: true },
        { latex: "w_1", values: scaledRmd.map(String), hidden: true },
        { latex: "t_1", values: scaledTax.map(String), hidden: true },
        { latex: "n_1", values: scaledNet.map(String), hidden: true },
        { latex: "g_1", values: scaledGrowth.map(String), hidden: true },
      ],
    },
  ];

  const scaleInfo = {
    startYear,
    endYear,
    yearMid,
    minBalance,
    maxBalance,
    minWithdrawal,
    maxWithdrawal,
    balanceUnitLabel: balanceUnit.label,
    withdrawalUnitLabel: withdrawalUnit.label,
    xScale: round2(xScale),
    yAxisNote: `0 to ${balanceUnit.label === "$" ? `$${Math.round(balanceScaleMax).toLocaleString()}` : `${(balanceScaleMax / balanceUnit.divisor).toFixed(2)} ${balanceUnit.label}`}`,
    zAxisNote: `0 to ${withdrawalUnit.label === "$" ? `$${Math.round(withdrawalScaleMax).toLocaleString()}` : `${(withdrawalScaleMax / withdrawalUnit.divisor).toFixed(2)} ${withdrawalUnit.label}`}`,
  };

  return { expressions, scaleInfo };
};

// =====================================================
// INTERACTIVE YEAR HIGHLIGHT MARKERS (2D & 3D)
// Drives the live marker dot / guide line inside Desmos
// when the user scrubs the Year / Age inspector slider.
// =====================================================

export const buildHighlightExpressions = (
  dimension,
  result,
  rowIndex,
  visibleSeries = ["endBalance", "beginBalance", "rmd", "tax", "netRmd", "growth"],
) => {
  const rows = getRows(result);
  if (rows.length === 0) return [];

  const clampedIndex = Math.max(0, Math.min(rows.length - 1, Number(rowIndex) || 0));
  const row = rows[clampedIndex];
  const visibleSet = new Set(visibleSeries);

  if (dimension === "3d") {
    // Keep 3D clean: no extra floor guide bar or round marker discs.
    return [];
  }

  // 2D: vertical dashed guide line at selected year + highlight dots on active series
  const year = Number(row.year);
  const markers = [
    {
      id: "rmd-hl-2d-guide",
      latex: `x = ${year}`,
      color: "#a855f7",
      lineWidth: 1.5,
      lineStyle: "DASHED",
      lineOpacity: 0.7,
    },
  ];

  FINANCIAL_SERIES_2D.forEach((series) => {
    if (!visibleSet.has(series.id)) return;
    markers.push({
      id: `rmd-hl-2d-pt-${series.id}`,
      latex: `(${year}, ${round2(series.accessor(row))})`,
      color: series.color,
      pointSize: 12,
      pointOpacity: 1,
    });
  });

  return markers;
};
