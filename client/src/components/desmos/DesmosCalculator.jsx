import { useEffect, useRef, useState, useCallback } from "react";
import { AlertTriangle, ExternalLink, KeyRound, RefreshCw } from "lucide-react";

import { useThemeContext } from "../../context/ThemeContext";
import { loadDesmosApi } from "../../utils/desmosLoader";

const StatusMessage = ({ icon: Icon, iconTone, title, description, action, extra }) => (
  <div
    className="
      flex
      h-full
      min-h-[420px]
      w-full
      flex-col
      items-center
      justify-center
      gap-4
      p-6
      text-center
    "
  >
    <div
      className={`
        flex
        h-14
        w-14
        items-center
        justify-center
        rounded-2xl
        border
        ${iconTone}
      `}
    >
      <Icon size={26} />
    </div>

    <div className="max-w-lg space-y-2">
      <h3 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {extra}
    </div>

    {action}
  </div>
);

/**
 * Reusable official Desmos calculator component supporting both:
 * - dimension="2d" -> Desmos.GraphingCalculator(element, options)
 * - dimension="3d" -> Desmos.Calculator3D(element, options)
 *
 * Lifecycle guarantees:
 * - Loads the official Desmos v1.12 script once asynchronously.
 * - Instantiates the calculator once per mount/dimension.
 * - Updates expressions, settings, and theme in place without recreating the instance.
 * - Calls calculator.destroy() on unmount to clean up listeners and DOM state.
 */
