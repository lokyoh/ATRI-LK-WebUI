import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signOut = vi.fn();

vi.mock("@/utils/api", () => ({
  getBaseUrl: () => "http://127.0.0.1:8080",
  signOutAndRedirect: (...args: unknown[]) => signOut(...args),
}));

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];

  url: string;
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: ((error: unknown) => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
  }

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  fireClose(code = 1006, reason = "") {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }
}

const { default: logWebSocket } = await import("../src/utils/websocket/log-websocket");

const lastSocket = () => FakeWebSocket.instances[FakeWebSocket.instances.length - 1]!;

beforeEach(() => {
  FakeWebSocket.instances = [];
  (globalThis as unknown as { WebSocket: typeof FakeWebSocket }).WebSocket = FakeWebSocket;
  vi.useFakeTimers();
  signOut.mockClear();
});

afterEach(() => {
  logWebSocket.close();
  vi.useRealTimers();
});

describe("LogWebSocket", () => {
  it("连接后发握手报文并上报 connected", () => {
    const onState = vi.fn();
    logWebSocket.connect(vi.fn(), onState, () => '{"token":"t"}');

    expect(FakeWebSocket.instances).toHaveLength(1);
    lastSocket().open();

    expect(lastSocket().sent).toEqual(['{"token":"t"}']);
    expect(onState).toHaveBeenCalledWith("connected");
  });

  it("断线后按 1s、2s 指数退避重连", () => {
    logWebSocket.connect(vi.fn(), vi.fn(), () => "{}");
    lastSocket().open();

    lastSocket().fireClose();
    vi.advanceTimersByTime(999);
    expect(FakeWebSocket.instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeWebSocket.instances).toHaveLength(2);

    // 第二次仍失败（没有 open，退避不重置）：2s
    lastSocket().fireClose();
    vi.advanceTimersByTime(1_999);
    expect(FakeWebSocket.instances).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeWebSocket.instances).toHaveLength(3);
  });

  it("连接成功后重置退避", () => {
    logWebSocket.connect(vi.fn(), vi.fn(), () => "{}");
    lastSocket().open();
    lastSocket().fireClose();
    vi.advanceTimersByTime(1_000);
    lastSocket().open();

    lastSocket().fireClose();
    vi.advanceTimersByTime(1_000);
    expect(FakeWebSocket.instances).toHaveLength(3);
  });

  it("握手被拒(1008)时登出且不再重连", () => {
    logWebSocket.connect(vi.fn(), vi.fn(), () => "{}");
    lastSocket().open();
    lastSocket().fireClose(1008, "invalid token");

    expect(signOut).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("有待触发的退避定时器时关闭，不再重连", () => {
    logWebSocket.connect(vi.fn(), vi.fn(), () => "{}");
    lastSocket().open();
    lastSocket().fireClose();
    vi.advanceTimersByTime(500);

    logWebSocket.close();
    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("关闭时解绑回调，之后不会重连", () => {
    logWebSocket.connect(vi.fn(), vi.fn(), () => "{}");
    lastSocket().open();
    const socket = lastSocket();
    logWebSocket.close();

    // close() 必须解绑 onclose/onmessage，否则旧 socket 的收尾事件会串进新连接
    expect(socket.onclose).toBeNull();
    expect(socket.onmessage).toBeNull();

    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});
