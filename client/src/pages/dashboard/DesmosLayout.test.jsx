import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

import calculateSchedule from "../../../../server/services/rmdCalculator";

import { RmdProvider } from "../../context/RmdContext";
import { RenderModeProvider } from "../../context/RenderModeContext";
import { CustomThemeProvider } from "../../context/ThemeContext";
import Calculator from "../Calculator";
import WorkspaceLayout from "./WorkspaceLayout";
import PlannerLayout from "./PlannerLayout";
import ClassicLayout from "./ClassicLayout";
import DesmosLayout from "./DesmosLayout";
import { resetDesmosLoaderState } from "../../utils/desmosLoader";

// Run the real server calculation engine in-process
vi.mock("../../services/api", () => ({
  calculateRmd: vi.fn(async (inputs) => ({ result: calculateSchedule(inputs) })),
}));

vi.mock("../../components/dashboard/ResultSections", () => ({
  ProjectionSection: () => <div>projection-chart</div>,
  WaterfallSection: () => <div>waterfall-chart</div>,
  TableSection: () => <div>year-table</div>,
  ResultsSkeleton: () => <div>loading</div>,
}));

vi.mock("../../components/AdvancedChart", () => ({ default: () => <div>classic-projection</div> }));
vi.mock("../../components/WaterfallChart", () => ({ default: () => <div>classic-waterfall</div> }));

const createFakeCalculator = () => ({
  setExpression: vi.fn(),
  setExpressions: vi.fn(),
  removeExpressions: vi.fn(),
  getExpressions: vi.fn(() => []),
  updateSettings: vi.fn(),
  setMathBounds: vi.fn(),
  resize: vi.fn(),
  destroy: vi.fn(),
});

