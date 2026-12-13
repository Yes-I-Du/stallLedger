<template>
  <view class="page">
    <view class="row head">
      <view>
        <view class="head-title">进货报单</view>
        <view class="tiny">{{ stallName }} · 学校统一采购</view>
      </view>
      <button class="btn btn-sm" @click="goCreate">新建报单</button>
    </view>

    <LoginPrompt v-if="!loggedIn" />

    <view v-if="loggedIn" class="filter-row">
      <view
        v-for="item in filters"
        :key="item.value"
        class="filter-chip"
        :class="{ on: status === item.value }"
        @click="status = item.value"
      >
        {{ item.label }}
      </view>
    </view>

    <view v-if="loggedIn && !filtered.length" class="card">
      <EmptyState text="暂无报单，点右上角新建" />
    </view>

    <view
      v-for="item in loggedIn ? filtered : []"
      :key="item.id"
      class="card"
      @click="openDetail(item)"
    >
      <view class="row">
        <view>
          <view class="strong">{{ item.requestNo }}</view>
          <view class="tiny">
            需求 {{ item.needDate }} · {{ item.items?.length || 0 }} 项
          </view>
        </view>
        <StatusTag
          :text="statusLabel(item.status)"
          :tone="statusTone(item.status)"
        />
      </view>

      <view class="divider" />

      <view class="row">
        <view>
          <view class="tiny">预估</view>
          <view class="amount-sm">
            {{ formatMoneyWithSymbol(item.totalEstAmount) }}
          </view>
        </view>
        <view style="text-align: right">
          <view class="tiny">实际</view>
          <view class="amount-sm">
            {{
              Number(item.totalActualAmount) > 0
                ? formatMoneyWithSymbol(item.totalActualAmount)
                : "待回填"
            }}
          </view>
        </view>
      </view>

      <view v-if="item.status === 'DRAFT'" class="row" style="margin-top: 16rpx">
        <button
          class="btn btn-sm btn-secondary"
          @click.stop="submitRequest(item)"
        >
          提交学校采购
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import EmptyState from "@/components/EmptyState.vue";
import LoginPrompt from "@/components/LoginPrompt.vue";
import StatusTag from "@/components/StatusTag.vue";
import { ApiException } from "@/api/errors";
import { purchaseApi } from "@/api/purchase";
import {
  PURCHASE_STATUS_LABELS,
  PURCHASE_STATUS_TONES,
} from "@/constants/labels";
import { useAuthStore } from "@/stores/auth";
import { requireLogin } from "@/utils/login-guard";
import type {
  PurchaseRequest,
  PurchaseStatus,
  TagTone,
} from "@/types/api";
import { formatMoneyWithSymbol } from "@/utils/format";

type FilterValue = "ALL" | PurchaseStatus;

const filters: Array<{ label: string; value: FilterValue }> = [
  { label: "全部", value: "ALL" },
  { label: "待确认", value: "SUBMITTED" },
  { label: "已采购", value: "PURCHASED" },
  { label: "已计入", value: "POSTED" },
];

const auth = useAuthStore();
const list = ref<PurchaseRequest[]>([]);
const status = ref<FilterValue>("ALL");
const loggedIn = computed(() => auth.isLoggedIn);

const stallName = computed(
  () =>
    auth.currentStall?.displayName ||
    auth.currentStall?.name ||
    "未绑定档口"
);

const filtered = computed(() => {
  const value = status.value;
  if (value === "ALL") {
    return list.value;
  }
  return list.value.filter((item) => item.status === value);
});

onShow(() => {
  if (!auth.isLoggedIn) {
    list.value = [];
    return;
  }
  load();
});

onPullDownRefresh(async () => {
  if (auth.isLoggedIn) {
    await load();
  }
  uni.stopPullDownRefresh();
});

async function load() {
  if (!auth.isLoggedIn || !auth.currentStall?.id) {
    return;
  }
  try {
    const result = await purchaseApi.list({
      stallId: auth.currentStall.id,
      page: 1,
      pageSize: 50,
    });
    list.value = result.items;
  } catch (error) {
    showError(error);
  }
}

function statusLabel(value: PurchaseStatus) {
  return PURCHASE_STATUS_LABELS[value];
}

function statusTone(value: PurchaseStatus): TagTone {
  return PURCHASE_STATUS_TONES[value];
}

function goCreate() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/purchase/create" });
}

function openDetail(item: PurchaseRequest) {
  if (!requireLogin()) return;
  uni.navigateTo({ url: `/pages/purchase/detail?id=${item.id}` });
}

async function submitRequest(item: PurchaseRequest) {
  const ok = await confirm("提交报单", "提交后由学校统一采购，确认提交？");
  if (!ok) {
    return;
  }
  try {
    await purchaseApi.submit(item.id);
    uni.showToast({ title: "已提交", icon: "success" });
    await load();
  } catch (error) {
    showError(error);
  }
}

function confirm(title: string, content: string): Promise<boolean> {
  return new Promise((resolve) => {
    uni.showModal({
      title,
      content,
      success: (res) => resolve(!!res.confirm),
      fail: () => resolve(false),
    });
  });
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
.head {
  margin-bottom: 20rpx;
}

.head-title {
  font-size: 36rpx;
  font-weight: 750;
}

.filter-row {
  display: flex;
  gap: 12rpx;
  margin-bottom: 20rpx;
  flex-wrap: wrap;
}

.filter-chip {
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  background: #fff;
  border: 1rpx solid var(--line);
  font-size: 22rpx;
  color: #6b7280;
}

.filter-chip.on {
  background: var(--brand-soft);
  border-color: #bfe8cf;
  color: var(--brand-dark);
  font-weight: 650;
}
</style>
