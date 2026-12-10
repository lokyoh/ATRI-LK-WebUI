import { buildWsHandshake, getBaseUrl, signOutAndRedirect } from "@/utils/api";

/**
 * 系统状态 WebSocket。
 *
 * 生命周期由 `stores/main.ts` 统一管理：仪表盘挂载时 start，卸载时 stop，
 * 不再用「断了就无条件重连」的写法 —— 页面已经离开时重连只会留下裸连接。
 */
class StatusWebSocket {
  private ws: WebSocket | null = null;
  private url: string = "";
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private callback: ((event: MessageEvent) => void) | null = null;
  private manualClose = false;
  private retry = 0;

  private static readonly MAX_RETRY_DELAY = 15000;

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send("ping"); // 发送心跳消息
      }
    }, 5000);
  }

  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval); // 停止心跳检测定时器
      this.heartbeatInterval = null;
    }
  }

  private buildUrl() {
    const baseUrl = new URL(getBaseUrl());
    return `${baseUrl.protocol === "https:" ? "wss:" : "ws:"}//${baseUrl.host}/atri/socket/system_status`;
  }

  initWebSocket(callback: (event: MessageEvent) => void) {
    // 重复 init 会留下多个连接与心跳，这里先收掉旧的
    this.close();
    this.manualClose = false;
    this.callback = callback;
    this.url = this.buildUrl();
    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      this.retry = 0;
      // 握手鉴权：首条消息必须携带 token；心跳在握手报文之后才允许发出
      this.ws?.send(buildWsHandshake());
      this.startHeartbeat();
      console.log("StatusWebSocket connected");
    };

    this.ws.onmessage = callback;

    this.ws.onclose = (event: CloseEvent) => {
      this.stopHeartbeat();
      if (this.manualClose) return;
      // 握手鉴权被拒（1008）：登录已失效，重连也不会成功，停下来提示重新登录
      if (event.code === 1008) {
        this.callback = null;
        console.error("[WS] 握手被拒绝(1008)，token 无效或未登记:", event.reason);
        signOutAndRedirect("登录已失效，请重新登录");
        return;
      }
      // 只在仍处于「活跃」状态时重连，避免离页后无限重试。
      // 断线是常态（后端重启、切网），不弹 toast，用指数退避慢慢重试。
      const delay = Math.min(1000 * 2 ** this.retry, StatusWebSocket.MAX_RETRY_DELAY);
      this.retry += 1;
      this.reconnectTimer = setTimeout(() => {
        if (this.callback) this.initWebSocket(this.callback);
      }, delay);
    };

    this.ws.onerror = (error) => {
      console.error("StatusWebSocket error:", error);
    };
  }

  close() {
    this.manualClose = true;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.callback = null;
  }
}

const statusWebSocket = new StatusWebSocket();
export default statusWebSocket;