const renderAt = (path) =>
  render(
    <CustomThemeProvider>
      <RmdProvider>
        <RenderModeProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/dashboard" element={<Calculator />}>
                <Route index element={<WorkspaceLayout />} />
                <Route path="planner" element={<PlannerLayout />} />
                <Route path="classic" element={<ClassicLayout />} />
                <Route path="desmos" element={<DesmosLayout />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </RenderModeProvider>
      </RmdProvider>
    </CustomThemeProvider>,
  );

describe("Desmos Graphs workspace", () => {
  let calc2dInstances;
  let calc3dInstances;
  let GraphingCalculator;
  let Calculator3D;

  beforeEach(() => {
    resetDesmosLoaderState();
    calc2dInstances = [];
    calc3dInstances = [];

    GraphingCalculator = vi.fn(() => {
      const instance = createFakeCalculator();
      calc2dInstances.push(instance);
      return instance;
    });

    Calculator3D = vi.fn(() => {
      const instance = createFakeCalculator();
      calc3dInstances.push(instance);
      return instance;
    });

    window.Desmos = { GraphingCalculator, Calculator3D };
  });

  afterEach(() => {
    cleanup();
    resetDesmosLoaderState();
    vi.unstubAllEnvs();
    delete window.Desmos;
  });

  it("places Desmos Graphs fourth in the top nav and shows dynamic header metadata & results card", async () => {
    renderAt("/dashboard");

    const nav = screen.getByRole("navigation", { name: "Dashboard layouts" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent.trim())).toEqual([
      "Classic",
      "Workspace",
      "Planner",
      "Desmos Graphs",
    ]);

    fireEvent.click(within(nav).getByRole("link", { name: /Desmos Graphs/ }));

    expect(within(nav).getByRole("link", { name: /Desmos Graphs/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await screen.findByRole("heading", { name: "Desmos Graphs" })).toBeInTheDocument();
    expect(screen.getByText("Interactive Mathematical & Financial Analysis")).toBeInTheDocument();
    expect(screen.queryByText("Official Desmos API v1.12")).not.toBeInTheDocument();
    expect(screen.queryByText("2D & 3D Switching")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "RMD Inputs" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Calculate RMD|Calculating/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Calculation Results" })).toBeInTheDocument();
    expect(screen.getByText("Enter values and click Calculate RMD")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Calculate RMD|Calculating/ }));
    expect(await screen.findByText("Calculation completed successfully!")).toBeInTheDocument();
  });

  it("updates results and Desmos only when Calculate RMD is clicked", async () => {
    renderAt("/dashboard/desmos");

    await waitFor(() => expect(GraphingCalculator).toHaveBeenCalledTimes(1));
    expect(Calculator3D).toHaveBeenCalledTimes(0);
    expect(screen.getByRole("heading", { name: "2D Financial Graphs" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "3D Financial Graphs" })).not.toBeInTheDocument();

    const calc2d = calc2dInstances[0];
    // Starts empty until user clicks Calculate RMD
    expect(calc2d.setExpressions).not.toHaveBeenCalled();
    expect(screen.getByText("Enter values and click Calculate RMD")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Calculate RMD|Calculating/ }));
    await waitFor(() => expect(calc2d.setExpressions).toHaveBeenCalled());

    const findLastBatchWith = (spy, id) =>
      [...spy.mock.calls].reverse().map((c) => c[0]).find((batch) => batch.some((e) => e.id === id));

    const initial2d = findLastBatchWith(calc2d.setExpressions, "rmd-2d-table");
    expect(initial2d).toBeDefined();
    [
      "endBalance",
      "beginBalance",
      "rmd",
      "tax",
      "netRmd",
      "growth",
    ].forEach((seriesId) => {
      expect(initial2d.find((e) => e.id === `rmd-2d-series-${seriesId}`)?.hidden).toBe(false);
    });

    // Toggle individual series chip (Beginning Balance -> hidden)
    fireEvent.click(screen.getByRole("button", { name: "Beginning Balance" }));
    await waitFor(() => {
      const updated = findLastBatchWith(calc2d.setExpressions, "rmd-2d-table");
      expect(updated.find((e) => e.id === "rmd-2d-series-beginBalance")?.hidden).toBe(true);
    });

    // Re-select All Key Series -> all 6 visible again
    fireEvent.click(screen.getByRole("button", { name: "All Key Series" }));
    await waitFor(() => {
      const updated = findLastBatchWith(calc2d.setExpressions, "rmd-2d-table");
      expect(updated.find((e) => e.id === "rmd-2d-series-beginBalance")?.hidden).toBe(false);
    });

    // Editing Tax Rate alone does NOT update Desmos until Calculate RMD is clicked
    const callsBefore = calc2d.setExpressions.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Tax Rate"), { target: { value: "50" } });
    expect(screen.getByText("Inputs changed — click Calculate RMD")).toBeInTheDocument();
    expect(calc2d.setExpressions.mock.calls.length).toBe(callsBefore);

    // Clicking Calculate RMD commits the change and updates Desmos in place
    fireEvent.click(screen.getByRole("button", { name: /Calculate RMD|Calculating/ }));
    await waitFor(() => {
      expect(calc2d.setExpressions.mock.calls.length).toBeGreaterThan(callsBefore);
    });
    expect(await screen.findByText("Calculation completed successfully!")).toBeInTheDocument();
    expect(screen.getByText(/Age 73 \(2026\)/)).toBeInTheDocument();

    // Scrub year inspector slider -> updates readout & pushes highlight marker to Desmos
    fireEvent.change(screen.getByRole("slider", { name: "Inspect projection year" }), {
      target: { value: "10" },
    });
    expect(await screen.findByText(/Age 83 \(2036\)/)).toBeInTheDocument();
    expect(GraphingCalculator).toHaveBeenCalledTimes(1);
    expect(calc2d.destroy).not.toHaveBeenCalled();
  });

  it("updates 2D axis labels for each metric button", async () => {
    renderAt("/dashboard/desmos");

    await waitFor(() => expect(GraphingCalculator).toHaveBeenCalledTimes(1));
    const calc2d = calc2dInstances[0];

    fireEvent.click(screen.getByRole("button", { name: "Balance vs Year" }));
    await waitFor(() => {
      expect(calc2d.updateSettings).toHaveBeenCalledWith({
        xAxisLabel: "Projection Year",
        yAxisLabel: "Account Balance ($)",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "RMD vs Year" }));
    await waitFor(() => {
      expect(calc2d.updateSettings).toHaveBeenCalledWith({
        xAxisLabel: "Projection Year",
        yAxisLabel: "Annual RMD Withdrawal ($)",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Taxes vs Year" }));
    await waitFor(() => {
      expect(calc2d.updateSettings).toHaveBeenCalledWith({
        xAxisLabel: "Projection Year",
        yAxisLabel: "Estimated Taxes ($)",
      });
    });
  });

  it("switches cleanly between 2D and 3D showing only the active graph and dynamic 3D axis ranges", async () => {
    const { unmount } = renderAt("/dashboard/desmos");

    await waitFor(() => expect(GraphingCalculator).toHaveBeenCalledTimes(1));
    const calc2d = calc2dInstances[0];

    fireEvent.click(screen.getByRole("radio", { name: /3D Financial Graphs/ }));

    await waitFor(() => expect(Calculator3D).toHaveBeenCalledTimes(1));
    expect(calc2d.destroy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "3D Financial Graphs" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "2D Financial Graphs" })).not.toBeInTheDocument();
    expect(screen.queryByText("2D Metrics")).not.toBeInTheDocument();
    expect(screen.getByText("3D Metrics")).toBeInTheDocument();
    expect(screen.getByText("3D Series")).toBeInTheDocument();
    expect(screen.getByText("3D Axes")).toBeInTheDocument();
    const calc3d = calc3dInstances[0];
    // Starts empty until user activates
    expect(calc3d.setExpressions).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Calculate RMD|Calculating/ }));

    expect(await screen.findByText(/X: Year \(2026–2074\)/)).toBeInTheDocument();
    expect(screen.getByText(/Y: Series Lanes/)).toBeInTheDocument();
    expect(screen.getByText(/Z: Balance \(/)).toBeInTheDocument();

    const findLast3dBatch = (spy, id) =>
      [...spy.mock.calls].reverse().map((c) => c[0]).find((batch) => batch.some((e) => e.id === id));

    await waitFor(() => {
      const batch = findLast3dBatch(calc3d.setExpressions, "rmd-3d-series-endBalance");
      expect(batch?.find((e) => e.id === "rmd-3d-series-endBalance")?.latex).toBe("(x_1, -3.75, b_1)");
      expect(batch?.find((e) => e.id === "rmd-3d-series-tax")?.hidden).toBe(false);
    });

    // Toggle Taxes in 3D Series -> hides tax curve in Desmos 3D
    fireEvent.click(screen.getByRole("button", { name: "Taxes" }));
    await waitFor(() => {
      const batch = findLast3dBatch(calc3d.setExpressions, "rmd-3d-series-tax");
      expect(batch?.find((e) => e.id === "rmd-3d-series-tax")?.hidden).toBe(true);
    });

    // Click Taxes vs Year metric in 3D -> shows only tax curve
    fireEvent.click(screen.getByRole("button", { name: "Taxes vs Year" }));
    await waitFor(() => {
      const batch = findLast3dBatch(calc3d.setExpressions, "rmd-3d-series-tax");
      expect(batch?.find((e) => e.id === "rmd-3d-series-tax")?.hidden).toBe(false);
      expect(batch?.find((e) => e.id === "rmd-3d-series-endBalance")?.hidden).toBe(true);
      expect(batch?.find((e) => e.id === "rmd-3d-series-rmd")?.hidden).toBe(true);
    });

    // Switch to Mathematical Graphing -> RMD Formula Explorer in 3D
    fireEvent.click(screen.getByRole("radio", { name: /Mathematical Graphing/ }));
    fireEvent.click(screen.getByRole("button", { name: /RMD Formula Explorer/ }));

    await waitFor(() => {
      const batch = calc3d.setExpressions.mock.calls.at(-1)[0];
      expect(batch.some((e) => e.id === "explorer-3d-curve")).toBe(true);
    });

    unmount();
    expect(calc3d.destroy).toHaveBeenCalledTimes(1);
  });

  it("shows a helpful setup message when VITE_DESMOS_API_KEY is missing", async () => {
    delete window.Desmos;
    vi.stubEnv("VITE_DESMOS_API_KEY", "");
    renderAt("/dashboard/desmos");

    expect(await screen.findByText("Desmos API Key Required")).toBeInTheDocument();
    expect(screen.getByText(/VITE_DESMOS_API_KEY=your_desmos_api_key/)).toBeInTheDocument();
  });
});
