import axios, {
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import router from "../router";
import { message } from "@/utils/message";
import {
  ENGLISH_AUTH_DETAIL,
  formatDetail,
  isAuthFailure,
  isBusinessFailure,
  toBusinessError,
} from "@/utils/api-result";

// 类型定义
interface ResponseData<T = unknown> {
  status?: number;
  info?: string;
  message?: string;
  detail?: string | Array<{ msg: string }>;
  data?: T;
  [key: string]: unknown;
}

interface ErrorResponse {
  response?: {
    status: number;
    data: ResponseData;
  };
  request?: unknown;
  message?: string;
}

// 独立实例：拦截器只接管本应用的请求，不影响第三方库（目前没有，但避免以后踩到）。
// 全局 timeout 给 0：插件安装/更新、备份、系统更新都是同步长任务，超时会直接掐断。
const http = axios.create({ timeout: 0 });

// 凭证失效：清 cookie 与登录态，回登录页并保留原地址。
// 之前只跳转不清态，路由守卫仍放行，形成「进去又被踢出来」的循环。
let lastSignOutAt = 0;

export const signOutAndRedirect = (reason?: string) => {
  clearCookie("tokenStr");
  window.sessionStorage.removeItem("isAuthenticated");

  // 并发请求同时 401 时只提示一次
  const now = Date.now();
  if (now - lastSignOutAt > 3000) {
    lastSignOutAt = now;
    message.error(reason || "登录验证失败或已失效，请重新登录");
  }

  const current = router.currentRoute.value;
  if (current.path === "/") return;
  router.replace({
    path: "/",
    query: current.fullPath ? { redirect: current.fullPath } : {},
  });
};

const handleAuthFailure = (detail: ResponseData["detail"]) => {
  const text = formatDetail(detail);
  // 401 的默认 detail 是英文，别直接展示给用户
  signOutAndRedirect(ENGLISH_AUTH_DETAIL.test(text) ? "" : text);
};

// 请求拦截器
http.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getCookie("tokenStr");
    if (token) {
      // 请求携带自定义token
      config.headers["Authorization"] = token;
    }
    return config;
  },
  (error: unknown) => {
    console.log(error);
    return Promise.reject(error);
  },
);

// 响应拦截器
http.interceptors.response.use(
  (success: AxiosResponse<ResponseData>) => {
    const { status, data } = success;

    // 滑动续期：token 剩余寿命过半时后端经此响应头下发新 token，
    // 换写 cookie，活跃用户无感续签
    const rawToken = success.headers?.["x-refreshed-token"];
    const refreshedToken = Array.isArray(rawToken) ? rawToken[0] : rawToken;
    if (typeof refreshedToken === "string" && refreshedToken) {
      setCookie("tokenStr", `Bearer ${refreshedToken}`, TOKEN_COOKIE_DAYS);
    }

    // 业务逻辑错误：suc === false 一律 reject，失败不再被当成成功往下走
    if (status === 200) {
      if (isBusinessFailure(data)) {
        console.warn("[API] 业务失败:", data);
        return Promise.reject(toBusinessError(data));
      }
      // 返回整个 response 对象，而不是 success.data
      return success;
    }

    return success;
  },
  (error: ErrorResponse) => {
    try {
      if (error.response) {
        const { status, data } = error.response;

        if (isAuthFailure(status, formatDetail(data?.detail))) {
          handleAuthFailure(data?.detail);
        } else if (status === 504 || status === 404) {
          message.error("服务器被吃了┭┮﹏┭┮");
        } else if (status === 405) {
          message.error("服务器配置不正确捏");
        } else {
          if (data?.detail) {
            if (Array.isArray(data.detail) && data.detail[0]?.msg) {
              message.error(data.detail[0].msg);
            } else if (typeof data.detail === "string") {
              message.error(data.detail);
            } else {
              message.error("发生错误啦!");
            }
          } else {
            message.error("发生错误啦!");
          }
        }
      } else if (error.request) {
        message.error("网络连接好像不通畅哦，请检查服务器与地址设置...");
      } else {
        message.error(error.message || "未知错误");
      }
    } catch (e) {
      console.error("响应拦截器处理错误:", e);
      message.error("处理响应时发生错误");
    }

    return Promise.reject(error);
  },
);

let baseApiUrl: string =
  typeof window !== "undefined" ? window.location.origin : "http://localhost";

const normalizeApiUrl = (value: string): string => {
  const trimmedValue = (value || "").trim();

  if (!trimmedValue) {
    return typeof window !== "undefined" ? window.location.origin : "http://localhost";
  }

  const withoutTrailingSlash = trimmedValue.replace(/[\\/]+$/, "");
  const withProtocol = /^https?:\/\//i.test(withoutTrailingSlash)
    ? withoutTrailingSlash
    : `http://${withoutTrailingSlash}`;

  try {
    const parsedUrl = new URL(withProtocol);
    return `${parsedUrl.protocol}//${parsedUrl.host}`;
  } catch {
    return withProtocol;
  }
};

