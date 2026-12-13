import { clearTokens } from "@/utils/token";
import { ApiException } from "./errors";
import type { RequestOptions } from "./http-types";
import { mockRequest } from "./mock";

const CLOUD_ENV = (import.meta.env.VITE_CLOUD_ENV || "").trim();
const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";

/** cloud 模式下 URL → 云函数 action 映射 */
const CLOUD_ACTIONS: Record<string, string> = {
  "POST /auth/wechat/login": "auth.login",
  "POST /auth/code/login": "auth.loginByCode",
  "POST /auth/ping": "auth.ping",
  "GET /auth/me": "auth.me",
  "PUT /auth/profile": "auth.updateProfile",
  "POST /auth/logout": "auth.logout",
  "GET /dashboard/summary": "dashboard.summary",
  "GET /reports/overview": "report.overview",
  "GET /stalls": "master.stalls",
  "POST /stalls": "master.createStall",
  "POST /stalls/:id": "master.updateStall",
  "POST /stalls/:id/manager": "master.assignStallManager",
  "POST /stalls/:id/manager/clear": "master.clearStallManager",
  "GET /schools": "master.schools",
  "POST /schools": "master.createSchool",
  "POST /schools/:id": "master.updateSchool",
  "GET /employees": "master.employees",
  "GET /employees/manage": "master.manageEmployees",
  "POST /employees": "master.createEmployee",
  "PUT /employees/:id": "master.updateEmployee",
  "POST /employees/:id/delete": "master.deleteEmployee",
  "GET /expense-items": "master.expenseItems",
  "GET /revenues": "revenue.list",
  "POST /revenues": "revenue.create",
  "PUT /revenues/:id": "revenue.update",
  "POST /revenues/:id/void": "revenue.void",
  "GET /revenues/summary": "revenue.summary",
  "GET /revenues/missing": "revenue.missing",
  "GET /expenses/monthly": "expense.listMonthly",
  "PUT /expenses/monthly": "expense.upsertMonthly",
  "GET /expenses/daily": "expense.listDaily",
  "POST /expenses/daily": "expense.createDaily",
  "PUT /expenses/daily/:id": "expense.updateDaily",
  "POST /expenses/daily/:id/void": "expense.voidDaily",
  "GET /leaves": "leave.list",
  "POST /leaves": "leave.create",
  "PUT /leaves/:id": "leave.update",
  "POST /leaves/:id/cancel": "leave.cancel",
  "GET /purchase-requests": "purchase.list",
  "POST /purchase-requests": "purchase.create",
  "GET /purchase-requests/:id": "purchase.detail",
  "PUT /purchase-requests/:id": "purchase.update",
  "POST /purchase-requests/:id/submit": "purchase.submit",
  "POST /purchase-requests/:id/confirm": "purchase.confirm",
  "POST /purchase-requests/:id/purchase": "purchase.purchase",
  "POST /purchase-requests/:id/post": "purchase.post",
  "POST /purchase-requests/:id/cancel": "purchase.cancel",
  "POST /purchase-requests/:id/attachments": "purchase.addAttachment",
  "POST /purchase-requests/:id/attachments/remove": "purchase.removeAttachment",
  "GET /reports/monthly-ledger": "report.monthlyLedger",
};

function redirectToLogin() {
  clearTokens();
  const pages = getCurrentPages();
  const current = pages[pages.length - 1] as { route?: string } | undefined;
  if (current?.route === "pages/login/index") {
    return;
  }
  uni.navigateTo({ url: "/pages/login/index" });
}

function splitUrl(url: string): { path: string; query: Record<string, string> } {
  const [rawPath, rawQuery] = url.split("?");
  const query: Record<string, string> = {};
  if (rawQuery) {
    rawQuery.split("&").forEach((pair) => {
      if (!pair) return;
      const [key, value] = pair.split("=");
      query[decodeURIComponent(key)] = decodeURIComponent(value || "");
    });
  }
  return { path: rawPath, query };
}

interface CloudActionMatch {
  action: string;
  params: Record<string, string>;
}

/**
 * 匹配云函数 action，并把路径中的动态段解析成参数。
 * 例如 POST /purchase-requests/12/submit -> { action, params: { id: "12" } }。
 * 云函数只接收 action/payload/query，路径参数必须显式带过去。
 */
