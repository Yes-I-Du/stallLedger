<template>
  <view class="page">
    <view class="card">
      <view class="section-title">需求信息</view>
      <view class="grid-2">
        <view class="grid-item field">
          <view class="field-label">需求日期</view>
          <picker
            mode="date"
            :value="form.needDate"
            :start="today"
            @change="onNeedDate"
          >
            <view class="field-value">{{ form.needDate }}</view>
          </picker>
        </view>
        <view class="grid-item field">
          <view class="field-label">期望到货</view>
          <picker
            mode="date"
            :value="form.expectedDate"
            :start="today"
            @change="onExpectedDate"
          >
            <view class="field-value">{{ form.expectedDate }}</view>
          </picker>
        </view>
      </view>
      <view class="field">
        <view class="field-label">说明（可选）</view>
        <input
          v-model="form.remark"
          class="input"
          placeholder="如：周末备货"
        />
      </view>
    </view>

    <view class="card">
      <view class="row">
        <text class="section-title" style="margin: 0">食材明细</text>
        <text class="tiny">{{ form.items.length }} 项 · 全部必填</text>
      </view>

      <view
        v-for="(item, index) in form.items"
        :key="index"
        class="item-box"
      >
        <view class="row">
          <text class="tiny">第 {{ index + 1 }} 项</text>
          <text
            v-if="form.items.length > 1"
            class="remove"
            @click="removeItem(index)"
          >
            删除
          </text>
        </view>

        <input
          v-model="item.name"
          class="input item-name"
          placeholder="食材名称，如：土豆"
        />

        <view class="item-row">
          <input
            v-model="item.quantity"
            class="input"
            type="digit"
            placeholder="数量 *"
          />
          <picker
            class="unit-field"
            mode="selector"
            :range="UNIT_OPTIONS"
            :value="unitIndex(item)"
            @change="onUnitChange(index, $event)"
          >
            <view class="input unit-picker">
              <text>{{ item.unit }}</text>
              <text class="unit-arrow">▾</text>
            </view>
          </picker>
          <input
            v-model="item.estPrice"
            class="input"
            type="digit"
            placeholder="预估单价 *"
          />
        </view>

        <input
          v-if="item.unit === OTHER_UNIT"
          v-model="item.customUnit"
          class="input unit-custom"
          placeholder="请填写单位，如：盒 *"
        />

        <view class="tiny" style="text-align: right">
          小计 {{ formatMoneyWithSymbol(itemTotal(item)) }}
        </view>
      </view>

      <button class="btn btn-secondary" @click="addItem">+ 添加食材</button>
    </view>

    <view class="card card-flat">
      <view class="row">
        <text class="muted">预估合计</text>
        <text class="amount-sm">{{ formatMoneyWithSymbol(total) }}</text>
      </view>
      <view class="note">
        提交后由学校统一采购；实际金额由管理员/超管回填，计入本档口当月学校进货支出。
      </view>
    </view>

    <button class="btn" :loading="saving" @click="submit">
      提交学校采购
    </button>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { ApiException } from "@/api/errors";
import { purchaseApi } from "@/api/purchase";
import { useAuthStore } from "@/stores/auth";
import { requireLoginForPage } from "@/utils/login-guard";
import type { PurchaseItem } from "@/types/api";
import {
  addDays,
  formatMoneyWithSymbol,
  todayISO,
} from "@/utils/format";

interface PickerEvent {
  detail: { value: string };
}

interface EditableItem {
  name: string;
  quantity: string;
  unit: string;
  customUnit: string;
  estPrice: string;
}

/** 常用单位；选「其他」时手填 */
const UNIT_OPTIONS = [
  "g",
  "kg",
  "斤",
  "两",
  "件",
  "箱",
  "包",
  "袋",
  "瓶",
  "桶",
  "盒",
  "其他",
];
const OTHER_UNIT = "其他";

const auth = useAuthStore();
const today = todayISO();
const saving = ref(false);

function newItem(): EditableItem {
  return { name: "", quantity: "", unit: "kg", customUnit: "", estPrice: "" };
}

const form = reactive({
  needDate: addDays(today, 1),
  expectedDate: addDays(today, 1),
  remark: "",
  items: [newItem()] as EditableItem[],
});

const total = computed(() =>
  form.items.reduce((sum, item) => sum + itemTotal(item), 0)
);