const getPortFromUrl = (value: string): string => {
  try {
    const parsedUrl = new URL(value);
    return parsedUrl.port || "";
  } catch {
    return "";
  }
};

export const getBaseUrl = (): string => {
  return getBaseApiUrl();
};

export const setPort = (port: string): void => {
  localStorage.setItem("port", port || "");
};

export const getPort = (): string => {
  return localStorage.getItem("port") || "";
};

export const setBaseApiUrl = (url: string): void => {
  const normalizedUrl = normalizeApiUrl(url);
  baseApiUrl = normalizedUrl;
  setBaseUrlLocalStorage(baseApiUrl);
  setPort(getPortFromUrl(baseApiUrl));
};

export const getBaseApiUrl = (): string => {
  return baseApiUrl;
};

// 通用请求函数
const buildUrl = (url: string): string => {
  if (!url.startsWith("http")) {
    return `${getBaseUrl()}${url}`;
  }
  return url;
};

// 传送json格式的post请求
export const postRequest = (url: string, params?: unknown, config?: AxiosRequestConfig) => {
  return http({
    ...config,
    method: "post",
    url: buildUrl(url),
    data: params,
  });
};

// 传递json的put请求
export const putRequest = (url: string, params?: unknown, config?: AxiosRequestConfig) => {
  return http({
    ...config,
    method: "put",
    url: buildUrl(url),
    data: params,
  });
};

// 传递json的get请求
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const getRequest = (url: string, params?: any, config?: AxiosRequestConfig) => {
  let finalUrl = url;

  if (params && Object.keys(params).length) {
    const queryParams: string[] = [];

    Object.keys(params).forEach((key) => {
      const value = params[key];
      if (value != null) {
        if (Array.isArray(value)) {
          value.forEach((item) => {
            queryParams.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(item))}`);
          });
        } else {
          queryParams.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
        }
      }
    });

    if (queryParams.length) {
      finalUrl += (finalUrl.includes("?") ? "&" : "?") + queryParams.join("&");
    }
  }
  return http({
    ...config,
    method: "get",
    url: buildUrl(finalUrl),
  });
};

// 传递json的delete请求
export const deleteRequest = (url: string, params?: unknown, config?: AxiosRequestConfig) => {
  return http({
    ...config,
    method: "delete",
    url: buildUrl(url),
    data: params,
  });
};

// 设置localStorage
export const setBaseUrlLocalStorage = (value: string): void => {
  localStorage.setItem("baseUrl", value);
};

// 取出localStorage
export const getBaseUrlLocalStorage = (): string | null => {
  return localStorage.getItem("baseUrl");
};

// token cookie 的保存时长：与后端 ACCESS_TOKEN_EXPIRE_MINUTES（120 分钟）对齐
// token 过期后本就需要重新登录，cookie 留更久只会存着死 token
export const TOKEN_COOKIE_DAYS = 2 / 24;

// 设置cookie方法
export const setCookie = (name: string, value: string, days: number = 7): void => {
  const exp = new Date();
  exp.setTime(exp.getTime() + days * 24 * 60 * 60 * 1000);
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${exp.toUTCString()};path=/`;
};

// 获取cookie方法
export const getCookie = (name: string): string | null => {
  const reg = new RegExp(`(^| )${name}=([^;]*)(;|$)`);
  const match = document.cookie.match(reg);
  return match?.[2] ? decodeURIComponent(match[2]) : null;
};

export const clearCookie = (name: string): void => {
  setCookie(name, "", -1);
};

// WebSocket 握手鉴权：连接建立后的首条消息必须为 {"token": "<jwt>", ...extra}
//（cookie 里存的是 "Bearer <jwt>"，后端会剥掉前缀）
export const buildWsHandshake = (extra?: Record<string, unknown>): string => {
  // 剥掉 scheme 前缀，握手只发纯 JWT（登录响应的 token_type 是小写 "bearer"）
  const token = (getCookie("tokenStr") ?? "").replace(/^bearer\s+/i, "");
  // 诊断：解出 JWT 的过期时间打进控制台（不打印 token 本体）
  try {
    const raw = token.replace(/^Bearer\s+/i, "");
    const payloadB64 = raw.split(".")[1];
    if (payloadB64) {
      const payload = JSON.parse(
        atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/")),
      );
      const exp = payload?.exp;
      console.debug(
        "[WS] 握手 token 过期时间:",
        exp
          ? `${new Date(exp * 1000).toLocaleString()}${
              exp * 1000 < Date.now() ? "（已过期）" : ""
            }`
          : "无 exp 字段",
      );
    } else {
      console.debug("[WS] 握手 token 格式异常（缺少 payload 段）");
    }
  } catch {
    console.debug("[WS] 握手 token 为空或无法解析");
  }
  return JSON.stringify({ token, ...extra });
};
