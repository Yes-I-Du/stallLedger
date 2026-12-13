/**
 * 报单状态订阅消息。
 * 模板 ID 在 .env 中配置：VITE_SUBSCRIBE_TMPL_PURCHASE
 * 未配置时所有方法静默返回 false，不影响业务流程。
 */

const TEMPLATE_ID = (
  import.meta.env.VITE_SUBSCRIBE_TMPL_PURCHASE || ""
).trim();

export function subscribeConfigured(): boolean {
  return !!TEMPLATE_ID;
}

/**
 * 请求订阅报单状态通知。必须在用户点击事件中调用。
 * @returns 用户是否同意订阅
 */
export function requestPurchaseSubscribe(): Promise<boolean> {
  if (!TEMPLATE_ID) {
    return Promise.resolve(false);
  }
  const wxApi = (globalThis as { wx?: AnyObject }).wx;
  if (!wxApi || !wxApi.requestSubscribeMessage) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    wxApi.requestSubscribeMessage({
      tmplIds: [TEMPLATE_ID],
      success: (res: Record<string, string>) => {
        resolve(res[TEMPLATE_ID] === "accept");
      },
      fail: () => resolve(false),
    });
  });
}
