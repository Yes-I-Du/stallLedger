<template>
  <view class="page">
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

    <view class="stat-list">
      <StatCard
        label="总营收"
        :value="formatMoneyWithSymbol(overview?.total.revenueTotal || '0')"
      />
      <StatCard
        label="总支出"
        :value="formatMoneyWithSymbol(overview?.total.expenseTotal || '0')"
      />
      <StatCard
        label="总利润"
        :value="formatMoneyWithSymbol(overview?.total.profit || '0')"
        :tone="profitTone"
      />
      <StatCard label="利润率" :value="profitRate" />
    </view>

    <view v-if="overview && overview.schools.length" class="card">
      <view class="row">
        <text class="section-title" style="margin: 0">按学校汇总</text>
        <text class="tiny">{{ overview.total.stallCount }} 个档口</text>
      </view>

      <view
        v-for="school in overview.schools"
        :key="school.schoolId"
        class="school-block"
      >
        <view class="row school-head">
          <view>
            <view class="strong">{{ school.schoolName }}</view>
            <view class="tiny">{{ school.stalls.length }} 个档口</view>
          </view>
          <view class="school-total">
            <view class="amount-sm">
              {{ formatMoneyWithSymbol(school.revenueTotal) }}
            </view>
            <view class="tiny">
              利润 {{ formatMoneyWithSymbol(school.profit) }}
            </view>
          </view>
        </view>

        <view
          v-for="item in school.stalls"
          :key="item.stallId"
          class="list-item stall-row"
          :class="{ 'stall-row-active': item.stallId === selected?.stallId }"
          @click="selectStall(item.stallId)"
        >
          <view>
            <view class="strong">{{ item.displayName || item.name }}</view>
            <view class="tiny">
              {{ item.code }} · 负责人 {{ item.managerName || "—" }}
            </view>
          </view>
          <view class="school-total">
            <view class="amount-sm">
              {{ formatMoneyWithSymbol(item.revenueTotal) }}
            </view>
            <view class="tiny">利润 {{ formatMoneyWithSymbol(item.profit) }}</view>
          </view>
        </view>
      </view>
    </view>

    <view v-if="overview && !overview.schools.length" class="card">
      <view class="empty">暂无档口数据</view>
    </view>

    <view v-if="selected" class="card">
      <view class="month-head" @click="dailyExpanded = !dailyExpanded">
        <view class="month-main">
          <view class="strong">{{ monthText(month) }}</view>
          <view class="tiny">
            已录 {{ dailyRevenue.length }} 天 · 点击查看按日营收
          </view>
        </view>
        <view class="month-right">
          <view class="amount-sm strong">
            {{ formatMoneyWithSymbol(selected.revenueTotal) }}
          </view>
          <text class="arrow" :class="{ open: dailyExpanded }">▾</text>
        </view>
      </view>

      <view v-if="dailyExpanded" class="month-detail">
        <view v-if="!dailyRevenue.length" class="empty">
          本月还没有营收记录
        </view>
        <view
          v-for="item in dailyRevenue"
          :key="item.id"
          class="list-item"
        >
          <view>
            <view class="strong">{{ item.bizDate }}</view>
            <view class="tiny">{{ item.remark || "无备注" }}</view>
          </view>
          <text class="amount-sm">
            {{ formatMoneyWithSymbol(item.amount) }}
          </text>
        </view>
      </view>
    </view>

    <view v-if="selected" class="card">
      <view class="row">
        <text class="section-title" style="margin: 0">
          {{ selected.name }} · 支出构成
        </text>
        <StatusTag :text="statusLabel" :tone="statusTone" />
      </view>

      <view
        v-for="row in breakdown"
        :key="row.label"
        class="list-item"
      >
        <text class="muted">{{ row.label }}</text>
        <text class="amount-sm">{{ formatMoneyWithSymbol(row.value) }}</text>
      </view>
    </view>

    <view class="note">
      管理员可查看总额 → 学校 → 档口三层营收；负责人仅能看到自己负责的档口。已锁定月份仅管理员可更正。
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onShow } from "@dcloudio/uni-app";
import StatCard from "@/components/StatCard.vue";
import StatusTag from "@/components/StatusTag.vue";
import { reportApi } from "@/api/report";
import { revenueApi } from "@/api/revenue";
import {
  LEDGER_STATUS_LABELS,
  LEDGER_STATUS_TONES,
} from "@/constants/labels";
import type { ReportOverview, Revenue, TagTone } from "@/types/api";
import {
  currentMonth,
  formatMoneyWithSymbol,
  monthText,
} from "@/utils/format";
import { requireLoginForPage } from "@/utils/login-guard";

