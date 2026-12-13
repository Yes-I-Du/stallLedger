<template>
  <view class="page">
    <view class="hero">
      <view class="row">
        <view>
          <view class="hero-greeting">
            {{ loggedIn ? `${greeting}，${auth.userName || "师傅"}` : "欢迎使用" }}
          </view>
          <view v-if="loggedIn" class="hero-label">当前录入档口</view>
          <picker
            v-if="canSwitch"
            mode="selector"
            :range="stallOptions"
            :value="stallIndex"
            @change="onStallChange"
          >
            <view class="hero-stall">
              {{ stallName }}
              <text class="stall-switch">切换</text>
            </view>
          </picker>
          <view v-else class="hero-stall">{{ stallName }}</view>
        </view>
        <view class="hero-avatar">{{ loggedIn ? avatarText : "档" }}</view>
      </view>
    </view>

    <LoginPrompt v-if="!loggedIn" />

    <view v-if="loggedIn" class="card today-card" @click="goRevenue">
      <view class="row">
        <text class="muted">今日营收</text>
        <text class="pill" :class="summary?.todayEntered ? '' : 'gray'">
          {{ summary?.todayEntered ? "已录入" : "未录入" }}
        </text>
      </view>
      <view class="amount">
        {{ summary ? formatMoneyWithSymbol(summary.todayRevenue) : "¥--" }}
      </view>
      <view class="row">
        <text class="tiny">{{ todayText }}</text>
        <text class="link">{{ summary?.todayEntered ? "修改" : "去录入" }} ›</text>
      </view>
    </view>

    <view v-if="loggedIn" class="scope-hint">
      数据范围：{{ stallName }}（当前档口） · 全部档口汇总见报表
    </view>

    <view v-if="loggedIn" class="stat-list">
      <StatCard
        label="本月营收"
        :value="summary ? formatMoneyWithSymbol(summary.revenueTotal) : '¥--'"
      />
      <StatCard
        label="本月支出"
        :value="summary ? formatMoneyWithSymbol(summary.expenseTotal) : '¥--'"
      />
      <StatCard
        label="本月利润"
        :value="summary ? formatMoneyWithSymbol(summary.profit) : '¥--'"
        :tone="profitTone"
      />
      <StatCard
        label="待处理报单"
        :value="summary ? String(summary.pendingPurchaseRequests) : '--'"
        hint="学校确认 / 回填"
      />
    </view>

    <view class="section-title">快捷录入</view>
    <view class="quick-grid">
      <view class="quick-item" @click="goRevenue">
        <view class="quick-icon green">收</view>
        <text>日营收</text>
      </view>
      <view class="quick-item" @click="goExpense">
        <view class="quick-icon orange">支</view>
        <text>支出</text>
      </view>
      <view class="quick-item" @click="goPurchase">
        <view class="quick-icon blue">进</view>
        <text>报单</text>
      </view>
      <view class="quick-item" @click="goLeave">
        <view class="quick-icon purple">假</view>
        <text>请假</text>
      </view>
    </view>

    <view v-if="loggedIn && todos.length" class="card todo-card">
      <view class="row">
        <text class="section-title" style="margin: 0">待办提醒</text>
        <text class="tiny">{{ todos.length }} 条</text>
      </view>
      <view
        v-for="todo in todos"
        :key="todo.id"
        class="list-item"
        @click="openTodo(todo)"
      >
        <view class="row" style="justify-content: flex-start; flex: 1">
          <view class="todo-dot" :class="todo.tone" />
          <view>
            <view class="todo-title">{{ todo.title }}</view>
            <view class="tiny">{{ todo.desc }}</view>
          </view>
        </view>
        <text class="tiny">查看 ›</text>
      </view>
    </view>

    <view v-if="loggedIn" class="report-entry" @click="goReport">
      <text>查看本月报表</text>
      <text class="link">›</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import LoginPrompt from "@/components/LoginPrompt.vue";
import StatCard from "@/components/StatCard.vue";
import { reportApi } from "@/api/report";
import { useAuthStore } from "@/stores/auth";
import { useStallSwitcher } from "@/utils/stall-switch";
import { requireLogin } from "@/utils/login-guard";
import type { DashboardSummary, TodoItem } from "@/types/api";
import {
  formatMoneyWithSymbol,
  todayISO,
} from "@/utils/format";

const auth = useAuthStore();
const summary = ref<DashboardSummary | null>(null);
const loggedIn = computed(() => auth.isLoggedIn);

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return "夜深了";
  if (hour < 12) return "早上好";
  if (hour < 18) return "下午好";
  return "晚上好";
});

const {
  options: stallOptions,
  canSwitch,
  index: stallIndex,
  onChange: onStallChange,
} = useStallSwitcher();

