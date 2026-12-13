<template>
  <view class="page">
    <view class="card">
      <view class="section-title">新增请假</view>

      <view class="field">
        <view class="field-label">员工</view>
        <picker
          mode="selector"
          :range="employees"
          range-key="name"
          :value="employeeIndex"
          @change="onEmployeeChange"
        >
          <view class="field-value">{{ employeeLabel }}</view>
        </picker>
      </view>

      <view class="grid-2">
        <view class="grid-item field">
          <view class="field-label">开始日期</view>
          <picker
            mode="date"
            :value="form.startDate"
            @change="onStartDate"
          >
            <view class="field-value">{{ form.startDate }}</view>
          </picker>
        </view>
        <view class="grid-item field">
          <view class="field-label">结束日期</view>
          <picker mode="date" :value="form.endDate" @change="onEndDate">
            <view class="field-value">{{ form.endDate }}</view>
          </picker>
        </view>
      </view>

      <view class="field">
        <view class="field-label">请假天数</view>
        <input
          v-model="form.days"
          class="input"
          type="digit"
          placeholder="1"
        />
      </view>

      <view class="field">
        <view class="field-label">请假类型</view>
        <view class="chips">
          <view
            v-for="item in leaveTypes"
            :key="item.value"
            class="chip"
            :class="{ on: form.leaveType === item.value }"
            @click="form.leaveType = item.value"
          >
            {{ item.label }}
          </view>
        </view>
      </view>

      <view class="field">
        <view class="field-label">事由</view>
        <input v-model="form.reason" class="input" placeholder="必填" />
      </view>

      <view class="note">
        无审批流：保存即生效，并立即重算该员工工资与本档口人工支出。
      </view>

      <button class="btn" :loading="saving" @click="save">保存请假</button>
    </view>

    <view class="card">
      <view class="row">
        <text class="section-title" style="margin: 0">请假记录</text>
        <text class="tiny">{{ leaves.length }} 条</text>
      </view>

      <view v-if="!leaves.length" class="empty">本月还没有请假记录</view>

      <view v-for="item in leaves" :key="item.id" class="list-item">
        <view>
          <view class="strong">
            {{ employeeNameById(item.employeeId) }} ·
            {{ leaveTypeLabel(item.leaveType) }}
          </view>
          <view class="tiny">
            {{ item.startDate }} ~ {{ item.endDate }} · {{ item.days }} 天
          </view>
          <view class="tiny">{{ item.reason }}</view>
        </view>
        <StatusTag
          :text="item.status === 'ACTIVE' ? '有效' : '已撤销'"
          :tone="item.status === 'ACTIVE' ? 'green' : 'gray'"
        />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import StatusTag from "@/components/StatusTag.vue";
import { ApiException } from "@/api/errors";
import { leaveApi } from "@/api/leave";
import { masterApi } from "@/api/master";
import { LEAVE_TYPE_LABELS } from "@/constants/labels";
import { useAuthStore } from "@/stores/auth";
import type { Employee, LeaveRecord, LeaveType } from "@/types/api";
import { currentMonth, todayISO } from "@/utils/format";
import { requireLoginForPage } from "@/utils/login-guard";

interface PickerEvent {
  detail: { value: string };
}

const auth = useAuthStore();
const employees = ref<Employee[]>([]);
const leaves = ref<LeaveRecord[]>([]);
const saving = ref(false);

const leaveTypes: Array<{ value: LeaveType; label: string }> = [
  { value: "PERSONAL", label: "事假" },
  { value: "SICK", label: "病假" },
  { value: "OTHER", label: "其他" },
];

const form = reactive({
  employeeId: 0,
  startDate: todayISO(),
  endDate: todayISO(),
  days: "1",
  leaveType: "PERSONAL" as LeaveType,
  reason: "",
});

const employeeIndex = computed(() => {
  const index = employees.value.findIndex(
    (employee) => employee.id === form.employeeId
  );
  return index >= 0 ? index : 0;
});

const employeeLabel = computed(
  () =>
    employees.value.find((employee) => employee.id === form.employeeId)?.name ||
    "请选择员工"
);

onShow(() => {
  load();
});

onPullDownRefresh(async () => {
  await load();
  uni.stopPullDownRefresh();
});

async function load() {
  if (!requireLoginForPage()) {
    return;
  }
  if (!auth.currentStall?.id) {
    return;
  }
  try {
    const [employeeResult, leaveResult] = await Promise.all([
      masterApi.employees(),
      leaveApi.list({
        stallId: auth.currentStall.id,
        month: currentMonth(),
        page: 1,
        pageSize: 50,
      }),
    ]);
    employees.value = employeeResult.items;
    leaves.value = leaveResult.items;
    if (!form.employeeId && employees.value.length) {
      form.employeeId = employees.value[0].id;
    }
  } catch (error) {
    showError(error);
  }
}

function onEmployeeChange(event: PickerEvent) {
  const employee = employees.value[Number(event.detail.value)];
  if (employee) {
    form.employeeId = employee.id;
  }
}

function onStartDate(event: PickerEvent) {
  form.startDate = event.detail.value;
  if (form.endDate < form.startDate) {
    form.endDate = form.startDate;
  }
  syncDays();
}

function onEndDate(event: PickerEvent) {
  form.endDate = event.detail.value;
  if (form.endDate < form.startDate) {
    form.endDate = form.startDate;
  }
  syncDays();
}

function syncDays() {
  const start = new Date(`${form.startDate}T00:00:00`).getTime();
  const end = new Date(`${form.endDate}T00:00:00`).getTime();
  const days = Math.max(1, Math.floor((end - start) / 86400000) + 1);
  form.days = String(days);
}

async function save() {
  if (!auth.currentStall?.id) {
    uni.showToast({ title: "未绑定档口", icon: "none" });
    return;
  }
  if (!form.employeeId) {
    uni.showToast({ title: "请选择员工", icon: "none" });
    return;
  }
  if (!form.reason.trim()) {
    uni.showToast({ title: "请填写事由", icon: "none" });
    return;
  }
  const days = Number(form.days);
  if (!Number.isFinite(days) || days <= 0) {
    uni.showToast({ title: "请假天数必须大于 0", icon: "none" });
    return;
  }

  saving.value = true;
  try {
    await leaveApi.create({
      employeeId: form.employeeId,
      stallId: auth.currentStall.id,
      startDate: form.startDate,
      endDate: form.endDate,
      days,
      leaveType: form.leaveType,
      reason: form.reason.trim(),
    });
    uni.showToast({ title: "已保存", icon: "success" });
    form.reason = "";
    await load();
  } catch (error) {
    showError(error);
  } finally {
    saving.value = false;
  }
}

function employeeNameById(id: number) {
  return (
    employees.value.find((employee) => employee.id === id)?.name || `员工 ${id}`
  );
}

function leaveTypeLabel(type: LeaveType) {
  return LEAVE_TYPE_LABELS[type];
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
.chips {
  display: flex;
  gap: 12rpx;
  margin-top: 8rpx;
}

.chip {
  padding: 10rpx 24rpx;
  border-radius: 999rpx;
  background: #fff;
  border: 1rpx solid var(--line);
  font-size: 22rpx;
  color: #6b7280;
}

.chip.on {
  background: var(--brand-soft);
  border-color: #bfe8cf;
  color: var(--brand-dark);
  font-weight: 650;
}
</style>