export const DesmosCalculator = ({
  dimension = "2d",
  expressions = [],
  expressionSyncKey,
  overlayExpressions = [],
  overlaySyncKey,
  clearSyncKey,
  mathBounds = null,
  boundsSyncKey,
  axisLabels = null,
  onReady,
  className = "",
}) => {
  const { mode } = useThemeContext();
  const isDark = mode === "dark";

  const containerRef = useRef(null);
  const calculatorRef = useRef(null);
  const managedIdsRef = useRef(new Set());
  const overlayIdsRef = useRef(new Set());
  const lastClearSyncKeyRef = useRef(clearSyncKey);
  const latestThemeRef = useRef(isDark);
  const latestOnReadyRef = useRef(onReady);

  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"
  const [errorInfo, setErrorInfo] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    latestThemeRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    latestOnReadyRef.current = onReady;
  }, [onReady]);

  const applyExpressions = useCallback((calc, nextExpressions, clearAll = false) => {
    if (!calc || !Array.isArray(nextExpressions)) return;

    const nextIds = new Set(nextExpressions.map((e) => e.id).filter(Boolean));

    if (clearAll && typeof calc.getExpressions === "function" && typeof calc.removeExpressions === "function") {
      const existing = calc.getExpressions();
      if (Array.isArray(existing) && existing.length > 0) {
        calc.removeExpressions(existing.map((e) => ({ id: e.id })));
      }
      managedIdsRef.current.clear();
      overlayIdsRef.current.clear();
    } else {
      const toRemove = [...managedIdsRef.current]
        .filter((id) => !nextIds.has(id))
        .map((id) => ({ id }));

      if (toRemove.length > 0 && typeof calc.removeExpressions === "function") {
        calc.removeExpressions(toRemove);
      }
    }

    if (nextExpressions.length > 0) {
      if (typeof calc.setExpressions === "function") {
        calc.setExpressions(nextExpressions);
      } else if (typeof calc.setExpression === "function") {
        nextExpressions.forEach((expr) => calc.setExpression(expr));
      }
    }

    managedIdsRef.current = nextIds;
  }, []);

  const handleRetry = () => {
    setErrorInfo(null);
    setStatus("loading");
    setRetryCount((c) => c + 1);
  };

  // 1. Load Desmos script & initialize calculator ONCE per dimension/mount
  useEffect(() => {
    let cancelled = false;
    let resizeObserver = null;
    const managedIds = managedIdsRef.current;
    const overlayIds = overlayIdsRef.current;

    const init = async () => {
      setStatus("loading");
      setErrorInfo(null);

      try {
        const Desmos = await loadDesmosApi();
        if (cancelled || !containerRef.current) return;

        const is3d = dimension === "3d";
        const constructorFn = is3d ? Desmos.Calculator3D : Desmos.GraphingCalculator;

        if (typeof constructorFn !== "function") {
          setStatus("error");
          setErrorInfo({
            code: is3d ? "UNAVAILABLE_3D" : "UNAVAILABLE_2D",
            message: is3d
              ? "Desmos.Calculator3D is not available with the loaded API script/key. Desmos 3D requires an API plan that includes Full Integration / 3D access."
              : "Desmos.GraphingCalculator is not available on the loaded Desmos API object.",
          });
          return;
        }

        const options = {
          autosize: true,
          expressions: true,
          settingsMenu: true,
          invertedColors: latestThemeRef.current,
          ...(is3d ? {} : { zoomButtons: true }),
        };

        const calc = constructorFn(containerRef.current, options);
        calculatorRef.current = calc;
        managedIds.clear();

        if (typeof ResizeObserver !== "undefined" && containerRef.current) {
          resizeObserver = new ResizeObserver(() => {
            if (typeof calculatorRef.current?.resize === "function") {
              calculatorRef.current.resize();
            }
          });
          resizeObserver.observe(containerRef.current);
        }

        setStatus("ready");
        latestOnReadyRef.current?.(calc);
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorInfo({
          code: err?.code || "LOAD_FAILED",
          message: err?.message || "Failed to load the official Desmos calculator.",
        });
      }
    };

    init();

    return () => {
      cancelled = true;
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (calculatorRef.current) {
        if (typeof calculatorRef.current.destroy === "function") {
          calculatorRef.current.destroy();
        }
        calculatorRef.current = null;
      }
      managedIds.clear();
      overlayIds.clear();
    };
  }, [dimension, retryCount]);

  // 2. Sync dark/light theme in place without recreating calculator
  useEffect(() => {
    const calc = calculatorRef.current;
    if (status !== "ready" || !calc || typeof calc.updateSettings !== "function") return;
    calc.updateSettings({ invertedColors: isDark });
  }, [isDark, status]);

  // 3. Sync axis labels in place (2D and 3D)
  useEffect(() => {
    const calc = calculatorRef.current;
    if (status !== "ready" || !calc || typeof calc.updateSettings !== "function") {
      return;
    }
    if (dimension === "3d") {
      if (axisLabels) {
        calc.updateSettings({
          xAxisLabel: axisLabels.x || "",
          yAxisLabel: axisLabels.y || "",
          zAxisLabel: axisLabels.z || "",
        });
      } else {
        calc.updateSettings({
          xAxisLabel: "",
          yAxisLabel: "",
          zAxisLabel: "",
        });
      }
      return;
    }

    if (axisLabels) {
      calc.updateSettings({
        xAxisLabel: axisLabels.x || "",
        yAxisLabel: axisLabels.y || "",
      });
    } else {
      calc.updateSettings({
        xAxisLabel: "",
        yAxisLabel: "",
      });
    }
  }, [axisLabels, dimension, status]);

  // 4. Sync expressions in place when sync key changes (no calculator recreation)
  useEffect(() => {
    const calc = calculatorRef.current;
    if (status !== "ready" || !calc) return;
    const clearAll =
      clearSyncKey !== undefined && lastClearSyncKeyRef.current !== clearSyncKey;
    lastClearSyncKeyRef.current = clearSyncKey;
    applyExpressions(calc, expressions, clearAll);
    // Intentionally keyed by expressionSyncKey + clearSyncKey + status + dimension so user edits
    // inside the native Desmos expression list aren't overwritten on unrelated renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expressionSyncKey, clearSyncKey, status, dimension, applyExpressions]);

  // 4b. Lightweight overlay sync (highlight marker dot & year guide line)
  // so scrubbing the year slider never resends the full projection table.
  useEffect(() => {
    const calc = calculatorRef.current;
    if (status !== "ready" || !calc) return;

    const nextIds = new Set(overlayExpressions.map((e) => e.id).filter(Boolean));
    const toRemove = [...overlayIdsRef.current]
      .filter((id) => !nextIds.has(id))
      .map((id) => ({ id }));

    if (toRemove.length > 0 && typeof calc.removeExpressions === "function") {
      calc.removeExpressions(toRemove);
    }

    if (overlayExpressions.length > 0) {
      if (typeof calc.setExpressions === "function") {
        calc.setExpressions(overlayExpressions);
      } else if (typeof calc.setExpression === "function") {
        overlayExpressions.forEach((expr) => calc.setExpression(expr));
      }
    }

    overlayIdsRef.current = nextIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlaySyncKey, clearSyncKey, status, dimension]);

  // 5. Sync 2D viewport bounds when explicitly requested via boundsSyncKey
  useEffect(() => {
    const calc = calculatorRef.current;
    if (
      status !== "ready" ||
      dimension !== "2d" ||
      !calc ||
      !mathBounds ||
      typeof calc.setMathBounds !== "function"
    ) {
      return;
    }
    calc.setMathBounds(mathBounds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boundsSyncKey, status, dimension]);

  return (
    <div
      className={`
        relative
        w-full
        overflow-hidden
        rounded-2xl
        border
        border-[var(--border-color)]
        bg-[var(--card-bg)]
        h-[520px]
        sm:h-[600px]
        lg:h-[660px]
        ${className}
      `}
      data-testid={`desmos-container-${dimension}`}
    >
      {/* Keep container mounted so Desmos attaches cleanly once loaded */}
      <div
        ref={containerRef}
        className={`h-full w-full ${status === "ready" ? "opacity-100" : "opacity-0"} transition-opacity duration-200`}
        aria-label={`Desmos ${dimension.toUpperCase()} Graphing Calculator`}
      />

      {/* Loading overlay */}
      {status === "loading" && (
        <div
          role="status"
          aria-live="polite"
          className="
            absolute
            inset-0
            flex
            flex-col
            items-center
            justify-center
            gap-3
            bg-[var(--card-bg)]
            p-6
            text-center
          "
        >
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-purple-500/20 border-t-purple-500" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Loading Desmos {dimension.toUpperCase()} Calculator…
          </p>
          <p className="max-w-sm text-xs text-[var(--text-secondary)]">
            Connecting to the official Desmos API (v1.12).
          </p>
        </div>
      )}

      {/* Error / Missing API key overlay */}
      {status === "error" && errorInfo && (
        <div className="absolute inset-0 bg-[var(--card-bg)]">
          {errorInfo.code === "MISSING_API_KEY" ? (
            <StatusMessage
              icon={KeyRound}
              iconTone="border-amber-400/40 bg-amber-500/10 text-amber-500"
              title="Desmos API Key Required"
              description="Configure VITE_DESMOS_API_KEY in client/.env (and your deployment environment variables) to enable the official Desmos 2D and 3D calculators. Never commit private keys to source control."
              extra={
                <div className="mt-3 rounded-xl border border-[var(--border-color)] bg-[var(--hover-bg)] px-4 py-2.5 text-left font-mono text-xs text-[var(--text-primary)]">
                  VITE_DESMOS_API_KEY=your_desmos_api_key
                </div>
              }
              action={
                <a
                  href="https://www.desmos.com/my-api"
                  target="_blank"
                  rel="noreferrer"
                  className="
                    inline-flex
                    items-center
                    gap-2
                    rounded-xl
                    bg-gradient-to-r
                    from-purple-500
                    to-indigo-600
                    px-4
                    py-2.5
                    text-sm
                    font-semibold
                    text-white
                    shadow-[0_4px_14px_rgba(124,58,237,0.35)]
                  "
                >
                  Get a Desmos API Key
                  <ExternalLink size={15} />
                </a>
              }
            />
          ) : (
            <StatusMessage
              icon={AlertTriangle}
              iconTone="border-rose-400/40 bg-rose-500/10 text-rose-500"
              title={
                errorInfo.code === "UNAVAILABLE_3D"
                  ? "Desmos 3D Not Available"
                  : "Could Not Load Desmos"
              }
              description={errorInfo.message}
              action={
                errorInfo.code === "UNAVAILABLE_3D" ? (
                  <a
                    href="https://www.desmos.com/api/v1.12/docs/3d.html"
                    target="_blank"
                    rel="noreferrer"
                    className="
                      inline-flex
                      items-center
                      gap-2
                      rounded-xl
                      border
                      border-[var(--border-color)]
                      bg-[var(--bg-secondary)]
                      px-4
                      py-2
                      text-sm
                      font-semibold
                      text-[var(--text-primary)]
                      hover:bg-[var(--hover-bg)]
                    "
                  >
                    View Desmos 3D API Docs
                    <ExternalLink size={15} />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="
                      inline-flex
                      items-center
                      gap-2
                      rounded-xl
                      bg-gradient-to-r
                      from-purple-500
                      to-indigo-600
                      px-4
                      py-2
                      text-sm
                      font-semibold
                      text-white
                      shadow-[0_4px_14px_rgba(124,58,237,0.35)]
                    "
                  >
                    <RefreshCw size={15} />
                    Retry Loading
                  </button>
                )
              }
            />
          )}
        </div>
      )}
    </div>
  );
};

export const DesmosCalculator2D = (props) => <DesmosCalculator dimension="2d" {...props} />;
export const DesmosCalculator3D = (props) => <DesmosCalculator dimension="3d" {...props} />;

export default DesmosCalculator;
