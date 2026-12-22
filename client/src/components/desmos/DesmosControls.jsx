import {
  Box,
  FunctionSquare,
  LineChart,
  Maximize2,
  RotateCcw,
  Sigma,
  SlidersHorizontal,
} from "lucide-react";

import { Badge, Chip, Segmented } from "../dashboard/fields";
import { formatCompact } from "../../utils/format";
import {
  FINANCIAL_SERIES_2D,
  FINANCIAL_VIEW_PRESETS_2D,
  MATH_PRESETS_2D,
  MATH_PRESETS_3D,
} from "../../utils/desmosExpressions";

const DesmosControls = ({
  dimension,
  onDimensionChange,
  mode,
  onModeChange,
  mathSubMode,
  onMathSubModeChange,
  selectedMathIds,
  onToggleMathPreset,
  onResetMathPresets,
  onResetExplorer,
  activeView2d,
  onSelectView2d,
  visibleSeries2d,
  onToggleSeries2d,
  onFitToData,
  scaleInfo3d,
}) => {
  const mathCatalog = dimension === "3d" ? MATH_PRESETS_3D : MATH_PRESETS_2D;

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--hover-bg)]/60 p-3 sm:p-4">
      {/* PRIMARY MODE & 2D/3D GRAPH SWITCHERS */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="sm:w-[330px]">
            <Segmented
              ariaLabel="Desmos workspace mode"
              value={mode}
              onChange={onModeChange}
              options={[
                { value: "financial", label: "Financial Projection", icon: Sigma },
                { value: "math", label: "Mathematical Graphing", icon: FunctionSquare },
              ]}
            />
          </div>

          <div className="sm:w-[320px]">
            <Segmented
              ariaLabel="Desmos graph dimension"
              value={dimension}
              onChange={onDimensionChange}
              options={
                mode === "financial"
                  ? [
                      { value: "2d", label: "2D Financial Graphs", icon: LineChart },
                      { value: "3d", label: "3D Financial Graphs", icon: Box },
                    ]
                  : [
                      { value: "2d", label: "2D Graphing", icon: LineChart },
                      { value: "3d", label: "3D Graphing", icon: Box },
                    ]
              }
            />
          </div>
        </div>

        {/* UTILITY ACTION */}
        <div className="flex flex-wrap items-center gap-2">
          {mode === "math" && mathSubMode === "explorer" ? (
            <>
              {dimension === "2d" && (
                <button
                  type="button"
                  onClick={onFitToData}
                  className="
                    inline-flex
                    items-center
                    gap-1.5
                    rounded-xl
                    border
                    border-[var(--border-color)]
                    bg-[var(--bg-secondary)]
                    px-3
                    py-2
                    text-xs
                    font-semibold
                    text-[var(--text-primary)]
                    hover:bg-[var(--hover-bg)]
                  "
                >
                  <Maximize2 size={14} />
                  Fit to Curves
                </button>
              )}
              <button
                type="button"
                onClick={onResetExplorer}
                className="
                  inline-flex
                  items-center
                  gap-1.5
                  rounded-xl
                  border
                  border-[var(--border-color)]
                  bg-[var(--bg-secondary)]
                  px-3
                  py-2
                  text-xs
                  font-semibold
                  text-[var(--text-primary)]
                  hover:bg-[var(--hover-bg)]
                "
              >
                <RotateCcw size={14} />
                Reset Sliders
              </button>
            </>
          ) : mode === "math" ? (
            <button
              type="button"
              onClick={onResetMathPresets}
              className="
                inline-flex
                items-center
                gap-1.5
                rounded-xl
                border
                border-[var(--border-color)]
                bg-[var(--bg-secondary)]
                px-3
                py-2
                text-xs
                font-semibold
                text-[var(--text-primary)]
                hover:bg-[var(--hover-bg)]
              "
            >
              <RotateCcw size={14} />
              Load All Examples
            </button>
          ) : dimension === "2d" ? (
            <button
              type="button"
              onClick={onFitToData}
              className="
                inline-flex
                items-center
                gap-1.5
                rounded-xl
                border
                border-[var(--border-color)]
                bg-[var(--bg-secondary)]
                px-3
                py-2
                text-xs
                font-semibold
                text-[var(--text-primary)]
                hover:bg-[var(--hover-bg)]
              "
            >
              <Maximize2 size={14} />
              Fit to Data
            </button>
          ) : null}
        </div>
      </div>

      {/* CONTEXTUAL TOOLBAR */}
      {mode === "math" ? (
        <div className="space-y-2.5 border-t border-[var(--border-color)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
              Explore
            </span>
            <Chip
              active={mathSubMode === "equations"}
              onClick={() => onMathSubModeChange("equations")}
            >
              Equation Examples
            </Chip>
            <Chip
              active={mathSubMode === "explorer"}
              onClick={() => onMathSubModeChange("explorer")}
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal size={13} />
                RMD Formula Explorer
              </span>
            </Chip>
            <span className="text-xs text-[var(--text-secondary)] lg:ml-auto">
              {mathSubMode === "explorer"
                ? "Drag B₀, g, tᵣ, or a₀ sliders inside Desmos to explore live."
                : "Edit any equation directly in the Desmos expression list."}
            </span>
          </div>

          {mathSubMode === "equations" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                Examples
              </span>
              {mathCatalog.map((preset) => (
                <Chip
                  key={preset.id}
                  active={selectedMathIds.includes(preset.id)}
                  onClick={() => onToggleMathPreset(preset.id)}
                >
                  {preset.label}
                </Chip>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 border-t border-[var(--border-color)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
              {dimension === "3d" ? "3D Metrics" : "2D Metrics"}
            </span>
            {FINANCIAL_VIEW_PRESETS_2D.map((view) => (
              <Chip
                key={view.id}
                active={activeView2d === view.id}
                onClick={() => onSelectView2d(view)}
              >
                {view.label}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
              {dimension === "3d" ? "3D Series" : "2D Series"}
            </span>
            {FINANCIAL_SERIES_2D.map((series) => {
              const active = visibleSeries2d.includes(series.id);
              return (
                <button
                  key={series.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleSeries2d(series.id)}
                  className={`
                    inline-flex
                    items-center
                    gap-1.5
                    rounded-full
                    border
                    px-3
                    py-1
                    text-xs
                    font-semibold
                    hover:transform-none
                    ${
                      active
                        ? "border-purple-400/60 bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-sm"
                        : "border-[var(--border-color)] text-[var(--text-secondary)] opacity-70 hover:opacity-100"
                    }
                  `}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: series.color }}
                  />
                  {series.label}
                </button>
              );
            })}
          </div>

          {dimension === "3d" && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                3D Axes
              </span>
              <Badge tone="slate">
                X: Year
                {scaleInfo3d ? ` (${scaleInfo3d.startYear}–${scaleInfo3d.endYear})` : ""}
              </Badge>
              <Badge tone="purple">
                Y: Series Lanes (6 parallel)
              </Badge>
              <Badge tone="emerald">
                Z: Balance
                {scaleInfo3d
                  ? ` (${formatCompact(scaleInfo3d.minBalance)} – ${formatCompact(scaleInfo3d.maxBalance)}) · Flows (${formatCompact(scaleInfo3d.minWithdrawal)} – ${formatCompact(scaleInfo3d.maxWithdrawal)})`
                  : " / Flow Height"}
              </Badge>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DesmosControls;
