import { afterEach, describe, expect, it, vi } from "vitest";
import { getChartOption, getCssVar } from "../src/utils/template";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getCssVar", () => {
  it("无 DOM 时回退默认颜色", () => {
    expect(getCssVar("--echarts-primary")).toBe("#000000");
  });

  it("有 DOM 时读取 CSS 变量", () => {
    vi.stubGlobal("document", { documentElement: {} });
    vi.stubGlobal("getComputedStyle", () => ({
      getPropertyValue: (name: string) => (name === "--echarts-primary" ? " #ff8800 " : ""),
    }));

    expect(getCssVar("--echarts-primary")).toBe("#ff8800");
    expect(getCssVar("--echarts-unknown")).toBe("#000000");
  });
});

describe("getChartOption", () => {
  it("返回完整的柱状图骨架", () => {
    const option = getChartOption();
    expect(option.tooltip.trigger).toBe("item");
    expect(Array.isArray(option.series)).toBe(true);
    expect(option.series[0]?.type).toBe("bar");
    expect(option.xAxis).toBeTruthy();
    expect(option.yAxis).toBeTruthy();
  });

  it("颜色按 dataIndex 映射到各自的主题变量", () => {
    const variables: Record<string, string> = {
      "--echarts-primary": "#111111",
      "--echarts-primary-light": "#222222",
      "--echarts-secondary": "#333333",
      "--echarts-tertiary": "#444444",
      "--echarts-quaternary": "#555555",
    };
    vi.stubGlobal("document", { documentElement: {} });
    vi.stubGlobal("getComputedStyle", () => ({
      getPropertyValue: (name: string) => variables[name] ?? "",
    }));

    const option = getChartOption();
    const color = option.series[0]!.itemStyle.color as (p: { dataIndex: number }) => string;

    expect([0, 1, 2, 3, 4].map((i) => color({ dataIndex: i }))).toEqual([
      "#111111",
      "#222222",
      "#333333",
      "#444444",
      "#555555",
    ]);
    expect(color({ dataIndex: 5 })).toBe("#111111");
  });

  it("每次返回独立对象，改一次不会污染下一次", () => {
    const first = getChartOption();
    ;(first.series[0] as { barWidth?: string }).barWidth = "10%";
    const second = getChartOption();
    expect((second.series[0] as { barWidth?: string }).barWidth).toBe("65%");
  });
});
