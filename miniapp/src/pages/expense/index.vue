<template>
  <view class="page">
    <view class="tabs">
      <view
        class="tab"
        :class="{ on: tab === 'month' }"
        @click="tab = 'month'"
      >
        月度支出
      </view>
      <view class="tab" :class="{ on: tab === 'day' }" @click="tab = 'day'">
        日支出
      </view>
    </view>

    <view class="card card-flat">
      <view class="row">
        <view>
          <view class="muted">月份</view>
          <view class="field-value">{{ monthText(month) }}</view>
        </view>
        <picker
          mode="date"
          fields="month"
          :value="month"
          @change="onMonthChange"
        >
          <view class="pill blue">切换月份</view>
        </picker>
      </view>
    </view>

    <template v-if="tab === 'month'">
      <view class="card">
        <view class="row">
          <text class="section-title" style="margin: 0">自动计算</text>
          <text class="tiny">只读</text>
        </view>
        <view
          v-for="item in autoItems"
          :key="item.itemCode"
          class="list-item"
        >
          <view>
            <view class="strong">{{ expenseName(item.itemCode) }}</view>
            <view class="tiny">
              {{
                item.itemCode === "COMMISSION"
                  ? `月营收 × ${commissionRate}%`
                  : "按员工工资汇总"
              }}
            </view>
          </view>
          <text class="amount-sm">{{ formatMoneyWithSymbol(item.amount) }}</text>
        </view>
      </view>

      <view class="card">
        <view class="row">
          <text class="section-title" style="margin: 0">手工支出</text>
          <text class="pill">可编辑</text>
        </view>
        <view v-for="item in manualItems" :key="item.code" class="field">
          <view class="field-label">{{ item.name }}</view>
          <input
            v-model="manualAmounts[item.code]"
            class="input"
            type="digit"
            placeholder="0.00"
          />
        </view>
        <view class="note">
          {{
            commissionMode === "18"
              ? "18 大包：水费、电费、燃气费已包含在抽点中，不显示。"
              : "13 模式：水费、电费、燃气费需单独录入。"
          }}
        </view>
      </view>

      <view class="card">
        <view class="row">
          <text class="section-title" style="margin: 0">汇总项</text>
          <text class="tiny">由明细自动汇总</text>
        </view>
        <view
          v-for="item in aggregateItems"
          :key="item.itemCode"
          class="list-item"
        >
          <view>
            <view class="strong">{{ expenseName(item.itemCode) }}</view>
            <view class="tiny">
              {{
                item.itemCode === "PURCHASE_SCHOOL"
                  ? "来自进货报单"
                  : "来自日支出明细"
              }}
            </view>
          </view>
          <text class="amount-sm">{{ formatMoneyWithSymbol(item.amount) }}</text>
        </view>
      </view>

      <button class="btn" :loading="saving" @click="saveMonthly">
        保存手工支出
      </button>
    </template>

    <template v-else>
      <view class="card">
        <view class="section-title">新增日支出</view>
        <view class="grid-2">
          <view class="grid-item field">
            <view class="field-label">日期</view>
            <picker
              mode="date"
              :value="dailyForm.bizDate"
              :end="today"
              @change="onDailyDate"
            >
              <view class="field-value">{{ dailyForm.bizDate }}</view>
            </picker>
          </view>
          <view class="grid-item field">
            <view class="field-label">支出项</view>
            <picker
              mode="selector"
              :range="dailyItemOptions"
              range-key="name"
              :value="dailyItemIndex"
              @change="onDailyItem"
            >
              <view class="field-value">{{ dailyItemName }}</view>
            </picker>
          </view>
        </view>

        <view class="field">
          <view class="field-label">金额</view>
          <input
            v-model="dailyForm.amount"
            class="input"
            type="digit"
            placeholder="0.00"
          />
        </view>
        <view class="field">
          <view class="field-label">备注</view>
          <input
            v-model="dailyForm.remark"
            class="input"
            placeholder="如：教师节活动物料"
          />
        </view>

        <button class="btn btn-secondary" :loading="saving" @click="addDaily">
          添加日支出
        </button>
      </view>

      <view class="card">
        <view class="row">
          <text class="section-title" style="margin: 0">日支出明细</text>
          <text class="tiny">{{ daily.length }} 条 · 按日期汇总</text>
        </view>
        <view v-if="!daily.length" class="empty">本月还没有日支出</view>

        <view
          v-for="group in dailyGroups"
          :key="group.date"
          class="day-group"
        >
          <view class="day-head" @click="toggleDay(group.date)">
            <view class="strong">{{ group.date }}</view>
            <view class="day-right">
              <text class="amount-sm">
                {{ formatMoneyWithSymbol(group.total) }}
              </text>
              <text
                class="arrow"
                :class="{ open: expandedDates[group.date] }"
              >
                ▾
              </text>
            </view>
          </view>

          <view v-if="expandedDates[group.date]" class="day-detail">
            <view
              v-for="item in group.items"
              :key="item.id"
              class="list-item"
            >
              <view>
                <view class="strong">{{ expenseName(item.itemCode) }}</view>
                <view class="tiny">{{ item.remark || "无备注" }}</view>
              </view>
              <text class="amount-sm">
                {{ formatMoneyWithSymbol(item.amount) }}
              </text>
            </view>
          </view>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { ApiException } from "@/api/errors";