const stallName = computed(() =>
  auth.isLoggedIn
    ? auth.currentStall?.displayName || auth.currentStall?.name || "未绑定档口"
    : "登录后查看你的档口数据"
);

const avatarText = computed(() => (auth.userName || "王").slice(0, 1));

const profitTone = computed<"green" | "red">(() =>
  Number(summary.value?.profit || 0) >= 0 ? "green" : "red"
);

const todos = computed<TodoItem[]>(() => summary.value?.todos || []);

const todayText = computed(() => {
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${todayISO()} ${weekdays[new Date().getDay()]}`;
});

watch(
  () => auth.currentStall?.id,
  (id, previous) => {
    if (id && id !== previous) {
      load();
    }
  }
);

onShow(() => {
  auth.restore();
  if (!auth.isLoggedIn) {
    summary.value = null;
    return;
  }
  ensureLoginAndLoad();
});

onPullDownRefresh(async () => {
  if (auth.isLoggedIn) {
    await load();
  }
  uni.stopPullDownRefresh();
});

async function ensureLoginAndLoad() {
  // 每次进入首页都刷新一次身份：切换微信账号/管理员修改负责人后，
  // 不能沿用内存里的旧角色与旧档口列表。
  try {
    await auth.fetchMe({ quiet: true });
  } catch {
    return;
  }
  await load();
}

async function load() {
  const stallId = auth.currentStall?.id;
  if (!stallId) {
    summary.value = null;
    return;
  }
  try {
    summary.value = await reportApi.dashboard(stallId);
  } catch (error) {
    showError(error);
  }
}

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

function openTodo(todo: TodoItem) {
  if (todo.id === "purchase") {
    goPurchase();
    return;
  }
  if (todo.id === "lock") {
    goReport();
    return;
  }
  uni.showToast({ title: todo.desc, icon: "none" });
}

function showError(error: unknown) {
  const message = error instanceof Error ? error.message : "加载失败";
  uni.showToast({ title: message, icon: "none" });
}
</script>

<style scoped lang="scss">
.hero {
  background: linear-gradient(135deg, #07c160, #04a94f);
  border-radius: 28rpx;
  padding: 28rpx;
  color: #fff;
  margin-bottom: 20rpx;
  box-shadow: 0 12rpx 30rpx rgba(7, 193, 96, 0.2);
}

.hero-greeting {
  font-size: 24rpx;
  opacity: 0.88;
}

.hero-label {
  font-size: 20rpx;
  opacity: 0.72;
  margin-top: 8rpx;
}

.hero-stall {
  font-size: 32rpx;
  font-weight: 700;
  margin-top: 6rpx;
}

.stall-switch {
  margin-left: 12rpx;
  font-size: 20rpx;
  font-weight: 400;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.18);
}

.hero-avatar {
  width: 76rpx;
  height: 76rpx;
  border-radius: 24rpx;
  background: rgba(255, 255, 255, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 700;
}

.scope-hint {
  font-size: 22rpx;
  color: var(--muted);
  margin: 0 4rpx 10rpx;
}

.today-card .amount {
  margin: 8rpx 0 4rpx;
}

.link {
  color: var(--brand-dark);
  font-size: 24rpx;
  font-weight: 600;
}

.quick-grid {
  display: flex;
  gap: 16rpx;
  margin-bottom: 20rpx;
}

.quick-item {
  flex: 1;
  background: #fff;
  border-radius: 20rpx;
  padding: 20rpx 8rpx;
  text-align: center;
  font-size: 22rpx;
  color: #4b5563;
  border: 1rpx solid #f0f2f5;
}

.quick-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 20rpx;
  margin: 0 auto 10rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 700;
}

.quick-icon.green {
  background: var(--brand-soft);
  color: var(--brand-dark);
}

.quick-icon.orange {
  background: #fff3e6;
  color: #b45309;
}

.quick-icon.blue {
  background: #eaf1ff;
  color: #2458b3;
}

.quick-icon.purple {
  background: #f3e8ff;
  color: #7e22ce;
}

.todo-card {
  margin-top: 20rpx;
}

.todo-title {
  font-size: 26rpx;
  font-weight: 600;
}

.todo-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  flex: none;
}

.todo-dot.green {
  background: var(--brand);
}

.todo-dot.orange {
  background: var(--warning);
}

.todo-dot.blue {
  background: var(--blue);
}

.todo-dot.gray {
  background: #b3b8bf;
}

.todo-dot.red {
  background: var(--danger);
}

.report-entry {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24rpx 28rpx;
  background: #fff;
  border-radius: 20rpx;
  font-size: 26rpx;
  color: #4b5563;
}
</style>
