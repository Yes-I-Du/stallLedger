<template>
  <view class="card login-prompt">
    <view class="login-prompt-title">登录后使用完整功能</view>
    <view class="tiny login-prompt-desc">
      查看档口数据，录入营收、支出、报单等。首次登录自动创建账号。
    </view>
    <button class="btn login-prompt-btn" @click="goLogin">微信登录</button>
  </view>
</template>

<script setup lang="ts">
import { openLogin } from "@/utils/login-guard";

function goLogin() {
  openLogin();
}
</script>

<style scoped lang="scss">
.login-prompt {
  background: linear-gradient(135deg, #ffffff, #f2fbf6);
}

.login-prompt-title {
  font-size: 32rpx;
  font-weight: 700;
}

.login-prompt-desc {
  margin-top: 8rpx;
  line-height: 1.6;
}

.login-prompt-btn {
  margin-top: 24rpx;
}
</style>
