import { describe, expect, it } from "vitest";
import { decideSeq, RESUME_COOLDOWN_MS, type SeqState } from "../src/utils/log-seq";

const base = (patch: Partial<SeqState> = {}): SeqState => ({
  lastBoot: "boot-a",
  lastSeq: 10,
  resumeInFlight: false,
  resumeCooldownUntil: 0,
  ...patch,
});

describe("decideSeq", () => {
  it("连续帧直接追加", () => {
    const result = decideSeq({ boot: "boot-a", seq: 11 }, base(), 1_000, true);
    expect(result.kind).toBe("append");
    expect(result.state.lastSeq).toBe(11);
  });

  it("重复或过期帧直接跳过且不动断点", () => {
    const result = decideSeq({ boot: "boot-a", seq: 8 }, base(), 1_000, true);
    expect(result.kind).toBe("skip");
    expect(result.state.lastSeq).toBe(10);
  });

  it("首次缺口请求续传且不推进断点", () => {
    const result = decideSeq({ boot: "boot-a", seq: 14 }, base(), 1_000, true);
    expect(result.kind).toBe("resume");
    expect(result.state.lastSeq).toBe(10);
    expect(result.state.resumeInFlight).toBe(true);
    expect(result.state.resumeCooldownUntil).toBe(1_000 + RESUME_COOLDOWN_MS);
  });

  it("续传后仍不连续则记录丢失条数并进入冷却", () => {
    const result = decideSeq(
      { boot: "boot-a", seq: 14 },
      base({ resumeInFlight: true }),
      1_000,
      true,
    );
    expect(result.kind).toBe("notice");
    if (result.kind !== "notice") return;
    expect(result.gap).toBe(3);
    expect(result.state.lastSeq).toBe(14);
    expect(result.state.resumeCooldownUntil).toBe(1_000 + RESUME_COOLDOWN_MS);
  });

  it("冷却期内不再重连", () => {
    const result = decideSeq(
      { boot: "boot-a", seq: 20 },
      base({ resumeCooldownUntil: 5_000 }),
      1_000,
      true,
    );
    expect(result.kind).toBe("notice");
  });

  it("后端重启后重置断点且不判缺口", () => {
    const result = decideSeq({ boot: "boot-b", seq: 2 }, base(), 1_000, true);
    expect(result.kind).toBe("append");
    expect(result.state.lastBoot).toBe("boot-b");
    expect(result.state.lastSeq).toBe(2);
  });

  it("无 seq 的帧不改变断点", () => {
    const result = decideSeq({ boot: "boot-a" }, base(), 1_000, true);
    expect(result.kind).toBe("append");
    expect(result.state.lastSeq).toBe(10);
  });
});
