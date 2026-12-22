import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LineChart,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
} from "lucide-react";

import useRmd from "../../hooks/useRmd";
import {
  PLAN_TYPES,
  SCENARIOS,
  deriveInsights,
  getScenario,
  isDeceasedScenario,
  validateInputs,
} from "../../utils/rmd";
import { formatCurrency } from "../../utils/format";

import {
  DEFAULT_MATH_BOUNDS_2D,
  FINANCIAL_VIEW_PRESETS_2D,
  MATH_PRESETS_2D,
  MATH_PRESETS_3D,
  buildFinancial2DExpressions,
  buildFinancial3DExpressions,
  buildHighlightExpressions,
  buildMathExpressions,
  buildRmdFormulaExplorerExpressions,
  computeFinancial2DBounds,
  computeFormulaExplorer2DBounds,
  getFinancial2DYAxisLabel,
} from "../../utils/desmosExpressions";

import DesmosControls from "../../components/desmos/DesmosControls";
import {
  DesmosCalculator2D,
  DesmosCalculator3D,
} from "../../components/desmos/DesmosCalculator";
import Panel from "../../components/dashboard/Panel";
import { NoticeList, NeedsDeathDate } from "../../components/dashboard/Notices";
import { inputClass } from "../../components/dashboard/styles";
import ErrorBoundary from "../../components/ErrorBoundary";

const THIS_YEAR = new Date().getFullYear();

// =====================================================
// INTERACTIVE YEAR / AGE INSPECTOR (2D & 3D)
// =====================================================

const INSPECTOR_METRICS = [
  { key: "endBalance", label: "END BALANCE", color: "#7c3aed", get: (r) => r.endBalance },
  { key: "beginBalance", label: "BEGIN BALANCE", color: "#2563eb", get: (r) => r.beginBalance },
  { key: "rmd", label: "RMD", color: "#10b981", get: (r) => r.rmd },
  { key: "tax", label: "TAX", color: "#f43f5e", get: (r) => r.tax },
  {
    key: "netRmd",
    label: "NET RMD",
    color: "#06b6d4",
    get: (r) => (Number(r.rmd) || 0) - (Number(r.tax) || 0),
  },
  { key: "growth", label: "GROWTH", color: "#f59e0b", get: (r) => r.growth },
];

