<template>
  <view class="page">
    <view class="card intro">
      <view class="intro-title">今天要录什么？</view>
      <picker
        v-if="canSwitch"
        mode="selector"
        :range="stallOptions"
        :value="stallIndex"
        @change="onStallChange"
      >
        <view class="tiny">
          {{ stallName }} · {{ monthText(currentMonth()) }}
          <text class="stall-switch">切换</text>
        </view>
      </picker>
      <view v-else class="tiny">
        {{ stallName }} · {{ monthText(currentMonth()) }}
      </view>
    </view>

    <view class="entry-grid">
      <view class="entry-card primary" @click="goRevenue">
        <view class="entry-icon">收</view>
        <view class="entry-title">日营收</view>
        <view class="entry-desc">一档口一天一条</view>
      </view>
      <view class="entry-card" @click="goExpense">
        <view class="entry-icon orange">支</view>
        <view class="entry-title">支出</view>
        <view class="entry-desc">月度 / 日明细</view>
      </view>
    </view>

    <view class="card">
      <view class="list-item" @click="goPurchase">
        <view class="row" style="justify-content: flex-start">
          <view class="avatar">进</view>
          <view>
            <view class="strong">进货报单</view>
            <view class="tiny">汇总食材需求，报学校统一采购</view>
          </view>
        </view>
        <text class="tiny">›</text>
      </view>

      <view class="list-item" @click="goLeave">
        <view class="row" style="justify-content: flex-start">
          <view class="avatar" style="background: #f3e8ff; color: #7e22ce">假</view>
          <view>
            <view class="strong">请假记录</view>
            <view class="tiny">无审批，保存即生效</view>
          </view>
        </view>
        <text class="tiny">›</text>
      </view>

      <view class="list-item" @click="goReport">
        <view class="row" style="justify-content: flex-start">
          <view class="avatar" style="background: #fff3e6; color: #b45309">报</view>
          <view>
            <view class="strong">本月报表</view>
            <view class="tiny">收支、利润、锁账状态</view>
          </view>
        </view>
        <text class="tiny">›</text>
      </view>
    </view>

    <view class="note">
      抽点、人工由系统自动计算；洗消、水电燃气按月录入；进货和其他走日明细，月末自动汇总。
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useAuthStore } from "@/stores/auth";
import { currentMonth, monthText } from "@/utils/format";
import { requireLogin } from "@/utils/login-guard";
import { useStallSwitcher } from "@/utils/stall-switch";

const auth = useAuthStore();
const {
  options: stallOptions,
  canSwitch,
  index: stallIndex,
  onChange: onStallChange,
} = useStallSwitcher();
const stallName = computed(() =>
  auth.isLoggedIn
    ? auth.currentStall?.displayName || auth.currentStall?.name || "未绑定档口"
    : "登录后查看档口"
);

function goRevenue() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/revenue/index" });
}

function goExpense() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/expense/index" });
}

function goPurchase() {
  if (!requireLogin()) return;
  uni.switchTab({ url: "/pages/purchase/index" });
}

function goLeave() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/leave/index" });
}

function goReport() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/report/index" });
}
</script>

<style scoped lang="scss">
.intro {
  background: linear-gradient(135deg, #ffffff, #f2fbf6);
}

.intro-title {
  font-size: 36rpx;
  font-weight: 750;
  margin-bottom: 6rpx;
}

.entry-grid {
  display: flex;
  gap: 16rpx;
  margin-bottom: 20rpx;
}

.entry-card {
  flex: 1;
  background: #fff;
  border-radius: 24rpx;
  padding: 28rpx;
  border: 1rpx solid #f0f2f5;
}

.entry-card.primary {
  background: linear-gradient(135deg, #07c160, #04a94f);
  color: #fff;
  border: 0;
  box-shadow: 0 12rpx 28rpx rgba(7, 193, 96, 0.22);
}

.entry-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 20rpx;
  background: rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 700;
  margin-bottom: 18rpx;
}

.entry-icon.orange {
  background: #fff3e6;
  color: #b45309;
}

.entry-title {
  font-size: 32rpx;
  font-weight: 700;
}

.entry-desc {
  font-size: 22rpx;
  opacity: 0.75;
  margin-top: 4rpx;
}

.stall-switch {
  color: var(--brand-dark);
  margin-left: 8rpx;
}
</style>
