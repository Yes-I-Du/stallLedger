<template>
  <view class="page">
    <view class="card card-flat">
      <view class="row">
        <view>
          <view class="muted">营业日期</view>
          <view class="field-value">{{ date }}</view>
        </view>
        <picker mode="date" :value="date" :end="today" @change="onDateChange">
          <view class="pill blue">选择日期</view>
        </picker>
      </view>
    </view>

    <view class="card card-flat summary-card">
      <view class="month-head" @click="dailyExpanded = !dailyExpanded">
        <view class="month-main">
          <view class="strong">{{ monthText(currentListMonth) }}</view>
          <view class="summary-meta">
            <text class="tag green">
              已录 {{ monthSummary ? monthSummary.recordedDays : "--" }} 天
            </text>
            <text
              class="tag"
              :class="missingDays > 0 ? 'orange' : 'green'"
            >
              缺录 {{ monthSummary ? monthSummary.missingDays : "--" }} 天
            </text>
          </view>
        </view>
        <view class="month-right">
          <view class="amount-sm strong">
            {{
              monthSummary
                ? formatMoneyWithSymbol(monthSummary.revenueTotal)
                : "¥--"
            }}
          </view>
          <text class="arrow" :class="{ open: dailyExpanded }">▾</text>
        </view>
      </view>

      <view v-if="dailyExpanded" class="month-detail">
        <view v-if="!list.length" class="empty">本月还没有营收记录</view>
        <view
          v-for="item in list"
          :key="item.id"
          class="list-item"
          @click="selectRecord(item)"
        >
          <view>
            <view class="strong">{{ item.bizDate }}</view>
            <view class="tiny">{{ item.remark || "无备注" }}</view>
          </view>
          <view class="row" style="gap: 12rpx">
            <text class="amount-sm">
              {{ formatMoneyWithSymbol(item.amount) }}
            </text>
            <text v-if="item.bizDate === date" class="tag green">当前</text>
          </view>
        </view>
      </view>
    </view>

    <view class="card">
      <view class="muted">当日营收金额</view>
      <view class="amount-row">
        <text class="currency">¥</text>
        <input
          v-model="amount"
          class="input input-big"
          type="digit"
          placeholder="0.00"
        />
      </view>
      <view class="note">金额允许为 0；同一天重复录入会覆盖原记录。</view>
    </view>

    <view class="card card-flat">
      <view class="field-label">备注（可选）</view>
      <input
        v-model="remark"
        class="input"
        placeholder="如：堂食、外卖、团餐"
      />
    </view>

    <button class="btn" :loading="saving" @click="save">
      {{ existing ? "保存修改" : "保存营收" }}
    </button>

  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { ApiException } from "@/api/errors";
import { revenueApi } from "@/api/revenue";
import { useAuthStore } from "@/stores/auth";
import type { Revenue, RevenueSummary } from "@/types/api";
import {
  formatMoneyWithSymbol,
  monthText,
  todayISO,
} from "@/utils/format";
import { requireLoginForPage } from "@/utils/login-guard";

interface PickerEvent {
  detail: { value: string };
}

const auth = useAuthStore();
const stallId = computed(() => auth.currentStall?.id || 0);
const today = todayISO();
const date = ref(today);
const amount = ref("");
const remark = ref("");
const list = ref<Revenue[]>([]);
const monthSummary = ref<RevenueSummary | null>(null);
const saving = ref(false);
const dailyExpanded = ref(false);

const currentListMonth = computed(() => date.value.slice(0, 7));
const missingDays = computed(() => monthSummary.value?.missingDays || 0);

const existing = computed(() =>
  list.value.find(
    (item) => item.bizDate === date.value && item.status === "ACTIVE"
  )
);

onShow(() => {
  load();
});

async function load() {
  if (!requireLoginForPage()) {
    return;
  }
  if (!stallId.value) {
    return;
  }
  try {
    const month = date.value.slice(0, 7);
    const [result, summaries] = await Promise.all([
      revenueApi.list({
        stallId: stallId.value,
        month,
        page: 1,
        pageSize: 50,
      }),
      revenueApi.summary({ stallId: stallId.value, month }),
    ]);
    list.value = result.items;
    monthSummary.value =
      summaries.find(
        (item) => Number(item.stallId) === Number(stallId.value)
      ) ||
      summaries[0] ||
      null;
    syncForm();
  } catch (error) {
    showError(error);
  }
}

function syncForm() {
  const current = list.value.find(
    (item) => item.bizDate === date.value && item.status === "ACTIVE"
  );
  amount.value = current?.amount || "";
  remark.value = current?.remark || "";
}

async function onDateChange(event: PickerEvent) {
  date.value = event.detail.value;
  await load();
}

function selectRecord(item: Revenue) {
  date.value = item.bizDate;
  syncForm();
}

async function save() {
  if (!stallId.value) {
    uni.showToast({ title: "未绑定档口", icon: "none" });
    return;
  }
  if (amount.value === "") {
    uni.showToast({ title: "请输入营收金额", icon: "none" });
    return;
  }
  const value = Number(amount.value);
  if (!Number.isFinite(value) || value < 0) {
    uni.showToast({ title: "请输入有效金额", icon: "none" });
    return;
  }

  saving.value = true;
  try {
    const payload = {
      stallId: stallId.value,
      bizDate: date.value,
      amount: value.toFixed(2),
      remark: remark.value.trim(),
    };
    if (existing.value) {
      await revenueApi.update(existing.value.id, {
        ...payload,
        version: existing.value.version,
      });
    } else {
      await revenueApi.create(payload);
    }
    uni.showToast({ title: "已保存", icon: "success" });
    await load();
  } catch (error) {
    showError(error);
  } finally {
    saving.value = false;
  }
}

function showError(error: unknown) {
  const message =
    error instanceof ApiException
      ? error.message
      : error instanceof Error
        ? error.message
        : "保存失败";
  uni.showToast({ title: message, icon: "none" });
}
</script>

<style scoped lang="scss">
.amount-row {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
  margin: 8rpx 0;
}

.currency {
  font-size: 40rpx;
  font-weight: 700;
}

.month-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.month-main {
  min-width: 0;
  flex: 1;
}

.summary-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 8rpx;
}

.month-right {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex: none;
}

.arrow {
  display: inline-block;
  font-size: 20rpx;
  color: var(--muted);
  transition: transform 0.2s;
}

.arrow.open {
  transform: rotate(180deg);
}

.month-detail {
  margin-top: 16rpx;
  padding-top: 8rpx;
  border-top: 1rpx solid var(--line);
}
</style>