const YearInspectorBar = ({ rows, index, onChange }) => {
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const safeIndex = Math.max(0, Math.min(rows.length - 1, index));
  const row = rows[safeIndex];
  const firstYear = rows[0].year;
  const lastYear = rows[rows.length - 1].year;

  return (
    <div
      aria-label="Year inspector"
      className="
        mt-3
        rounded-2xl
        border
        border-[var(--border-color)]
        bg-[var(--card-bg)]
        p-4
        shadow-[var(--shadow-sm)]
      "
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-base sm:text-lg font-black tracking-tight text-purple-600 dark:text-purple-400">
            Age {row.age} ({row.year})
          </span>
          <span className="rounded-full bg-[var(--hover-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
            Year {safeIndex + 1} of {rows.length}
          </span>
        </div>

        <div className="flex items-center gap-2 md:min-w-[320px] md:max-w-[440px] md:flex-1">
          <button
            type="button"
            aria-label="Previous year"
            disabled={safeIndex <= 0}
            onClick={() => onChange(Math.max(0, safeIndex - 1))}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:bg-[var(--hover-bg)] disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>

          <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
            {firstYear}
          </span>
          <input
            type="range"
            aria-label="Inspect projection year"
            min={0}
            max={rows.length - 1}
            step={1}
            value={safeIndex}
            onChange={(e) => onChange(Number(e.target.value))}
            className="h-2 flex-1 cursor-pointer border-0 bg-transparent p-0 accent-purple-600 shadow-none focus:shadow-none"
          />
          <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
            {lastYear}
          </span>

          <button
            type="button"
            aria-label="Next year"
            disabled={safeIndex >= rows.length - 1}
            onClick={() => onChange(Math.min(rows.length - 1, safeIndex + 1))}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:bg-[var(--hover-bg)] disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {INSPECTOR_METRICS.map((metric) => (
          <div
            key={metric.key}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--hover-bg)]/60 px-3 py-2"
          >
            <div className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: metric.color }}
              />
              <span className="truncate text-[11px] font-bold tracking-[0.06em] text-[var(--text-secondary)]">
                {metric.label}
              </span>
            </div>
            <p
              className="mt-0.5 text-sm sm:text-base font-extrabold tabular-nums"
              style={{ color: metric.color }}
            >
              {formatCurrency(metric.get(row))}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

// =====================================================
// CALCULATION RESULTS CARD (left sidebar, below inputs)
// =====================================================

const ResultRow = ({ label, value, valueClass = "text-[var(--text-primary)]" }) => (
  <div className="flex items-center justify-between gap-2 text-sm">
    <span className="font-medium text-[var(--text-secondary)]">{label}</span>
    <span className={`font-extrabold tabular-nums ${valueClass}`}>{value}</span>
  </div>
);

const CalculationResultsCard = ({
  insights,
  loading,
  error,
  hasResult,
  hasActivated,
  isDirty,
}) => (
  <section
    aria-labelledby="desmos-calc-results-heading"
    className="
      overflow-hidden
      rounded-[var(--card-radius)]
      border
      border-[var(--border-color)]
      bg-[var(--glass-bg)]
      backdrop-blur-xl
      shadow-[var(--shadow-md)]
    "
  >
    <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-2.5">
      <h2
        id="desmos-calc-results-heading"
        className="text-sm font-extrabold tracking-tight text-white"
      >
        Calculation Results
      </h2>
    </div>

    <div className="space-y-2.5 px-4 py-3.5">
      <ResultRow
        label="Total RMD"
        value={hasActivated && hasResult ? formatCurrency(insights.totalRmd) : "—"}
      />
      <ResultRow
        label="Total Tax"
        value={hasActivated && hasResult ? formatCurrency(insights.totalTax) : "—"}
      />
      <ResultRow
        label="Years Projected"
        value={hasActivated && hasResult ? String(insights.years) : "—"}
      />

      <div
        className={`
          mt-2
          flex
          items-center
          gap-2
          rounded-xl
          border
          px-3
          py-2
          text-xs
          font-semibold
          ${
            loading
              ? "border-amber-400/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              : !hasActivated
                ? "border-[var(--border-color)] bg-[var(--hover-bg)] text-[var(--text-secondary)]"
                : error
                  ? "border-rose-400/40 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                  : isDirty
                    ? "border-amber-400/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : hasResult
                      ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-[var(--border-color)] bg-[var(--hover-bg)] text-[var(--text-secondary)]"
          }
        `}
      >
        {loading ? (
          <>
            <Loader2 size={15} className="shrink-0 animate-spin" />
            <span>Calculating projection…</span>
          </>
        ) : !hasActivated ? (
          <span>Enter values and click Calculate RMD</span>
        ) : error ? (
          <>
            <AlertCircle size={15} className="shrink-0" />
            <span>Unable to refresh results</span>
          </>
        ) : isDirty ? (
          <span>Inputs changed — click Calculate RMD</span>
        ) : hasResult ? (
          <>
            <CheckCircle2 size={15} className="shrink-0" />
            <span>Calculation completed successfully!</span>
          </>
        ) : (
          <span>Waiting for calculation…</span>
        )}
      </div>
    </div>
  </section>
);

// =====================================================
// LEFT SIDEBAR — COMPACT RMD INPUTS + RESULTS
// Matches the clean stacked reference layout while
// preserving our existing theme and all RMD inputs.
// =====================================================

const FieldLabel = ({ htmlFor, children }) => (
  <label
    htmlFor={htmlFor}
    className="mb-1 block text-xs font-semibold text-[var(--text-primary)]"
  >
    {children}
  </label>
);

const DesmosSidebar = ({
  draftInputs,
  onDraftChange,
  onCollapse,
  onCalculate,
  insights,
  loading,
  error,
  hasResult,
  hasActivated,
  isDirty,
}) => {
  const { errors } = validateInputs(draftInputs);
  const scenario = getScenario(draftInputs.scenario);
  const inherited = isDeceasedScenario(draftInputs.scenario);

  const handleFieldChange = (name, value) => {
    onDraftChange(name, value);
  };

  const [balanceDraft, setBalanceDraft] = useState(null);
  const balanceDisplay =
    balanceDraft ??
    (draftInputs.balance_Start ? Number(draftInputs.balance_Start).toLocaleString("en-US") : "");

  const handleSubmit = (e) => {
    e.preventDefault();
    onCalculate();
  };

  return (
    <div className="space-y-4 lg:sticky lg:top-[76px] lg:w-[290px] xl:w-[300px] print:hidden">
      <aside
        className="
          min-w-0
          overflow-hidden
          rounded-[var(--card-radius)]
          border
          border-[var(--border-color)]
          bg-[var(--glass-bg)]
          backdrop-blur-xl
          shadow-[var(--shadow-md)]
        "
      >
        <div className="flex items-center justify-between bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-2.5">
          <h2 className="text-sm font-extrabold tracking-tight text-white">
            RMD Inputs
          </h2>

          <button
            type="button"
            onClick={onCollapse}
            aria-label="Hide RMD inputs"
            className="
              hidden
              lg:flex
              h-7
              w-7
              items-center
              justify-center
              rounded-lg
              text-white/80
              hover:bg-white/15
              hover:text-white
            "
          >
            <PanelLeftClose size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-4">
          {/* Starting Balance */}
          <div>
            <FieldLabel htmlFor="desmos_balance_Start">Starting Balance</FieldLabel>
            <div className="flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--input-bg)] focus-within:border-purple-400 focus-within:ring-2 focus-within:ring-purple-400/20">
              <span className="flex items-center border-r border-[var(--border-color)] bg-[var(--hover-bg)] px-3 text-sm font-bold text-[var(--text-secondary)]">
                $
              </span>
              <input
                id="desmos_balance_Start"
                inputMode="numeric"
                autoComplete="off"
                value={balanceDisplay}
                onFocus={() =>
                  setBalanceDraft(draftInputs.balance_Start ? String(draftInputs.balance_Start) : "")
                }
                onBlur={() => setBalanceDraft(null)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^\d]/g, "");
                  setBalanceDraft(digits);
                  handleFieldChange("balance_Start", digits ? Number(digits) : 0);
                }}
                className="w-full border-0 bg-transparent px-3 py-2 text-sm font-bold tabular-nums text-[var(--text-primary)] outline-none focus:ring-0"
              />
            </div>
            {errors.balance_Start && (
              <p className="mt-1 text-xs text-rose-500">{errors.balance_Start}</p>
            )}
          </div>

          {/* Annual Growth Rate */}
          <div>
            <FieldLabel htmlFor="desmos_growth_Rate">Annual Growth Rate</FieldLabel>
            <div className="flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--input-bg)] focus-within:border-purple-400 focus-within:ring-2 focus-within:ring-purple-400/20">
              <input
                id="desmos_growth_Rate"
                type="number"
                step="0.5"
                min={-20}
                max={30}
                value={draftInputs.growth_Rate}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (!Number.isNaN(parsed)) handleFieldChange("growth_Rate", parsed);
                }}
                className="w-full border-0 bg-transparent px-3 py-2 text-sm font-bold tabular-nums text-[var(--text-primary)] outline-none focus:ring-0"
              />
              <span className="flex items-center border-l border-[var(--border-color)] bg-[var(--hover-bg)] px-3 text-sm font-bold text-[var(--text-secondary)]">
                %
              </span>
            </div>
            {errors.growth_Rate && (
              <p className="mt-1 text-xs text-rose-500">{errors.growth_Rate}</p>
            )}
          </div>

          {/* Tax Rate */}
          <div>
            <FieldLabel htmlFor="desmos_tax_Rate">Tax Rate</FieldLabel>
            <div className="flex overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--input-bg)] focus-within:border-purple-400 focus-within:ring-2 focus-within:ring-purple-400/20">
              <input
                id="desmos_tax_Rate"
                type="number"
                step="1"
                min={0}
                max={60}
                value={draftInputs.tax_Rate}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (!Number.isNaN(parsed)) handleFieldChange("tax_Rate", parsed);
                }}
                className="w-full border-0 bg-transparent px-3 py-2 text-sm font-bold tabular-nums text-[var(--text-primary)] outline-none focus:ring-0"
              />
              <span className="flex items-center border-l border-[var(--border-color)] bg-[var(--hover-bg)] px-3 text-sm font-bold text-[var(--text-secondary)]">
                %
              </span>
            </div>
            {errors.tax_Rate && (
              <p className="mt-1 text-xs text-rose-500">{errors.tax_Rate}</p>
            )}
          </div>

          {/* Birth Year */}
          <div className={scenario.usesBeneficiary ? "grid grid-cols-2 gap-2.5" : ""}>
            <div>
              <FieldLabel htmlFor="desmos_year_Birth_Owner">Birth Year</FieldLabel>
              <input
                id="desmos_year_Birth_Owner"
                type="number"
                min={1900}
                max={THIS_YEAR}
                step={1}
                value={draftInputs.year_Birth_Owner}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) handleFieldChange("year_Birth_Owner", parsed);
                }}
                className={`${inputClass(errors.year_Birth_Owner)} py-2 font-bold tabular-nums`}
              />
            </div>

            {scenario.usesBeneficiary && (
              <div>
                <FieldLabel htmlFor="desmos_year_Birth_Beny">
                  {draftInputs.scenario === "LIVING_JOINT" ? "Spouse Born" : "Beneficiary Born"}
                </FieldLabel>
                <input
                  id="desmos_year_Birth_Beny"
                  type="number"
                  min={1900}
                  max={THIS_YEAR}
                  step={1}
                  value={draftInputs.year_Birth_Beny}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) handleFieldChange("year_Birth_Beny", parsed);
                  }}
                  className={`${inputClass(errors.year_Birth_Beny)} py-2 font-bold tabular-nums`}
                />
              </div>
            )}
          </div>

          {/* Owner Date of Death (only for inherited scenarios) */}
          {inherited && (
            <div>
              <FieldLabel htmlFor="date_Death_Owner">Owner Date of Death</FieldLabel>
              <input
                id="date_Death_Owner"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={draftInputs.date_Death_Owner}
                onChange={(e) => handleFieldChange("date_Death_Owner", e.target.value)}
                className={`${inputClass(errors.date_Death_Owner)} py-2 font-semibold`}
              />
            </div>
          )}

          {/* Scenario */}
          <div>
            <FieldLabel htmlFor="desmos_scenario">Scenario</FieldLabel>
            <select
              id="desmos_scenario"
              value={draftInputs.scenario}
              onChange={(e) => handleFieldChange("scenario", e.target.value)}
              className={`${inputClass()} py-2 font-semibold`}
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          {/* Plan */}
          <div>
            <FieldLabel htmlFor="desmos_plan">Plan</FieldLabel>
            <select
              id="desmos_plan"
              value={draftInputs.plan}
              onChange={(e) => handleFieldChange("plan", e.target.value)}
              className={`${inputClass()} py-2 font-semibold`}
            >
              {PLAN_TYPES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Calculate RMD Button */}
          <button
            type="submit"
            disabled={loading}
            className="
              flex
              w-full
              items-center
              justify-center
              gap-2
              rounded-xl
              bg-gradient-to-r
              from-purple-600
              to-indigo-600
              px-4
              py-2.5
              text-sm
              font-bold
              text-white
              shadow-[0_6px_18px_rgba(124,58,237,0.3)]
              hover:from-purple-500
              hover:to-indigo-500
              disabled:opacity-60
            "
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            {loading ? "Calculating…" : "Calculate RMD"}
          </button>
        </form>
      </aside>

      <CalculationResultsCard
        insights={insights}
        loading={loading}
        error={error}
        hasResult={hasResult}
        hasActivated={hasActivated}
        isDirty={isDirty}
      />
    </div>
  );
};

