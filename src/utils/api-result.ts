/** 后端错误信封的解析与鉴权判定（纯函数，便于单测）。 */

/** 后端鉴权失败用 400（security.py），401 来自缺 Authorization 头 */
export const AUTH_DETAIL_PATTERN = /登录验证|踢出房间|未认证|not authenticated/i;

/** 401 的默认 detail 是英文，不直接展示给用户 */
export const ENGLISH_AUTH_DETAIL = /^not authenticated$/i;

export function formatDetail(detail: unknown): string {
  if (Array.isArray(detail)) {
    const first = detail[0] as { msg?: unknown } | undefined;
    return typeof first?.msg === "string" ? first.msg : "";
  }
  return typeof detail === "string" ? detail : "";
}

/** 400 只在文案确实是鉴权语义时才算登录失效，避免别的 400 清掉有效会话 */
export function isAuthFailure(status: number, detail: string): boolean {
  return status === 401 || (status === 400 && AUTH_DETAIL_PATTERN.test(detail));
}

/** HTTP 200 但业务失败（suc === false）；warning_() 是 suc=true，不受影响 */
export function isBusinessFailure(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  return (data as { suc?: unknown }).suc === false;
}

/** 把业务失败包装成 Error，让调用点的 catch 能直接读 message/code */
export function toBusinessError(data: { info?: string; code?: number }): Error {
  return Object.assign(new Error(data.info || "业务处理失败"), { code: data.code });
}

/** 网络/HTTP 层错误：拦截器已经弹过提示，调用点不必重复弹 */
export function isTransportError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  return Boolean((error as { isAxiosError?: unknown }).isAxiosError);
}
