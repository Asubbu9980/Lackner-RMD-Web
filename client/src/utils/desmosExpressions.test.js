import { describe, it, expect } from "vitest";

import calculateSchedule from "../../../server/services/rmdCalculator";
import {
  IRS_TABLE_III_FACTORS,
  MATH_PRESETS_2D,
  MATH_PRESETS_3D,
  buildMathExpressions,
  buildRmdFormulaExplorerExpressions,
  buildFinancial2DExpressions,
  computeFinancial2DBounds,
  computeFormulaExplorer2DBounds,
  buildFinancial3DExpressions,
  buildHighlightExpressions,
  getFinancial2DYAxisLabel,
  getGraphExplanation,
} from "./desmosExpressions";

const sampleResult = calculateSchedule({
  balance_Start: 1000000,
  growth_Rate: 6,
  tax_Rate: 24,
  year_Birth_Owner: 1953,
  year_Birth_Beny: 1965,
  date_Death_Owner: "",
  scenario: "LIVING_UNIFORM",
  plan: "IRA",
});

describe("desmosExpressions", () => {
  it("builds requested 2D and 3D mathematical equation presets", () => {
    const expr2d = buildMathExpressions("2d");
    expect(expr2d).toHaveLength(MATH_PRESETS_2D.length);
    expect(expr2d.map((e) => e.latex)).toEqual([
      "y = x^2",
      "y = 2x + 5",
      "y = \\sin(x)",
      "y = \\log(x)",
    ]);

    const expr3d = buildMathExpressions("3d");
    expect(expr3d).toHaveLength(MATH_PRESETS_3D.length);
    expect(expr3d.map((e) => e.latex)).toEqual([
      "z = x^2 + y^2",
      "z = \\sin(x)\\cos(y)",
      "z = x^2 - y^2",
    ]);

    const subset = buildMathExpressions("2d", ["quad", "sin"]);
    expect(subset.map((e) => e.id)).toEqual(["math-2d-quad", "math-2d-sin"]);
  });

  it("maps actual RMD projection rows into a Desmos 2D table and series", () => {
    const exprs = buildFinancial2DExpressions(sampleResult, ["endBalance", "rmd", "tax"]);
    const table = exprs.find((e) => e.type === "table");

    expect(table).toBeDefined();
    expect(table.id).toBe("rmd-2d-table");
    const yearCol = table.columns.find((c) => c.latex === "x_1");
    expect(yearCol.values).toHaveLength(sampleResult.rows.length);
    expect(yearCol.values[0]).toBe(String(sampleResult.rows[0].year));
    table.columns.forEach((col) => {
      expect(col.latex).not.toContain("\\text");
    });

    const endBalSeries = exprs.find((e) => e.id === "rmd-2d-series-endBalance");
    const rmdSeries = exprs.find((e) => e.id === "rmd-2d-series-rmd");
    const growthSeries = exprs.find((e) => e.id === "rmd-2d-series-growth");

    expect(endBalSeries.hidden).toBe(false);
    expect(rmdSeries.hidden).toBe(false);
    expect(growthSeries.hidden).toBe(true);
  });

  it("computes valid 2D bounds framing visible financial series", () => {
    const bounds = computeFinancial2DBounds(sampleResult, ["endBalance", "tax"]);
    expect(bounds.left).toBeLessThan(sampleResult.rows[0].year);
    expect(bounds.right).toBeGreaterThan(sampleResult.rows[sampleResult.rows.length - 1].year);
    expect(bounds.top).toBeGreaterThan(sampleResult.rows[0].endBalance);
    expect(bounds.bottom).toBeLessThan(0);

    const taxBounds = computeFinancial2DBounds(sampleResult, ["tax"]);
    expect(taxBounds.top).toBeLessThan(bounds.top);
  });

  it("maps actual RMD projection rows into Desmos 3D raw and plotted tables", () => {
    const { expressions, scaleInfo } = buildFinancial3DExpressions(sampleResult);
    const rawTable = expressions.find((e) => e.id === "rmd-3d-raw-table");
    const plotTable = expressions.find((e) => e.id === "rmd-3d-plot-table");
    const endBalCurve = expressions.find((e) => e.id === "rmd-3d-series-endBalance");
    const rmdCurve = expressions.find((e) => e.id === "rmd-3d-series-rmd");

    expect(rawTable).toBeDefined();
    expect(rawTable.columns.map((c) => c.latex)).toEqual(["Y_1", "B_1", "W_1", "T_1"]);
    expect(rawTable.columns[0].values[0]).toBe(String(sampleResult.rows[0].year));

    expect(plotTable).toBeDefined();
    expect(plotTable.columns.map((c) => c.latex)).toEqual([
      "x_1",
      "b_1",
      "a_1",
      "w_1",
      "t_1",
      "n_1",
      "g_1",
    ]);
    expect(plotTable.columns[0].values).toHaveLength(sampleResult.rows.length);

    expect(endBalCurve.latex).toBe("(x_1, -3.75, b_1)");
    expect(rmdCurve.latex).toBe("(x_1, -0.75, w_1)");
    expect(endBalCurve.lines).toBe(true);
    expect(scaleInfo.startYear).toBe(sampleResult.rows[0].year);
    expect(scaleInfo.endYear).toBe(sampleResult.rows[sampleResult.rows.length - 1].year);
    expect(scaleInfo.minBalance).toBeLessThanOrEqual(scaleInfo.maxBalance);
    expect(scaleInfo.minWithdrawal).toBeLessThanOrEqual(scaleInfo.maxWithdrawal);

    const taxOnly = buildFinancial3DExpressions(sampleResult, ["tax"]);
    expect(taxOnly.expressions.find((e) => e.id === "rmd-3d-series-tax")?.hidden).toBe(false);
    expect(taxOnly.expressions.find((e) => e.id === "rmd-3d-series-endBalance")?.hidden).toBe(true);
    expect(taxOnly.expressions.find((e) => e.id === "rmd-3d-series-rmd")?.hidden).toBe(true);
  });

  it("handles missing or empty projection data gracefully", () => {
    expect(buildFinancial2DExpressions(null)).toEqual([]);
    expect(buildFinancial2DExpressions({ rows: [] })).toEqual([]);
    expect(computeFinancial2DBounds({ rows: [] })).toBeNull();
    expect(buildFinancial3DExpressions(null)).toEqual({ expressions: [], scaleInfo: null });
  });

  it("provides dynamic Y-axis labels and plain-English graph explanations", () => {
    expect(getFinancial2DYAxisLabel("balance")).toBe("Account Balance ($)");
    expect(getFinancial2DYAxisLabel("withdrawals")).toBe("Annual RMD Withdrawal ($)");
    expect(getFinancial2DYAxisLabel("taxes")).toBe("Estimated Taxes ($)");
    expect(getFinancial2DYAxisLabel("overview")).toBe("USD ($)");

    expect(
      getGraphExplanation({ mode: "financial", dimension: "2d", activeView2d: "balance" })
        .description,
    ).toBe("Shows how your retirement account balance changes throughout the projection period.");

    expect(
      getGraphExplanation({ mode: "financial", dimension: "2d", activeView2d: "withdrawals" })
        .description,
    ).toBe(
      "Shows the annual required minimum distributions calculated for your retirement account.",
    );

    expect(
      getGraphExplanation({ mode: "financial", dimension: "2d", activeView2d: "taxes" })
        .description,
    ).toBe("Shows the estimated taxes associated with your annual distributions.");

    const exp3d = getGraphExplanation({ mode: "financial", dimension: "3d" });
    expect(exp3d.label).toBe("3D Financial Projection");
    expect(exp3d.columns.map((c) => c.symbol)).toEqual(["Y₁", "B₁", "W₁", "T₁"]);

    const expMath = getGraphExplanation({ mode: "math", dimension: "2d" });
    expect(expMath.columns).toEqual([]);

    const expExplorer = getGraphExplanation({
      mode: "math",
      dimension: "2d",
      mathSubMode: "explorer",
    });
    expect(expExplorer.label).toBe("2D Interactive RMD Formula Explorer");
    expect(expExplorer.columns.map((c) => c.symbol)).toContain("B₀");
  });

  it("builds Desmos-native RMD Formula Explorer expressions seeded from inputs", () => {
    const inputs = {
      balance_Start: 1200000,
      growth_Rate: 5,
      tax_Rate: 22,
      year_Birth_Owner: 1953,
    };

    const expr2d = buildRmdFormulaExplorerExpressions("2d", inputs);
    expect(expr2d.find((e) => e.id === "explorer-slider-b0")?.latex).toBe("B_0 = 1200000");
    expect(expr2d.find((e) => e.id === "explorer-slider-g")?.latex).toBe("g = 0.05");
    expect(expr2d.find((e) => e.id === "explorer-slider-tr")?.latex).toBe("t_r = 0.22");
    expect(expr2d.find((e) => e.id === "explorer-slider-a0")?.latex).toBe("a_0 = 73");
    expect(expr2d.find((e) => e.id === "explorer-slider-y0")?.latex).toBe("y_0 = 2026");
    expect(IRS_TABLE_III_FACTORS).toHaveLength(51);
    expect(expr2d.find((e) => e.id === "explorer-balance-fn")?.latex).toContain("\\prod_{j=1}^{k}");
    expect(expr2d.find((e) => e.id === "explorer-2d-balance-curve")).toBeDefined();
    expect(expr2d.find((e) => e.id === "explorer-2d-rmd-curve")).toBeDefined();
    expect(expr2d.find((e) => e.id === "explorer-2d-tax-curve")).toBeDefined();

    const bounds = computeFormulaExplorer2DBounds(inputs);
    expect(bounds.left).toBe(2020);
    expect(bounds.right).toBe(2063);
    expect(bounds.top).toBeGreaterThan(1200000);

    const expr3d = buildRmdFormulaExplorerExpressions("3d", inputs);
    expect(expr3d.find((e) => e.id === "explorer-3d-curve")).toBeDefined();
    expect(expr3d.find((e) => e.id === "explorer-2d-balance-curve")).toBeUndefined();
  });

  it("builds 2D and 3D highlight markers for the inspected projection year", () => {
    const hl2d = buildHighlightExpressions("2d", sampleResult, 10, ["endBalance", "tax"]);
    const guide2d = hl2d.find((e) => e.id === "rmd-hl-2d-guide");
    expect(guide2d?.latex).toBe(`x = ${sampleResult.rows[10].year}`);
    expect(hl2d.some((e) => e.id === "rmd-hl-2d-pt-endBalance")).toBe(true);
    expect(hl2d.some((e) => e.id === "rmd-hl-2d-pt-tax")).toBe(true);
    expect(hl2d.some((e) => e.id === "rmd-hl-2d-pt-rmd")).toBe(false);

    const hl3d = buildHighlightExpressions("3d", sampleResult, 10, ["endBalance", "rmd"]);
    expect(hl3d).toEqual([]);
  });
});
