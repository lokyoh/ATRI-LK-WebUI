import { describe, expect, it } from "vitest";
import {
  formatDetail,
  isAuthFailure,
  isBusinessFailure,
  toBusinessError,
} from "../src/utils/api-result";

describe("formatDetail", () => {
  it("字符串原样返回", () => {
    expect(formatDetail("登录验证失败或已失效, 踢出房间!")).toContain("登录验证失败");
  });

  it("取数组第一项的 msg", () => {
    expect(formatDetail([{ msg: "字段缺失" }, { msg: "另一条" }])).toBe("字段缺失");
  });

  it("非字符串与空值返回空串", () => {
    expect(formatDetail(undefined)).toBe("");
    expect(formatDetail({ foo: 1 })).toBe("");
    expect(formatDetail([{}])).toBe("");
  });
});

describe("isAuthFailure", () => {
  it("401 一律算鉴权失败", () => {
    expect(isAuthFailure(401, "")).toBe(true);
    expect(isAuthFailure(401, "Not authenticated")).toBe(true);
  });

  it("400 且文案命中鉴权语义才算", () => {
    expect(isAuthFailure(400, "登录验证失败或已失效, 踢出房间!")).toBe(true);
    expect(isAuthFailure(400, "未认证")).toBe(true);
  });

  it("普通 400 不清会话", () => {
    expect(isAuthFailure(400, "参数 date 格式错误")).toBe(false);
    expect(isAuthFailure(400, "")).toBe(false);
  });

  it("其它状态码不算", () => {
    expect(isAuthFailure(422, "登录验证失败")).toBe(false);
    expect(isAuthFailure(500, "登录验证失败")).toBe(false);
  });
});

describe("isBusinessFailure", () => {
  it("suc 为 false 才算失败", () => {
    expect(isBusinessFailure({ suc: false })).toBe(true);
    expect(isBusinessFailure({ suc: true, warning: "提示" })).toBe(false);
  });

  it("非信封数据不当失败", () => {
    expect(isBusinessFailure(null)).toBe(false);
    expect(isBusinessFailure("oops")).toBe(false);
    expect(isBusinessFailure({ data: 1 })).toBe(false);
  });
});

describe("toBusinessError", () => {
  it("把 info/code 搬进 Error", () => {
    const error = toBusinessError({ info: "账号或密码错误", code: 999 });
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe("账号或密码错误");
    expect((error as Error & { code?: number }).code).toBe(999);
  });

  it("没有 info 时给兜底文案", () => {
    expect(toBusinessError({}).message).toBe("业务处理失败");
  });
});