// =====================================================
// MAIN DESMOS GRAPHS WORKSPACE (SINGLE ACTIVE 2D / 3D)
// =====================================================

const DesmosLayout = () => {
  const { inputs, setInputs, result, loading, calculating, error } = useRmd();
  const graphPanelRef = useRef(null);

  // Local draft inputs so editing fields NEVER auto-updates results or Desmos
  // until the user explicitly clicks "Calculate RMD".
  const [draftInputs, setDraftInputs] = useState(inputs);
  const [submittedInputs, setSubmittedInputs] = useState(null);

  const [dimension, setDimension] = useState("2d"); // "2d" | "3d"
  const [mode, setMode] = useState("financial"); // "financial" | "math"
  const [mathSubMode, setMathSubMode] = useState("equations"); // "equations" | "explorer"
  const [inputsOpen, setInputsOpen] = useState(true);

  const [selectedMath2d, setSelectedMath2d] = useState(() => MATH_PRESETS_2D.map((p) => p.id));
  const [selectedMath3d, setSelectedMath3d] = useState(() => MATH_PRESETS_3D.map((p) => p.id));
  const [mathRevision, setMathRevision] = useState(0);
  const [explorerRevision, setExplorerRevision] = useState(0);

  const [activeView2d, setActiveView2d] = useState("overview");
  const [visibleSeries2d, setVisibleSeries2d] = useState(FINANCIAL_VIEW_PRESETS_2D[0].series);
  const [fitNonce, setFitNonce] = useState(0);
  const [selectedRowIndex, setSelectedRowIndex] = useState(0);

  const hasActivatedFinancial = submittedInputs !== null;
  const submittedMatchesContext =
    hasActivatedFinancial && JSON.stringify(submittedInputs) === JSON.stringify(inputs);
  const isWaitingForResult =
    hasActivatedFinancial && (!submittedMatchesContext || calculating || loading);
  const activeResult = hasActivatedFinancial ? result : null;
  const activeInputs = submittedInputs || draftInputs;
  const { warnings } = validateInputs(draftInputs);
  const insights = deriveInsights(activeResult, activeInputs);
  const needsDeathDate = isDeceasedScenario(draftInputs.scenario) && !draftInputs.date_Death_Owner;
  const isDirty =
    hasActivatedFinancial &&
    JSON.stringify(draftInputs) !== JSON.stringify(submittedInputs);

  // Compact fingerprint of actual committed backend projection rows
  const dataFingerprint = useMemo(() => {
    const rows = activeResult?.rows;
    if (!Array.isArray(rows) || rows.length === 0) return "empty";
    const first = rows[0];
    const last = rows[rows.length - 1];
    return [
      rows.length,
      first.year,
      last.year,
      Math.round(activeResult.balanceStart || 0),
      Math.round(activeResult.totalRmd || 0),
      Math.round(activeResult.totalTax || 0),
      Math.round(activeResult.endingBalance || 0),
      Math.round(first.rmd || 0),
      Math.round(last.rmd || 0),
    ].join("|");
  }, [activeResult]);

  // Financial expressions from committed backend result
  const financial2DExpressions = useMemo(
    () => buildFinancial2DExpressions(activeResult, visibleSeries2d),
    [activeResult, visibleSeries2d],
  );

  const financial2DBounds = useMemo(
    () => computeFinancial2DBounds(activeResult, visibleSeries2d),
    [activeResult, visibleSeries2d],
  );

  const financial3D = useMemo(
    () => buildFinancial3DExpressions(activeResult, visibleSeries2d),
    [activeResult, visibleSeries2d],
  );

  const financialRows = activeResult?.rows || [];
  const safeSelectedRowIndex = Math.max(
    0,
    Math.min(Math.max(financialRows.length - 1, 0), selectedRowIndex),
  );

  const overlayExpressions = useMemo(() => {
    if (mode !== "financial" || !hasActivatedFinancial || financialRows.length === 0) {
      return [];
    }
    return buildHighlightExpressions(
      dimension,
      activeResult,
      safeSelectedRowIndex,
      visibleSeries2d,
    );
  }, [
    mode,
    hasActivatedFinancial,
    financialRows.length,
    dimension,
    activeResult,
    safeSelectedRowIndex,
    visibleSeries2d,
  ]);

  const overlaySyncKey =
    mode === "financial" && hasActivatedFinancial && financialRows.length > 0
      ? `hl:${dimension}:${dataFingerprint}:${safeSelectedRowIndex}:${visibleSeries2d.join(",")}`
      : `hl-empty:${dimension}`;

  // Mathematical Graphing expressions
  const selectedMathIds = dimension === "3d" ? selectedMath3d : selectedMath2d;
  const mathExpressions = useMemo(
    () => buildMathExpressions(dimension, selectedMathIds),
    [dimension, selectedMathIds],
  );

  // RMD Formula Explorer expressions (seeded when entering/resetting)
  const explorerExpressions = useMemo(
    () => buildRmdFormulaExplorerExpressions(dimension, inputs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dimension, explorerRevision],
  );

  const explorerBounds2d = useMemo(
    () => computeFormulaExplorer2DBounds(inputs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [explorerRevision],
  );

  const activeExpressions =
    mode === "math"
      ? mathSubMode === "explorer"
        ? explorerExpressions
        : mathExpressions
      : !hasActivatedFinancial
        ? []
        : dimension === "3d"
          ? financial3D.expressions
          : financial2DExpressions;

  const expressionSyncKey =
    mode === "math"
      ? mathSubMode === "explorer"
        ? `explorer:${dimension}:${explorerRevision}`
        : `math:${dimension}:${mathRevision}:${selectedMathIds.join(",")}`
      : !hasActivatedFinancial
        ? `financial-empty:${dimension}`
        : `financial:${dimension}:${dataFingerprint}:${visibleSeries2d.join(",")}`;

  const clearSyncKey =
    mode === "math" ? `math:${mathSubMode}:${dimension}` : `financial:${dimension}`;

  const axisLabels = useMemo(() => {
    if (mode === "financial") {
      if (dimension === "3d") {
        const info = financial3D.scaleInfo;
        return {
          x: info ? `Year (${info.startYear}–${info.endYear})` : "Year",
          y: "Series Lanes",
          z: "Scaled Value ($)",
        };
      }
      return { x: "Projection Year", y: getFinancial2DYAxisLabel(activeView2d) };
    }
    if (mode === "math" && mathSubMode === "explorer") {
      if (dimension === "3d") {
        return { x: "Year Offset", y: "Account Balance", z: "Annual RMD" };
      }
      return { x: "Projection Year", y: "USD ($)" };
    }
    return null;
  }, [mode, dimension, mathSubMode, activeView2d, financial3D.scaleInfo]);

  const mathBounds2d =
    dimension === "2d"
      ? mode === "math"
        ? mathSubMode === "explorer"
          ? explorerBounds2d
          : DEFAULT_MATH_BOUNDS_2D
        : hasActivatedFinancial
          ? financial2DBounds
          : DEFAULT_MATH_BOUNDS_2D
      : null;

  const boundsSyncKey2d =
    dimension === "2d"
      ? mode === "math"
        ? mathSubMode === "explorer"
          ? `explorer-bounds:${explorerRevision}:${fitNonce}`
          : `math-bounds:${mathRevision}`
        : hasActivatedFinancial
          ? `fin-bounds:${dataFingerprint}:${activeView2d}:${fitNonce}`
          : "fin-empty-bounds"
      : "3d";

  const handleToggleMathPreset = (id) => {
    const setter = dimension === "3d" ? setSelectedMath3d : setSelectedMath2d;
    setter((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    setMathRevision((r) => r + 1);
  };

  const handleResetMathPresets = () => {
    if (dimension === "3d") {
      setSelectedMath3d(MATH_PRESETS_3D.map((p) => p.id));
    } else {
      setSelectedMath2d(MATH_PRESETS_2D.map((p) => p.id));
    }
    setMathRevision((r) => r + 1);
  };

  const handleSelectView2d = (view) => {
    setActiveView2d(view.id);
    setVisibleSeries2d(view.series);
    setFitNonce((n) => n + 1);
  };

  const handleToggleSeries2d = (id) => {
    setActiveView2d("custom");
    setVisibleSeries2d((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((s) => s !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const focusDeathDate = () => {
    setInputsOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById("date_Death_Owner");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
    });
  };

  const handleDraftChange = (name, value) => {
    setDraftInputs((prev) => ({ ...prev, [name]: value }));
  };

  const handleCalculateClick = () => {
    if (needsDeathDate) {
      focusDeathDate();
      return;
    }

    setSubmittedInputs(draftInputs);
    if (JSON.stringify(draftInputs) !== JSON.stringify(inputs)) {
      setInputs(draftInputs);
    }
    setFitNonce((n) => n + 1);
    graphPanelRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  const showInputsSidebar = mode === "financial";
  const hasFinancialResult = Boolean(activeResult && !needsDeathDate);

  const panelTitle =
    mode === "math"
      ? mathSubMode === "explorer"
        ? `Desmos ${dimension.toUpperCase()} Interactive RMD Formula Explorer`
        : `${dimension.toUpperCase()} Mathematical Graphing`
      : dimension === "3d"
        ? "3D Financial Graphs"
        : "2D Financial Graphs";

  const panelSubtitle =
    mode === "math"
      ? mathSubMode === "explorer"
        ? "Live Desmos sliders & IRS Table III formulas seeded from your current plan"
        : dimension === "3d"
          ? "Rotate, zoom, and edit 3D surfaces directly in Desmos"
          : "Enter, edit, zoom, and pan 2D equations directly in Desmos"
      : dimension === "3d"
        ? "Year vs Parallel Financial Series Lanes vs Value"
        : "Year vs Balance, RMD, Tax and Growth";

  return (
    <div
      className={`
        grid
        items-start
        gap-4
        xl:gap-5
        lg:transition-[grid-template-columns,column-gap]
        lg:duration-500
        lg:ease-[cubic-bezier(0.22,1,0.36,1)]
        motion-reduce:transition-none
        ${
          showInputsSidebar && inputsOpen
            ? "lg:grid-cols-[290px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)]"
            : "lg:grid-cols-[0px_minmax(0,1fr)] lg:!gap-x-0"
        }
      `}
    >
      {/* LEFT COLUMN: RMD PARAMETERS + CALCULATION RESULTS */}
      <div
        inert={!showInputsSidebar || !inputsOpen}
        className={`
          min-w-0
          lg:self-stretch
          lg:overflow-clip
          lg:[overflow-clip-margin:24px]
          transition-[opacity,transform]
          duration-500
          ease-[cubic-bezier(0.22,1,0.36,1)]
          motion-reduce:transition-none
          ${
            showInputsSidebar && inputsOpen
              ? "opacity-100"
              : "hidden lg:block lg:pointer-events-none lg:-translate-x-6 lg:opacity-0"
          }
        `}
      >
        {showInputsSidebar && (
          <DesmosSidebar
            draftInputs={draftInputs}
            onDraftChange={handleDraftChange}
            onCollapse={() => setInputsOpen(false)}
            onCalculate={handleCalculateClick}
            insights={insights}
            loading={isWaitingForResult}
            error={error}
            hasResult={hasFinancialResult}
            hasActivated={hasActivatedFinancial}
            isDirty={isDirty}
          />
        )}
      </div>

      {/* RIGHT WORKSPACE */}
      <div className="min-w-0 space-y-4">
        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {showInputsSidebar && !inputsOpen && (
              <button
                type="button"
                onClick={() => setInputsOpen(true)}
                className="
                  rmd-fade-in
                  flex
                  items-center
                  gap-2
                  rounded-xl
                  border
                  border-[var(--border-color)]
                  bg-[var(--bg-secondary)]
                  px-3
                  py-2
                  text-sm
                  font-semibold
                  text-[var(--text-primary)]
                  hover:bg-[var(--hover-bg)]
                  print:hidden
                "
              >
                <PanelLeftOpen size={16} />
                Inputs
              </button>
            )}

            <div className="min-w-0 max-w-3xl">
              <h1 className="text-xl leading-tight font-black tracking-tight text-[var(--text-primary)] xl:text-2xl">
                Desmos Graphs
              </h1>
              <p className="mt-0.5 text-sm font-semibold text-purple-600 dark:text-purple-400">
                Interactive Mathematical &amp; Financial Analysis
              </p>
            </div>
          </div>
        </div>

        {/* CONTROLS: MODE, 2D/3D SWITCH, METRICS / SERIES / 3D AXES */}
        <DesmosControls
          dimension={dimension}
          onDimensionChange={setDimension}
          mode={mode}
          onModeChange={setMode}
          mathSubMode={mathSubMode}
          onMathSubModeChange={(sub) => {
            setMathSubMode(sub);
            if (sub === "explorer") setExplorerRevision((r) => r + 1);
          }}
          selectedMathIds={selectedMathIds}
          onToggleMathPreset={handleToggleMathPreset}
          onResetMathPresets={handleResetMathPresets}
          onResetExplorer={() => setExplorerRevision((r) => r + 1)}
          activeView2d={activeView2d}
          onSelectView2d={handleSelectView2d}
          visibleSeries2d={visibleSeries2d}
          onToggleSeries2d={handleToggleSeries2d}
          onFitToData={() => setFitNonce((n) => n + 1)}
          scaleInfo3d={hasActivatedFinancial ? financial3D.scaleInfo : null}
        />

        {/* NOTICES IN FINANCIAL MODE */}
        {mode === "financial" && <NoticeList warnings={warnings} error={error} />}

        {/* SELECTED DESMOS CALCULATOR (ONLY 2D OR 3D VISIBLE) */}
        <div ref={graphPanelRef} className="scroll-mt-[5rem]">
        {mode === "financial" && needsDeathDate ? (
          <NeedsDeathDate onFix={focusDeathDate} />
        ) : (
          <Panel
            icon={dimension === "3d" ? Box : LineChart}
            title={panelTitle}
            subtitle={panelSubtitle}
            padded={false}
          >
            <div className="px-4 pb-4">
              <ErrorBoundary>
                {dimension === "3d" ? (
                  <DesmosCalculator3D
                    expressions={activeExpressions}
                    expressionSyncKey={expressionSyncKey}
                    overlayExpressions={overlayExpressions}
                    overlaySyncKey={overlaySyncKey}
                    clearSyncKey={clearSyncKey}
                    axisLabels={axisLabels}
                    className="h-[540px] sm:h-[600px] lg:h-[660px]"
                  />
                ) : (
                  <DesmosCalculator2D
                    expressions={activeExpressions}
                    expressionSyncKey={expressionSyncKey}
                    overlayExpressions={overlayExpressions}
                    overlaySyncKey={overlaySyncKey}
                    clearSyncKey={clearSyncKey}
                    mathBounds={mathBounds2d}
                    boundsSyncKey={boundsSyncKey2d}
                    axisLabels={axisLabels}
                    className="h-[540px] sm:h-[600px] lg:h-[660px]"
                  />
                )}
              </ErrorBoundary>

              {mode === "financial" && hasActivatedFinancial && financialRows.length > 0 && (
                <YearInspectorBar
                  rows={financialRows}
                  index={safeSelectedRowIndex}
                  onChange={setSelectedRowIndex}
                />
              )}
            </div>
          </Panel>
        )}
        </div>
      </div>
    </div>
  );
};

export default DesmosLayout;
