import { describe, it, expect, beforeEach, afterEach } from "vitest";

import {
  DESMOS_SCRIPT_ID,
  getDesmosScriptUrl,
  loadDesmosApi,
  resetDesmosLoaderState,
} from "./desmosLoader";

describe("desmosLoader", () => {
  beforeEach(() => {
    resetDesmosLoaderState();
    delete window.Desmos;
    document.getElementById(DESMOS_SCRIPT_ID)?.remove();
  });

  afterEach(() => {
    resetDesmosLoaderState();
    delete window.Desmos;
    document.getElementById(DESMOS_SCRIPT_ID)?.remove();
  });

  it("builds the official Desmos v1.12 script URL with encoded apiKey", () => {
    expect(getDesmosScriptUrl("abc 123")).toBe(
      "https://www.desmos.com/api/v1.12/calculator.js?apiKey=abc%20123",
    );
  });

  it("rejects with MISSING_API_KEY when no API key is configured", async () => {
    await expect(loadDesmosApi("")).rejects.toMatchObject({
      code: "MISSING_API_KEY",
    });
    expect(document.getElementById(DESMOS_SCRIPT_ID)).toBeNull();
  });

  it("returns window.Desmos immediately if already available", async () => {
    const fakeDesmos = { GraphingCalculator: () => ({}) };
    window.Desmos = fakeDesmos;
    const result = await loadDesmosApi("");
    expect(result).toBe(fakeDesmos);
  });

  it("deduplicates concurrent script loads into a single <script> tag", async () => {
    const p1 = loadDesmosApi("test-key");
    const p2 = loadDesmosApi("test-key");

    const scripts = document.querySelectorAll(`#${DESMOS_SCRIPT_ID}`);
    expect(scripts).toHaveLength(1);

    const fakeDesmos = { GraphingCalculator: () => ({}), Calculator3D: () => ({}) };
    window.Desmos = fakeDesmos;
    scripts[0].dispatchEvent(new Event("load"));

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(fakeDesmos);
    expect(r2).toBe(fakeDesmos);
  });

  it("cleans up the script tag and allows retry after a load error", async () => {
    const firstAttempt = loadDesmosApi("test-key");
    const firstScript = document.getElementById(DESMOS_SCRIPT_ID);
    firstScript.dispatchEvent(new Event("error"));

    await expect(firstAttempt).rejects.toMatchObject({ code: "LOAD_FAILED" });
    expect(document.getElementById(DESMOS_SCRIPT_ID)).toBeNull();

    const secondAttempt = loadDesmosApi("test-key");
    const secondScript = document.getElementById(DESMOS_SCRIPT_ID);
    expect(secondScript).not.toBeNull();

    const fakeDesmos = { GraphingCalculator: () => ({}) };
    window.Desmos = fakeDesmos;
    secondScript.dispatchEvent(new Event("load"));

    await expect(secondAttempt).resolves.toBe(fakeDesmos);
  });
});
