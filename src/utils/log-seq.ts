/** 日志推送序号的连续性判定（纯函数，便于单测）。 */

export interface SeqState {
  lastBoot: string;
  lastSeq: number;
  resumeInFlight: boolean;
  resumeCooldownUntil: number;
}

export interface SeqFrame {
  boot?: string;
  seq?: number;
}

export type SeqDecision =
  | { kind: "append"; state: SeqState }
  | { kind: "skip"; state: SeqState }
  | { kind: "resume"; state: SeqState }
  | { kind: "notice"; state: SeqState; gap: number };

export const RESUME_COOLDOWN_MS = 10_000;

/**
 * 决定当前帧如何落地：
 * - skip：序号不大于断点（重复/回放过期帧），丢弃且不动断点
 * - resume：发现缺口，丢弃该帧并带旧 lastSeq 重连续传
 * - notice：续传也补不回来，落一条丢失提示
 */
export function decideSeq(
  frame: SeqFrame,
  state: SeqState,
  now: number,
  canResume: boolean,
): SeqDecision {
  let next = state;
  let bootReset = false;

  if (typeof frame.boot === "string" && frame.boot) {
    if (frame.boot !== state.lastBoot) {
      next = { ...next, lastBoot: frame.boot, lastSeq: 0 };
      bootReset = true;
    }
  }

  if (typeof frame.seq !== "number" || frame.seq <= 0) {
    return { kind: "append", state: next };
  }

  if (!bootReset && frame.seq <= next.lastSeq) {
    return { kind: "skip", state: next };
  }

  const gap = next.lastSeq > 0 && !bootReset ? frame.seq - next.lastSeq - 1 : 0;

  if (gap > 0) {
    if (!next.resumeInFlight && canResume && now > next.resumeCooldownUntil) {
      return {
        kind: "resume",
        state: {
          ...next,
          resumeInFlight: true,
          resumeCooldownUntil: now + RESUME_COOLDOWN_MS,
        },
      };
    }
    return {
      kind: "notice",
      gap,
      state: {
        ...next,
        lastSeq: frame.seq,
        resumeInFlight: false,
        resumeCooldownUntil: now + RESUME_COOLDOWN_MS,
      },
    };
  }

  return {
    kind: "append",
    state: { ...next, lastSeq: frame.seq, resumeInFlight: false },
  };
}