function itemTotal(item: EditableItem): number {
  return Number(item.quantity || 0) * Number(item.estPrice || 0);
}

function addItem() {
  form.items.push(newItem());
}

function unitIndex(item: EditableItem): number {
  const index = UNIT_OPTIONS.indexOf(item.unit);
  return index >= 0 ? index : UNIT_OPTIONS.indexOf("kg");
}

function onUnitChange(index: number, event: PickerEvent) {
  const unit = UNIT_OPTIONS[Number(event.detail.value)];
  if (unit) {
    form.items[index].unit = unit;
    if (unit !== OTHER_UNIT) {
      form.items[index].customUnit = "";
    }
  }
}

/** 选「其他」时取手填单位，否则取选择值 */
function resolvedUnit(item: EditableItem): string {
  return item.unit === OTHER_UNIT
    ? item.customUnit.trim()
    : item.unit.trim();
}

function removeItem(index: number) {
  if (form.items.length <= 1) {
    uni.showToast({ title: "至少保留一项", icon: "none" });
    return;
  }
  form.items.splice(index, 1);
}

function onNeedDate(event: PickerEvent) {
  form.needDate = event.detail.value;
}

function onExpectedDate(event: PickerEvent) {
  form.expectedDate = event.detail.value;
}

onShow(() => {
  requireLoginForPage();
});

async function submit() {
  if (!requireLoginForPage()) {
    return;
  }
  if (!auth.currentStall?.id) {
    uni.showToast({ title: "未绑定档口", icon: "none" });
    return;
  }

  for (const item of form.items) {
    if (!item.name.trim()) {
      uni.showToast({ title: "请填写食材名称", icon: "none" });
      return;
    }
    const quantity = Number(item.quantity);
    if (
      !item.quantity.trim() ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      uni.showToast({ title: "请填写大于 0 的数量", icon: "none" });
      return;
    }
    if (!resolvedUnit(item)) {
      uni.showToast({ title: "请选择或填写单位", icon: "none" });
      return;
    }
    if (!item.estPrice.trim()) {
      uni.showToast({ title: "请填写预估单价", icon: "none" });
      return;
    }
    const price = Number(item.estPrice);
    if (!Number.isFinite(price) || price < 0) {
      uni.showToast({ title: "预估单价不正确", icon: "none" });
      return;
    }
  }

  const ok = await confirm("提交报单", "提交后由学校统一采购，确认提交？");
  if (!ok) {
    return;
  }

  saving.value = true;
  try {
    const items: PurchaseItem[] = form.items.map((item) => ({
      name: item.name.trim(),
      quantity: item.quantity,
      unit: resolvedUnit(item),
      estPrice: Number(item.estPrice).toFixed(2),
      estAmount: itemTotal(item).toFixed(2),
    }));

    const created = await purchaseApi.create({
      stallId: auth.currentStall.id,
      needDate: form.needDate,
      expectedDate: form.expectedDate,
      remark: form.remark.trim(),
      items,
    });
    await purchaseApi.submit(created.id);

    uni.showToast({ title: "已提交", icon: "success" });
    setTimeout(() => {
      uni.navigateBack();
    }, 500);
  } catch (error) {
    showError(error);
  } finally {
    saving.value = false;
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
        : "提交失败";
  uni.showToast({ title: message, icon: "none" });
}
</script>

<style scoped lang="scss">
.item-box {
  background: #f7f8fa;
  border-radius: 18rpx;
  padding: 20rpx;
  margin-bottom: 16rpx;
}

.item-name {
  margin: 12rpx 0 8rpx;
  font-weight: 600;
}

.item-row {
  display: flex;
  gap: 12rpx;
}

.item-row .input {
  flex: 1;
  background: #fff;
  border-radius: 12rpx;
  padding: 14rpx 16rpx;
}

.unit-field {
  flex: 1;
  min-width: 0;
}

.unit-picker {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--ink);
}

.unit-arrow {
  font-size: 18rpx;
  color: var(--muted);
  margin-left: 6rpx;
}

.unit-custom {
  margin-top: 10rpx;
  background: #fff;
  border-radius: 12rpx;
  padding: 14rpx 16rpx;
}

.remove {
  color: var(--danger);
  font-size: 22rpx;
}
</style>