interface PickerEvent {
  detail: { value: string };
}

const month = ref(currentMonth());
const overview = ref<ReportOverview | null>(null);
const selectedStallId = ref(0);
const dailyRevenue = ref<Revenue[]>([]);
const dailyExpanded = ref(false);

const allStalls = computed(() =>
  overview.value
    ? overview.value.schools.flatMap((school) => school.stalls)
    : []
);

const selected = computed(
  () =>
    allStalls.value.find((item) => item.stallId === selectedStallId.value) ||
    allStalls.value[0] ||
    null
);

const profitTone = computed<"green" | "red">(() =>
  Number(overview.value?.total.profit || 0) >= 0 ? "green" : "red"
);

const profitRate = computed(() => {
  const total = overview.value?.total;
  if (!total) {
    return "--";
  }
  const revenue = Number(total.revenueTotal);
  if (!revenue) {
    return "--";
  }
  return `${((Number(total.profit) / revenue) * 100).toFixed(1)}%`;
});

const breakdown = computed(() => {
  const current = selected.value;
  if (!current) {
    return [];
  }
  return [
    { label: "抽点", value: current.commissionTotal },
    { label: "人工", value: current.laborTotal },
    { label: "洗消", value: current.washTotal },
    { label: "水电燃气", value: current.utilityTotal },
    { label: "进货", value: current.purchaseTotal },
    { label: "其他", value: current.otherTotal },
  ];
});

const statusLabel = computed(() =>
  selected.value
    ? LEDGER_STATUS_LABELS[selected.value.status] || selected.value.status
    : ""
);

const statusTone = computed<TagTone>(() =>
  selected.value
    ? LEDGER_STATUS_TONES[selected.value.status] || "gray"
    : "gray"
);

onShow(() => {
  load();
});

watch(month, () => {
  load();
});

async function load() {
  if (!requireLoginForPage()) {
    return;
  }
  try {
    const result = await reportApi.overview(month.value);
    overview.value = result;
    if (!result.schools.some((school) =>
      school.stalls.some((item) => item.stallId === selectedStallId.value)
    )) {
      selectedStallId.value =
        result.schools[0]?.stalls[0]?.stallId || 0;
    }
    await loadDailyRevenue();
  } catch (error) {
    const message = error instanceof Error ? error.message : "加载失败";
    uni.showToast({ title: message, icon: "none" });
  }
}

function selectStall(stallId: number) {
  selectedStallId.value = stallId;
  loadDailyRevenue();
}

/** 月 → 日：拉取所选档口当月日营收，作为报表的日维度明细 */
async function loadDailyRevenue() {
  const stall = selected.value;
  if (!stall) {
    dailyRevenue.value = [];
    return;
  }
  try {
    const result = await revenueApi.list({
      stallId: stall.stallId,
      month: month.value,
      page: 1,
      pageSize: 200,
    });
    dailyRevenue.value = (result.items || [])
      .filter((item) => item.status === "ACTIVE")
      .sort((a, b) => b.bizDate.localeCompare(a.bizDate));
  } catch (error) {
    dailyRevenue.value = [];
  }
}

function onMonthChange(event: PickerEvent) {
  month.value = event.detail.value;
}
</script>

<style scoped lang="scss">
.school-block {
  margin-top: 16rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid var(--line);
}

.school-head {
  margin-bottom: 8rpx;
}

.school-total {
  text-align: right;
}

.stall-row {
  padding-left: 12rpx;
  border-radius: 12rpx;
}

.stall-row-active {
  background: var(--brand-soft);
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