import { expenseApi } from "@/api/expense";
import { EXPENSE_ITEMS, EXPENSE_NAMES } from "@/constants/labels";
import { useAuthStore } from "@/stores/auth";
import type { DailyExpense, MonthlyExpense } from "@/types/api";
import {
  currentMonth,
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
const commissionMode = computed(() => auth.currentStall?.commissionMode || "18");
const commissionRate = computed(() => {
  const rate = auth.currentStall?.commissionRate;
  if (rate != null) return rate;
  return commissionMode.value === "13" ? 13 : 18;
});

const tab = ref<"month" | "day">("month");
const month = ref(currentMonth());
const monthly = ref<MonthlyExpense[]>([]);
const manualAmounts = reactive<Record<string, string>>({});
const daily = ref<DailyExpense[]>([]);
const saving = ref(false);
const today = todayISO();
const expandedDates = reactive<Record<string, boolean>>({});

interface DailyGroup {
  date: string;
  total: number;
  items: DailyExpense[];
}

/** 日支出按日期分组：第一层日期 + 合计，第二层当天明细 */
const dailyGroups = computed<DailyGroup[]>(() => {
  const groups = new Map<string, DailyGroup>();
  daily.value.forEach((item) => {
    const group = groups.get(item.bizDate) || {
      date: item.bizDate,
      total: 0,
      items: [],
    };
    group.total += Number(item.amount || 0);
    group.items.push(item);
    groups.set(item.bizDate, group);
  });
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
});

function toggleDay(date: string) {
  expandedDates[date] = !expandedDates[date];
}

const dailyForm = reactive({
  bizDate: todayISO(),
  itemCode: "OTHER",
  amount: "",
  remark: "",
});

const autoItems = computed(() =>
  monthly.value.filter(
    (item) => item.itemCode === "COMMISSION" || item.itemCode === "LABOR"
  )
);

const manualItems = computed(() =>
  EXPENSE_ITEMS.filter((item) => {
    if (item.code === "WASH") {
      return true;
    }
    if (["WATER", "ELECTRIC", "GAS"].includes(item.code)) {
      return commissionMode.value === "13";
    }
    return false;
  })
);

const aggregateItems = computed(() =>
  monthly.value.filter((item) =>
    ["PURCHASE_SCHOOL", "PURCHASE_OUT", "OTHER"].includes(item.itemCode)
  )
);

const dailyItemOptions = computed(() =>
  EXPENSE_ITEMS.filter(
    (item) => item.code === "PURCHASE_OUT" || item.code === "OTHER"
  )
);

const dailyItemIndex = computed(() =>
  Math.max(
    0,
    dailyItemOptions.value.findIndex((item) => item.code === dailyForm.itemCode)
  )
);

const dailyItemName = computed(
  () => EXPENSE_NAMES[dailyForm.itemCode] || "选择支出项"
);

onShow(() => {
  loadAll();
});

watch(month, () => {
  loadAll();
});

async function loadAll() {
  if (!requireLoginForPage()) {
    return;
  }
  if (!stallId.value) {
    return;
  }
  try {
    const [monthlyResult, dailyResult] = await Promise.all([
      expenseApi.monthly({ stallId: stallId.value, month: month.value }),
      expenseApi.daily({
        stallId: stallId.value,
        month: month.value,
        page: 1,
        pageSize: 50,
      }),
    ]);
    monthly.value = monthlyResult.items;
    daily.value = dailyResult.items;

    manualItems.value.forEach((item) => {
      const found = monthlyResult.items.find(
        (expense) => expense.itemCode === item.code
      );
      manualAmounts[item.code] = found?.amount || "0.00";
    });
  } catch (error) {
    showError(error);
  }
}

function onMonthChange(event: PickerEvent) {
  month.value = event.detail.value;
}

function onDailyDate(event: PickerEvent) {
  dailyForm.bizDate = event.detail.value;
}

function onDailyItem(event: PickerEvent) {
  const item = dailyItemOptions.value[Number(event.detail.value)];
  if (item) {
    dailyForm.itemCode = item.code;
  }
}

async function saveMonthly() {
  for (const item of manualItems.value) {
    const raw = manualAmounts[item.code] || "0";
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      uni.showToast({ title: `${item.name}金额不正确`, icon: "none" });
      return;
    }
  }

  saving.value = true;
  try {
    await Promise.all(
      manualItems.value.map((item) =>
        expenseApi.upsertMonthly({
          stallId: stallId.value,
          month: month.value,
          itemCode: item.code,
          amount: Number(manualAmounts[item.code] || 0).toFixed(2),
        })
      )
    );
    uni.showToast({ title: "已保存", icon: "success" });
    await loadAll();
  } catch (error) {
    showError(error);
  } finally {
    saving.value = false;
  }
}

