// Desmos API v1.12 official script loader.
// Docs: https://www.desmos.com/api/v1.12/docs/index.html
// 3D:   https://www.desmos.com/api/v1.12/docs/3d.html
// Keys: https://www.desmos.com/my-api

export const DESMOS_API_VERSION = "v1.12";
export const DESMOS_SCRIPT_ID = "desmos-api-script";

let loadPromise = null;
let loadedApiKey = null;

export class DesmosLoadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "DesmosLoadError";
    this.code = code;
  }
}

export const getDesmosApiKey = () => {
  const key = import.meta.env?.VITE_DESMOS_API_KEY;
  return typeof key === "string" ? key.trim() : "";
};

export const getDesmosScriptUrl = (apiKey) =>
  `https://www.desmos.com/api/${DESMOS_API_VERSION}/calculator.js?apiKey=${encodeURIComponent(apiKey)}`;

export const hasDesmosConstructor = (dimension) => {
  if (typeof window === "undefined" || !window.Desmos) return false;
  return dimension === "3d"
    ? typeof window.Desmos.Calculator3D === "function"
    : typeof window.Desmos.GraphingCalculator === "function";
};

// Reset cached loader state (used in tests or after transient failures).
export const resetDesmosLoaderState = () => {
  loadPromise = null;
  loadedApiKey = null;
};

/**
 * Safely loads the official Desmos calculator.js script once.
 * Deduplicates concurrent requests and allows retrying after a failed load.
 */
export const loadDesmosApi = (apiKeyOverride, { timeoutMs = 15000 } = {}) => {
  const apiKey =
    apiKeyOverride !== undefined ? String(apiKeyOverride).trim() : getDesmosApiKey();

  if (typeof window !== "undefined" && window.Desmos && typeof window.Desmos.GraphingCalculator === "function") {
    return Promise.resolve(window.Desmos);
  }

  if (!apiKey) {
    return Promise.reject(
      new DesmosLoadError(
        "MISSING_API_KEY",
        "VITE_DESMOS_API_KEY is not configured. Add your Desmos API key to client/.env (and your hosting environment variables) to load the official Desmos calculator.",
      ),
    );
  }

  if (loadPromise && loadedApiKey === apiKey) {
    return loadPromise;
  }

  loadedApiKey = apiKey;
  loadPromise = new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const fail = (err, scriptEl) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (scriptEl && scriptEl.parentNode) {
        scriptEl.parentNode.removeChild(scriptEl);
      }
      loadPromise = null;
      loadedApiKey = null;
      reject(err);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (window.Desmos && typeof window.Desmos.GraphingCalculator === "function") {
        resolve(window.Desmos);
      } else {
        loadPromise = null;
        loadedApiKey = null;
        reject(
          new DesmosLoadError(
            "UNAVAILABLE",
            "Desmos API script loaded, but window.Desmos.GraphingCalculator is unavailable.",
          ),
        );
      }
    };

    let script = document.getElementById(DESMOS_SCRIPT_ID);
    const existingScript = Boolean(script);

    if (!script) {
      script = document.createElement("script");
      script.id = DESMOS_SCRIPT_ID;
      script.src = getDesmosScriptUrl(apiKey);
      script.async = true;
      script.defer = true;
      script.dataset.desmosApi = DESMOS_API_VERSION;
    }

    const onLoad = () => {
      script.dataset.loaded = "true";
      succeed();
    };

    const onError = () => {
      fail(
        new DesmosLoadError(
          "LOAD_FAILED",
          "Unable to load the official Desmos API script. Check your network connection, API key, or content security policy.",
        ),
        script,
      );
    };

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });

    timer = setTimeout(() => {
      fail(
        new DesmosLoadError(
          "TIMEOUT",
          "Timed out while loading the official Desmos API script. Please try again.",
        ),
        script,
      );
    }, timeoutMs);

    if (!existingScript) {
      document.head.appendChild(script);
    } else if (script.dataset.loaded === "true") {
      succeed();
    }
  });

  return loadPromise;
};
