import { ref } from "vue";
import { defineStore } from "pinia";
import { AnsiUp } from "ansi_up";
import { buildWsHandshake } from "@/utils/api";
import { decideSeq, type SeqState } from "@/utils/log-seq";
import logWebSocket from "@/utils/websocket/log-websocket.ts";

export type LogLevel = "info" | "warn" | "error" | "debug";

export interface LogEntry {
  id: number;
  time: string;
  level: LogLevel;
  /** 去除 ANSI 后的纯文本，检索用 */
  text: string;
  /** ansi_up 渲染出的 HTML（自带 HTML 转义），彩色控制台用 */
  html: string;
}

export type ConnectionState = "connected" | "reconnecting" | "offline";

const MAX_LOG_ENTRIES = 1000;
/** 批量冲刷间隔：日志洪峰时把 N 条合并成一次响应式更新，避免逐条触发重渲染 */
const FLUSH_INTERVAL = 150;

const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

let seq = 0;
/** 推送流的 boot/seq 断点状态，重连握手续传用 */
let seqState: SeqState = {
  lastBoot: "",
  lastSeq: 0,
  resumeInFlight: false,
  resumeCooldownUntil: 0,
};
/** 缺口续传由 store 注册：断开重连时握手会带上最新的 lastSeq */
let requestResume: (() => void) | null = null;
/** 每次建连后的首帧标记：首帧缺口不触发续传 */
let awaitingFirstFrame = true;
/** 待插入的缺口提示（parsePayload 是纯函数，由 store 在 append 时落库） */
const pendingNotices: LogEntry[] = [];

function pushNotice(text: string, level: LogLevel = "warn") {
  pendingNotices.push({
    id: seq++,
    time: fallbackTime(),
    level,
    text,
    html: ansiUp.ansi_to_html(text),
  });
}

// 单实例维护跨行的 ANSI 颜色状态（与流式日志的推送顺序一致）
const ansiUp = new AnsiUp();

// loguru 级别名 → 前端四级
const BACKEND_LEVEL_MAP: Record<string, LogLevel> = {
  TRACE: "debug",
  DEBUG: "debug",
  INFO: "info",
  SUCCESS: "info",
  WARNING: "warn",
  ERROR: "error",
  CRITICAL: "error",
};

// 级别名归一化：已知 loguru 级别直接映射，未知级别从文本里猜
export function normalizeLevel(level: string, text: string): LogLevel {
  return BACKEND_LEVEL_MAP[level.toUpperCase()] || detectLevel(text);
}

// 纯文本回退时，级别只能从文本里猜
function detectLevel(text: string): LogLevel {
  if (/\bERROR\b/i.test(text)) return "error";
  if (/\b(WARN|WARNING)\b/i.test(text)) return "warn";
  if (/\bDEBUG\b/i.test(text)) return "debug";
  return "info";
}

function cleanText(raw: string): string {
  return raw.replace(ANSI_PATTERN, "").replace(/\r/g, "").trim();
}

function fallbackTime(): string {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false });
}

/**
 * 解析历史日志文件里的一行纯文本（无 ANSI、无 seq）。
 * 供日志页的历史检索模式复用 store 内的 ANSI/级别解析能力。
 */
export function parsePlainLogLine(text: string, id: number): LogEntry {
  return {
    id,
    time: fallbackTime(),
    level: detectLevel(text),
    text,
    html: ansiUp.ansi_to_html(text),
  };
}

/**
 * 解析推送报文。
 *
 * 优先解析后端 JSON 信封 {seq, time, level, text}（级别准确、可断点续传）；
 * 非信封报文按纯文本回退，级别靠正则猜测。
 */
function parsePayload(raw: string): LogEntry | null {
  try {
    const data = JSON.parse(raw) as {
      boot?: string;
      seq?: number;
      time?: string;
      level?: string;
      text?: string;
    };
    if (typeof data.text === "string") {
      const text = cleanText(data.text);
      if (!text) return null;
      const decision = decideSeq(
        { boot: data.boot, seq: data.seq },
        seqState,
        Date.now(),
        // 刚连上的首帧不再触发续传：服务端已经按 since 回放过，补不回来就是补不回来
        requestResume !== null && !awaitingFirstFrame,
      );
      seqState = decision.state;
      if (decision.kind === "skip") return null;
      if (decision.kind === "resume") {
        // 带旧 lastSeq 重连续传，当前帧由回放补齐
        requestResume?.();
        return null;
      }
      if (typeof data.seq === "number" && data.seq > 0) awaitingFirstFrame = false;
      if (decision.kind === "notice") {
        pushNotice(`有 ${decision.gap} 条日志未收录：服务端只保留最近的日志缓冲`);
      }
      return {
        id: seq++,
        time: data.time || fallbackTime(),
        level:
          (data.level && BACKEND_LEVEL_MAP[data.level.toUpperCase()]) ||
          detectLevel(text),
        text,
        html: ansiUp.ansi_to_html(data.text),
      };
    }
  } catch {
    // 非 JSON → 走纯文本回退
  }

  const text = cleanText(raw);
  if (!text) return null;
  return {
    id: seq++,
    time: fallbackTime(),
    level: detectLevel(text),
    text,
    html: ansiUp.ansi_to_html(raw),
  };
}

/**
 * 日志 store。
 *
 * 日志缓冲放在 store 而不是组件里：离开日志页再回来历史还在，
 * WebSocket 生命周期仍跟随页面（挂载 connect、卸载 close），
 * 与 StatusWebSocket 的约定一致，不会离页后还在后台重连。
 */
export const useLogStore = defineStore("logs", () => {
  const logs = ref<LogEntry[]>([]);
  const connection = ref<ConnectionState>("offline");

  const pending: LogEntry[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    flushTimer = null;
    if (!pending.length) return;
    const list = logs.value;
    list.push(...pending);
    pending.length = 0;
    // 定长截断：超长时一次性 splice 掉头部，避免逐条 O(n) 复制
    if (list.length > MAX_LOG_ENTRIES) {
      list.splice(0, list.length - MAX_LOG_ENTRIES);
    }
  }

  function scheduleFlush() {
    if (!flushTimer) {
      flushTimer = setTimeout(flush, FLUSH_INTERVAL);
    }
  }

  function drainNotices() {
    if (!pendingNotices.length) return;
    pending.push(...pendingNotices.splice(0, pendingNotices.length));
  }

  function append(raw: string) {
    const entry = parsePayload(raw);
    // 缺口续传会丢弃触发帧并重连，此时也可能同时产生一条丢失提示
    drainNotices();
    if (entry) pending.push(entry);
    if (pending.length) scheduleFlush();
  }

  function clear() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pending.length = 0;
    logs.value = [];
  }

  function start() {
    awaitingFirstFrame = true;
    // 缺口续传：断开后立即用最新 lastSeq 重连，握手报文会带上 since
    requestResume = () => {
      logWebSocket.close();
      start();
    };
    logWebSocket.connect(
      (message) => append(message),
      (state) => {
        connection.value = state;
        if (state === "connected") awaitingFirstFrame = true;
      },
      // 握手报文：token + 启动标识 + 断点；boot 与服务端一致才按 since 续传
      () =>
        buildWsHandshake(
          seqState.lastBoot
            ? { boot: seqState.lastBoot, since: seqState.lastSeq }
            : undefined,
        ),
    );
  }

  function stop() {
    requestResume = null;
    seqState = { ...seqState, resumeInFlight: false };
    logWebSocket.close();
    connection.value = "offline";
  }

  return {
    logs,
    connection,
    append,
    clear,
    start,
    stop,
  };
});
