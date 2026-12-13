import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { authApi } from "@/api/auth";
import type { Me, TokenPair } from "@/types/api";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "@/utils/token";

const SELECTED_STALL_KEY = "selectedStallId";

function readSelectedStallId(): number {
  try {
    return Number(uni.getStorageSync(SELECTED_STALL_KEY)) || 0;
  } catch {
    return 0;
  }
}

export const useAuthStore = defineStore("auth", () => {
  const accessToken = ref(getAccessToken());
  const refreshToken = ref(getRefreshToken());
  const me = ref<Me | null>(null);
  const loading = ref(false);
  const selectedStallId = ref(readSelectedStallId());

  const isLoggedIn = computed(() => !!accessToken.value);
  const userName = computed(() => me.value?.user.realName || "");
  const role = computed(() => me.value?.user.role || "");
  const stalls = computed(() => me.value?.stalls || []);
  const currentStall = computed(() => {
    const list = stalls.value;
    return (
      list.find(
        (stall) => Number(stall.id) === Number(selectedStallId.value)
      ) ||
      list[0] ||
      null
    );
  });

  function setCurrentStall(stallId: number) {
    selectedStallId.value = Number(stallId) || 0;
    try {
      uni.setStorageSync(SELECTED_STALL_KEY, selectedStallId.value);
    } catch {
      // 忽略本地存储异常
    }
  }

  function restore() {
    accessToken.value = getAccessToken();
    refreshToken.value = getRefreshToken();
  }

  function applyTokens(tokens: TokenPair) {
    accessToken.value = tokens.accessToken;
    refreshToken.value = tokens.refreshToken;
    setTokens(tokens.accessToken, tokens.refreshToken);
  }

  async function loginByWechat() {
    loading.value = true;
    try {
      const code = await getWechatCode();
      const result = await authApi.wechatLogin(code);
      if (result.needCode) {
        return {
          needCode: true as const,
          message: result.message || "",
        };
      }
      applyTokens(result);
      await fetchMe();
      return { needCode: false as const };
    } finally {
      loading.value = false;
    }
  }

  async function loginByCode(code: string) {
    loading.value = true;
    try {
      const result = await authApi.loginByCode(code);
      if (result.needCode) {
        throw new Error("登录失败，请重试");
      }
      applyTokens(result);
      await fetchMe();
    } finally {
      loading.value = false;
    }
  }

  async function fetchMe(options: { quiet?: boolean } = {}) {
    try {
      const data = await authApi.me();
      me.value = data;
      const list = data.stalls || [];
      if (
        !list.some(
          (stall) => Number(stall.id) === Number(selectedStallId.value)
        )
      ) {
        setCurrentStall(list[0] ? Number(list[0].id) : 0);
      }
      return data;
    } catch (error) {
      if (!options.quiet) {
        logout();
      }
      throw error;
    }
  }

  function logout() {
    authApi.logout().catch(() => {
      // 忽略网络错误，本地必须退出
    });
    accessToken.value = "";
    refreshToken.value = "";
    me.value = null;
    clearTokens();
  }

  return {
    accessToken,
    refreshToken,
    me,
    loading,
    isLoggedIn,
    userName,
    role,
    stalls,
    selectedStallId,
    currentStall,
    setCurrentStall,
    restore,
    loginByWechat,
    loginByCode,
    fetchMe,
    logout,
  };
});

function getWechatCode(): Promise<string> {
  if (import.meta.env.VITE_USE_MOCK === "true") {
    return Promise.resolve("mock-code");
  }
  // 云开发模式由云函数 cloud.getWXContext().OPENID 获取身份，不需要 uni.login；
  // 避免个别设备 uni.login 失败弹出“发送失败，是否继续重试”。
  return Promise.resolve("cloud-code");
}