async function addDaily() {
  const value = Number(dailyForm.amount);
  if (!Number.isFinite(value) || value <= 0) {
    uni.showToast({ title: "请输入大于 0 的金额", icon: "none" });
    return;
  }
  if (dailyForm.itemCode === "OTHER" && !dailyForm.remark.trim()) {
    uni.showToast({ title: "其他支出请填写备注", icon: "none" });
    return;
  }

  saving.value = true;
  try {
    await expenseApi.createDaily({
      stallId: stallId.value,
      bizDate: dailyForm.bizDate,
      itemCode: dailyForm.itemCode,
      amount: value.toFixed(2),
      remark: dailyForm.remark.trim(),
    });
    uni.showToast({ title: "已添加", icon: "success" });
    expandedDates[dailyForm.bizDate] = true;
    dailyForm.amount = "";
    dailyForm.remark = "";
    await loadAll();
  } catch (error) {
    showError(error);
  } finally {
    saving.value = false;
  }
}

function expenseName(code: string) {
  return EXPENSE_NAMES[code] || code;
}

function showError(error: unknown) {
  const message =
    error instanceof ApiException
      ? error.message
      : error instanceof Error
        ? error.message
        : "操作失败";
  uni.showToast({ title: message, icon: "none" });
}
</script>

<style scoped lang="scss">
.tabs {
  display: flex;
  gap: 8rpx;
  background: #eceff3;
  padding: 6rpx;
  border-radius: 18rpx;
  margin-bottom: 20rpx;
}

.tab {
  flex: 1;
  text-align: center;
  padding: 14rpx 0;
  border-radius: 14rpx;
  font-size: 24rpx;
  color: #6b7280;
}

.tab.on {
  background: #fff;
  color: var(--ink);
  font-weight: 650;
  box-shadow: 0 2rpx 6rpx rgba(16, 24, 40, 0.06);
}

.day-group {
  padding: 18rpx 0;
}

.day-group + .day-group {
  border-top: 1rpx solid var(--line);
}

.day-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.day-right {
  display: flex;
  align-items: center;
  gap: 12rpx;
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

.day-detail {
  margin-top: 12rpx;
  padding-left: 12rpx;
  border-left: 2rpx solid var(--brand-soft);
}
</style>
