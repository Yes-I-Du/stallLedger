import { request } from "./request";
import type { Me, TokenPair, WechatLoginResult } from "@/types/api";

export const authApi = {
  wechatLogin(code: string) {
    return request<WechatLoginResult>({
      url: "/auth/wechat/login",
      method: "POST",
      data: { code },
      auth: false,
    });
  },

  loginByCode(code: string) {
    return request<WechatLoginResult>({
      url: "/auth/code/login",
      method: "POST",
      data: { code },
      auth: false,
    });
  },

  ping() {
    return request<{ ok: boolean }>({
      url: "/auth/ping",
      method: "POST",
      auth: false,
    });
  },

  me() {
    return request<Me>({ url: "/auth/me" });
  },

  updateProfile(data: { realName: string; phone?: string }) {
    return request<{ realName: string; phone?: string | null }>({
      url: "/auth/profile",
      method: "PUT",
      data,
    });
  },

  logout() {
    return request<void>({ url: "/auth/logout", method: "POST" });
  },

  refresh(refreshToken: string) {
    return request<TokenPair>({
      url: "/auth/refresh",
      method: "POST",
      data: { refreshToken },
      auth: false,
    });
  },
};
