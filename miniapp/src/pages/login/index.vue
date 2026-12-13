<template>
  <view class="login-page">
    <view class="brand">
      <view class="brand-mark">档</view>
      <view class="brand-title">食堂档口账本</view>
      <view class="brand-sub">每天一录，月底不慌</view>
    </view>

    <view class="login-card">
      <template v-if="!showCodeInput">
        <button class="btn" :loading="loading" @click="handleLogin">
          微信登录
        </button>
        <button class="btn btn-secondary cancel-btn" @click="goBackOrHome">
          暂不登录，先逛逛
        </button>
      </template>

      <template v-else>
        <view class="code-title">输入验证码登录</view>
        <view class="tiny code-desc">
          该微信号尚未开通。请输入管理员提供的 6 位验证码（数字+大小写字母，区分大小写）。
        </view>
        <input
          v-model="code"
          class="input code-input"
          type="text"
          maxlength="6"
          placeholder="6 位数字+字母验证码"
        />
        <button class="btn" :loading="verifying" @click="handleCodeLogin">
          验证并登录
        </button>
        <button class="btn btn-secondary cancel-btn" @click="resetCodeInput">
          重新微信登录
        </button>
      </template>
    </view>

    <view class="note">
      管理员首次微信登录自动开通管理账号；其他用户请使用管理员提供的 6
      位验证码（数字+大小写字母）登录。一个验证码首次绑定微信后，后续可直接微信登录。
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onLoad, onShow } from "@dcloudio/uni-app";
import { ApiException } from "@/api/errors";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const loading = ref(false);
const verifying = ref(false);
const showCodeInput = ref(false);
const code = ref("");
const redirect = ref("");

onLoad((options?: Record<string, string>) => {
  const raw = options?.redirect || "";
  try {
    redirect.value = raw ? decodeURIComponent(raw) : "";
  } catch {
    redirect.value = raw;
  }
});

onShow(() => {
  auth.restore();
  if (auth.isLoggedIn) {
    goAfterLogin();
  }
});

async function handleLogin() {
  if (loading.value) {
    return;
  }
  loading.value = true;
  uni.showLoading({ title: "正在连接...", mask: true });
  try {
    const result = await auth.loginByWechat();
    if (result.needCode) {
      showCodeInput.value = true;
      code.value = "";
      if (result.message) {
        uni.showToast({ title: result.message, icon: "none" });
      }
      return;
    }
    goAfterLogin();
  } catch (error) {
    showError(error);
  } finally {
    uni.hideLoading();
    loading.value = false;
  }
}

async function handleCodeLogin() {
  if (verifying.value) {
    return;
  }
  const value = code.value.trim();
  if (!/^[0-9A-Za-z]{6}$/.test(value)) {
    uni.showToast({ title: "请输入 6 位数字+字母验证码", icon: "none" });
    return;
  }
  verifying.value = true;
  uni.showLoading({ title: "正在验证...", mask: true });
  try {
    await auth.loginByCode(value);
    goAfterLogin();
  } catch (error) {
    showError(error);
  } finally {
    uni.hideLoading();
    verifying.value = false;
  }
}

function resetCodeInput() {
  showCodeInput.value = false;
  code.value = "";
}

function goAfterLogin() {
  if (redirect.value) {
    uni.redirectTo({
      url: redirect.value,
      fail: () => goBackOrHome(),
    });
    return;
  }
  goBackOrHome();
}

function goBackOrHome() {
  const pages = getCurrentPages();
  if (pages.length > 1) {
    uni.navigateBack();
  } else {
    uni.switchTab({ url: "/pages/index/index" });
  }
}

function showError(error: unknown) {
  const message =
    error instanceof ApiException
      ? error.message
      : error instanceof Error
        ? error.message
        : "操作失败，请稍后重试";
  uni.showToast({ title: message, icon: "none" });
}
</script>

<style scoped lang="scss">
.login-page {
  min-height: 100vh;
  padding: 120rpx 48rpx 60rpx;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.brand {
  text-align: center;
  margin-bottom: 56rpx;
}

.brand-mark {
  width: 144rpx;
  height: 144rpx;
  border-radius: 44rpx;
  background: var(--brand);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 60rpx;
  font-weight: 800;
  margin: 0 auto 28rpx;
  box-shadow: 0 16rpx 36rpx rgba(7, 193, 96, 0.28);
}

.brand-title {
  font-size: 44rpx;
  font-weight: 750;
}

.brand-sub {
  margin-top: 10rpx;
  color: var(--muted);
  font-size: 24rpx;
}

.login-card {
  background: #fff;
  border-radius: 28rpx;
  padding: 32rpx;
  box-shadow: 0 8rpx 30rpx rgba(16, 24, 40, 0.06);
}

.cancel-btn {
  margin-top: 16rpx;
}

.code-title {
  font-size: 32rpx;
  font-weight: 700;
  margin-bottom: 8rpx;
}

.code-desc {
  margin-bottom: 16rpx;
}

.code-input {
  margin-bottom: 20rpx;
  letter-spacing: 8rpx;
  text-align: center;
  font-size: 40rpx;
}

.note {
  margin-top: 32rpx;
  padding: 20rpx 24rpx;
  background: #f7f8fa;
  border-radius: 18rpx;
  color: var(--muted);
  font-size: 22rpx;
  line-height: 1.7;
}
</style>