function matchAction(method: string, path: string): CloudActionMatch | undefined {
  const parts = path.split("/").filter(Boolean);
  for (const [key, action] of Object.entries(CLOUD_ACTIONS)) {
    const [actionMethod, pattern] = key.split(" ");
    if (actionMethod !== method) continue;
    const patternParts = pattern.split("/").filter(Boolean);
    if (patternParts.length !== parts.length) continue;

    const params: Record<string, string> = {};
    let matched = true;
    for (let i = 0; i < patternParts.length; i++) {
      const patternPart = patternParts[i];
      if (patternPart.startsWith(":")) {
        params[patternPart.slice(1)] = decodeURIComponent(parts[i]);
      } else if (patternPart !== parts[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { action, params };
  }
  return undefined;
}

/** 可安全重试的 action：只读或登录类，不会产生重复业务数据 */
const RETRYABLE_ACTIONS = new Set([
  "auth.login",
  "auth.loginByCode",
  "auth.ping",
  "auth.me",
]);

function callCloudFunction(
  wxApi: AnyObject,
  data: Record<string, unknown>,
  canRetry: boolean
): Promise<AnyObject> {
  const invoke = () =>
    new Promise<AnyObject>((resolve, reject) => {
      wxApi.cloud.callFunction({
        ...data,
        success: (res: AnyObject) => resolve(res),
        fail: (err: AnyObject) => reject(err),
      });
    });
  return invoke().catch(async (error) => {
    if (!canRetry) throw error;
    // 切换微信账号/云会话重建时首次调用可能失败，稍后自动重试一次
    await new Promise((resolve) => setTimeout(resolve, 300));
    return invoke();
  });
}

async function cloudRequest<T>(options: RequestOptions): Promise<T> {
  const wxApi = (globalThis as { wx?: AnyObject }).wx;
  if (!wxApi || !wxApi.cloud) {
    throw new ApiException(
      "CONFIG_ERROR",
      "云开发未初始化，请检查 wx.cloud.init 与 AppID"
    );
  }
  const { path, query } = splitUrl(options.url);
  const method = options.method || "GET";
  const matched = matchAction(method, path);
  if (!matched) {
    throw new ApiException("CONFIG_ERROR", `未映射的云函数接口: ${path}`);
  }

  // 路径参数（如 /purchase-requests/12/submit 的 12）合并进 payload/query，
  // 云函数按 payload.id 或 query.id 读取。
  const payloadData =
    options.data && typeof options.data === "object"
      ? (options.data as Record<string, unknown>)
      : {};
  const payload = { ...payloadData, ...matched.params };
  const mergedQuery = { ...query, ...matched.params };

  let result: AnyObject;
  try {
    result = await callCloudFunction(
      wxApi,
      {
        name: "api",
        data: {
          action: matched.action,
          payload,
          query: mergedQuery,
        },
        // 显式指定环境：即使热重载/切换账号后 onLaunch 未重新初始化，也不会调用到错误环境
        ...(CLOUD_ENV ? { config: { env: CLOUD_ENV } } : {}),
      },
      method === "GET" || RETRYABLE_ACTIONS.has(matched.action)
    );
  } catch (error) {
    console.warn("[cloud] callFunction failed", matched.action, error);
    throw new ApiException("CLOUD_NETWORK", "云开发连接失败，请稍后重试");
  }
  const envelope = (result && result.result) || {};
  if (typeof envelope.code !== "number") {
    throw new ApiException("CLOUD_ERROR", "云函数返回格式错误");
  }
  if (envelope.code === 0) {
    return envelope.data as T;
  }
  if (envelope.code === 40100) {
    redirectToLogin();
  }
  throw new ApiException(
    String(envelope.code),
    envelope.message || "请求失败",
    undefined,
    envelope.details,
    envelope.requestId
  );
}

export function buildQuery(
  params: Record<string, string | number | boolean | undefined | null>
): string {
  const parts: string[] = [];
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  });
  return parts.length ? `?${parts.join("&")}` : "";
}

/**
 * 当前仅支持两种运行方式：
 * - Mock（VITE_USE_MOCK=true）：本地演示，无后端；
 * - 微信云开发：云函数 `api` 按 action 分发，Java 后端已移除。
 */
export async function request<T>(options: RequestOptions): Promise<T> {
  if (USE_MOCK) {
    return mockRequest<T>(options);
  }
  return cloudRequest<T>(options);
}

export function get<T>(
  url: string,
  data?: Record<string, string | number | boolean | undefined | null>
): Promise<T> {
  return request<T>({ url: `${url}${data ? buildQuery(data) : ""}` });
}

export function post<T>(url: string, data?: unknown): Promise<T> {
  return request<T>({ url, method: "POST", data });
}

export function put<T>(url: string, data?: unknown): Promise<T> {
  return request<T>({ url, method: "PUT", data });
}

export function del<T>(url: string, data?: unknown): Promise<T> {
  return request<T>({ url, method: "DELETE", data });
}
