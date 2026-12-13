<template>
  <view class="page">
    <view v-if="!isAdmin" class="card">
      <EmptyState text="仅管理员可管理员工" />
    </view>

    <template v-else>
      <view class="card">
        <view class="row">
          <view>
            <view class="section-title" style="margin: 0">员工管理</view>
            <view class="tiny">共 {{ list.length }} 人</view>
          </view>
          <button class="btn btn-sm" @click="toggleForm">
            {{ showForm ? "收起" : "新增员工" }}
          </button>
        </view>
      </view>

      <view v-if="showForm" class="card">
        <view class="section-title">
          {{ editingId ? "编辑员工" : "新增员工" }}
        </view>

        <view class="grid-2">
          <view class="grid-item field">
            <view class="field-label">工号</view>
            <view v-if="editingId" class="field-value">
              {{ form.code || "—" }}
            </view>
            <view v-else class="field-value muted">
              保存后自动生成 6 位工号
            </view>
          </view>
          <view class="grid-item field">
            <view class="field-label">姓名</view>
            <input
              v-model="form.name"
              class="input"
              placeholder="员工姓名"
              maxlength="20"
            />
          </view>
        </view>

        <view class="grid-2">
          <view class="grid-item field">
            <view class="field-label">手机号（负责人必填，仅联系/识别）</view>
            <input
              v-model="form.phone"
              class="input"
              type="number"
              placeholder="不用于登录"
              maxlength="20"
            />
          </view>
          <view class="grid-item field">
            <view class="field-label">入职日期</view>
            <picker
              v-if="!editingId"
              mode="date"
              :value="form.hireDate"
              @change="onHireDate"
            >
              <view class="field-value">{{ form.hireDate }}</view>
            </picker>
            <view v-else class="field-value">{{ form.hireDate }}</view>
          </view>
        </view>

        <view class="grid-2">
          <view class="grid-item field">
            <view class="field-label">所属档口</view>
            <picker
              v-if="!editingId"
              :range="stallNames"
              :value="stallIndex"
              @change="onStallChange"
            >
              <view class="field-value">
                {{ stallNames[stallIndex] || "请选择档口" }}
              </view>
            </picker>
            <view v-else class="field-value">
              {{ stallDisplay(form.stallId) }}
            </view>
          </view>
          <view class="grid-item field">
            <view class="field-label">月工资标准</view>
            <input
              v-model="form.monthlySalary"
              class="input"
              type="digit"
              placeholder="如 6000"
              :disabled="form.status === 'RESIGNED'"
            />
          </view>
        </view>

        <view v-if="editingId && form.status === 'ACTIVE'" class="field">
          <view class="field-label">调薪生效日期（工资有变化时生效）</view>
          <picker
            mode="date"
            :value="form.salaryEffectiveDate"
            :end="today"
            @change="onSalaryEffectiveDate"
          >
            <view class="field-value">{{ form.salaryEffectiveDate }}</view>
          </picker>
        </view>

        <view v-if="editingId" class="grid-2">
          <view class="grid-item field">
            <view class="field-label">状态</view>
            <picker
              mode="selector"
              :range="statusNames"
              :value="statusIndex"
              @change="onStatusChange"
            >
              <view class="field-value">{{ statusNames[statusIndex] }}</view>
            </picker>
          </view>
          <view v-if="form.status === 'RESIGNED'" class="grid-item field">
            <view class="field-label">离职日期</view>
            <picker
              mode="date"
              :value="form.leaveDate"
              :end="today"
              @change="onLeaveDate"
            >
              <view class="field-value">{{ form.leaveDate }}</view>
            </picker>
          </view>
        </view>

        <view class="field">
          <view class="field-label">备注（可选）</view>
          <input
            v-model="form.remark"
            class="input"
            placeholder="岗位、说明等"
            maxlength="60"
          />
        </view>

        <view v-if="form.status !== 'RESIGNED'" class="field">
          <view class="row">
            <view>
              <view class="field-label">设为档口负责人</view>
              <view class="tiny">
                负责人可用微信登录并录入所负责档口的每日营收；普通员工不登录
              </view>
            </view>
            <switch
              :checked="form.isManager"
              color="#2f7d5b"
              @change="onManagerChange"
            />
          </view>
        </view>

        <view
          v-if="form.isManager && form.status !== 'RESIGNED'"
          class="field"
        >
          <view class="field-label">负责档口（可多选）</view>
          <checkbox-group @change="onManagerStalls">
            <label
              v-for="item in stalls"
              :key="item.id"
              class="manager-option"
            >
              <checkbox
                :value="String(item.id)"
                :checked="form.managerStallIds.includes(item.id)"
                color="#2f7d5b"
              />
              <text class="tiny">{{ stallDisplay(item.id) }}</text>
              <text v-if="item.managerName" class="tiny manager-owner">
                （当前负责人：{{ item.managerName }}）
              </text>
            </label>
          </checkbox-group>
          <view class="tiny manager-rule">
            一个档口只能有一个负责人；选择已有负责人的档口会转交负责人。
          </view>
        </view>

        <view
          v-if="editingId && form.status === 'RESIGNED'"
          class="note"
        >
          保存后该员工将于离职日期停用账号并结束任职；历史工资、账本与报表保留。
        </view>

        <view class="form-actions">
          <button class="btn" :loading="saving" @click="submit">
            {{ editingId ? "保存修改" : "保存员工" }}
          </button>
          <button
            v-if="editingId"
            class="btn btn-secondary"
            @click="cancelEdit"
          >
            取消编辑
          </button>
        </view>
      </view>

      <view v-if="!list.length" class="card">
        <EmptyState text="暂无员工，点右上角新增" />
      </view>

      <view v-for="item in list" :key="item.id" class="card">
        <view class="row">
          <view>
            <view class="strong">
              {{ item.name }}
              <text class="tiny"> · {{ item.code }}</text>
            </view>
            <view class="tiny">
              {{ employeeStallText(item) }} · 入职
              {{ item.hireDate || "—" }}
            </view>
            <view v-if="item.isManager" class="tiny manager-badge">
              负责人 · {{ managerStallsText(item) }}
            </view>
          </view>
          <StatusTag
            :text="statusLabel(item.status)"
            :tone="item.status === 'ACTIVE' ? 'green' : 'gray'"
          />
        </view>

        <view class="divider" />

        <view class="row">
          <text class="tiny">手机号</text>
          <text class="tiny">{{ item.phone || "—" }}</text>
        </view>
        <view class="row" style="margin-top: 8rpx">
          <text class="tiny">月工资标准</text>
          <text class="tiny">
            {{ item.monthlySalary ? formatMoneyWithSymbol(item.monthlySalary) : "—" }}
          </text>
        </view>
        <view v-if="item.isManager" class="row" style="margin-top: 8rpx">
          <text class="tiny">登录验证码</text>
          <view class="row" style="gap: 12rpx">
            <text class="tiny code-text">{{ item.loginCode || "—" }}</text>
            <text
              v-if="item.loginCode"
              class="action-link"
              @click="copyCode(item.loginCode)"
            >
              复制
            </text>
          </view>
        </view>
        <view v-if="item.isManager" class="tiny code-hint">
          {{
            item.accountBound
              ? "该负责人已绑定微信，可直接微信登录"
              : "请把验证码发给负责人：微信登录后输入验证码"
          }}
        </view>
        <view class="row action-row" style="margin-top: 12rpx">
          <text class="action-link" @click.stop="startEdit(item)">编辑</text>
          <text class="delete-link" @click.stop="remove(item)">删除</text>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import EmptyState from "@/components/EmptyState.vue";
import StatusTag from "@/components/StatusTag.vue";
import { ApiException } from "@/api/errors";
import { masterApi } from "@/api/master";
import { useAuthStore } from "@/stores/auth";
import type { EmployeeDetail, EmployeeUpdate, Stall } from "@/types/api";
import { formatMoneyWithSymbol, todayISO } from "@/utils/format";
import { ensureSession, requireLoginForPage } from "@/utils/login-guard";

interface PickerEvent {
  detail: { value: string };
}

interface SwitchEvent {
  detail: { value: boolean };
}

interface CheckboxEvent {
  detail: { value: string[] };
}

const auth = useAuthStore();
const list = ref<EmployeeDetail[]>([]);
const stalls = ref<Stall[]>([]);
const showForm = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const today = todayISO();

const statusOptions = ["ACTIVE", "RESIGNED"] as const;
const statusNames = ["在职", "离职"];

const form = reactive({
  code: "",
  name: "",
  phone: "",
  hireDate: today,
  stallId: 0,
  monthlySalary: "",
  salaryEffectiveDate: today,
  status: "ACTIVE" as "ACTIVE" | "RESIGNED",
  leaveDate: today,
  remark: "",
  isManager: false,
  managerStallIds: [] as number[],
});

const statusIndex = computed(() => {
  const index = statusOptions.indexOf(form.status);
  return index >= 0 ? index : 0;
});

const isAdmin = computed(() => auth.role === "SUPER_ADMIN");

const stallNames = computed(() =>
  stalls.value.map(
    (stall) => `${stall.displayName || stall.name}（${stall.code}）`
  )
);

const stallIndex = computed(() => {
  const index = stalls.value.findIndex((stall) => stall.id === form.stallId);
  return index >= 0 ? index : 0;
});

onShow(async () => {
  if (!requireLoginForPage()) return;
  await ensureSession();
  if (!isAdmin.value) return;
  loadAll();
});

onPullDownRefresh(async () => {
  if (isAdmin.value) {
    await loadAll();
  }
  uni.stopPullDownRefresh();
});

async function loadAll() {
  try {
    const [stallResult, employeeResult] = await Promise.all([
      masterApi.stalls(),
      masterApi.manageEmployees(),
    ]);
    stalls.value = stallResult.items || [];
    list.value = employeeResult.items || [];
    if (!form.stallId && stalls.value.length) {
      const currentId = auth.currentStall?.id || 0;
      form.stallId =
        currentId && stalls.value.some((stall) => stall.id === currentId)
          ? currentId
          : stalls.value[0].id;
    }
  } catch (error) {
    showError(error);
  }
}

function resetForm() {
  editingId.value = null;
  form.code = "";
  form.name = "";
  form.phone = "";
  form.hireDate = today;
  form.stallId = auth.currentStall?.id || stalls.value[0]?.id || 0;
  form.monthlySalary = "";
  form.salaryEffectiveDate = today;
  form.status = "ACTIVE";
  form.leaveDate = today;
  form.remark = "";
  form.isManager = false;
  form.managerStallIds = [];
}

function toggleForm() {
  if (showForm.value) {
    cancelEdit();
    return;
  }
  resetForm();
  showForm.value = true;
}

function cancelEdit() {
  resetForm();
  showForm.value = false;
}

function startEdit(item: EmployeeDetail) {
  editingId.value = item.id;
  form.code = item.code;
  form.name = item.name;
  form.phone = item.phone || "";
  form.hireDate = item.hireDate || today;
  form.stallId = item.stallId || auth.currentStall?.id || stalls.value[0]?.id || 0;
  form.monthlySalary =
    item.monthlySalary != null ? String(Number(item.monthlySalary)) : "";
  form.salaryEffectiveDate = today;
  form.status = item.status === "RESIGNED" ? "RESIGNED" : "ACTIVE";
  form.leaveDate = item.leaveDate || today;
  form.remark = item.remark || "";
  form.isManager = form.status === "RESIGNED" ? false : !!item.isManager;
  form.managerStallIds = (item.managerStallIds || []).map(Number);
  showForm.value = true;
}

function stallDisplay(stallId: number): string {
  const stall = stalls.value.find((item) => Number(item.id) === Number(stallId));
  if (!stall) return "—";
  return stall.displayName || stall.name;
}

function onHireDate(event: PickerEvent) {
  form.hireDate = event.detail.value;
}

function onSalaryEffectiveDate(event: PickerEvent) {
  form.salaryEffectiveDate = event.detail.value;
}

function onStatusChange(event: PickerEvent) {
  const status = statusOptions[Number(event.detail.value)];
  if (status) {
    form.status = status;
    if (status === "RESIGNED") {
      form.isManager = false;
    }
  }
}

function onLeaveDate(event: PickerEvent) {
  form.leaveDate = event.detail.value;
}

function onStallChange(event: PickerEvent) {
  const index = Number(event.detail.value);
  const stall = stalls.value[index];
  if (stall) {
    form.stallId = stall.id;
  }
}

function onManagerChange(event: Event) {
  const detail = (event as unknown as SwitchEvent).detail;
  form.isManager = !!detail?.value;
  if (form.isManager && !form.managerStallIds.length && form.stallId) {
    form.managerStallIds = [form.stallId];
  }
}

function onManagerStalls(event: Event) {
  const detail = (event as unknown as CheckboxEvent).detail;
  form.managerStallIds = (detail?.value || []).map(Number);
}

function managerStallsText(item: EmployeeDetail): string {
  const ids = item.managerStallIds || [];
  if (!ids.length) return "未指定档口";
  return ids.map((id) => stallDisplay(id)).join("、");
}

function employeeStallText(item: EmployeeDetail): string {
  if (item.stallId) {
    const display = stallDisplay(item.stallId);
    if (display !== "—") return display;
  }
  return item.stallName || "未分配档口";
}

async function submit() {
  if (saving.value) return;
  const name = form.name.trim();
  if (!name) {
    uni.showToast({ title: "请填写姓名", icon: "none" });
    return;
  }
  if (!form.stallId) {
    uni.showToast({ title: "请选择档口", icon: "none" });
    return;
  }
  const resignedEdit = !!editingId.value && form.status === "RESIGNED";
  if (!resignedEdit && form.monthlySalary === "") {
    uni.showToast({ title: "请填写月工资标准", icon: "none" });
    return;
  }
  const salary = Number(form.monthlySalary || 0);
  if (!Number.isFinite(salary) || salary < 0) {
    uni.showToast({ title: "月工资标准不正确", icon: "none" });
    return;
  }
  if (form.isManager && !form.phone.trim()) {
    uni.showToast({
      title: "档口负责人必须填写手机号（仅用于识别）",
      icon: "none",
    });
    return;
  }
  if (form.isManager && !form.managerStallIds.length) {
    uni.showToast({ title: "请选择负责人负责的档口", icon: "none" });
    return;
  }
  if (editingId.value && form.status === "RESIGNED") {
    if (!form.leaveDate) {
      uni.showToast({ title: "请选择离职日期", icon: "none" });
      return;
    }
    if (form.leaveDate < form.hireDate) {
      uni.showToast({ title: "离职日期不能早于入职日期", icon: "none" });
      return;
    }
    if (form.leaveDate > today) {
      uni.showToast({ title: "离职日期不能晚于今天", icon: "none" });
      return;
    }
  }

  saving.value = true;
  try {
    if (editingId.value) {
      const payload: EmployeeUpdate = {
        name,
        phone: form.phone.trim(),
        monthlySalary: form.status === "RESIGNED" ? undefined : salary,
        salaryEffectiveDate: form.salaryEffectiveDate,
        remark: form.remark.trim(),
        status: form.status,
        leaveDate:
          form.status === "RESIGNED" ? form.leaveDate : undefined,
        isManager: form.isManager,
        managerStallIds: form.isManager ? form.managerStallIds : [],
      };
      await masterApi.updateEmployee(editingId.value, payload);
      uni.showToast({ title: "已保存", icon: "success" });
    } else {
      const created = await masterApi.createEmployee({
        name,
        phone: form.phone.trim() || undefined,
        hireDate: form.hireDate,
        stallId: form.stallId,
        monthlySalary: salary,
        remark: form.remark.trim() || undefined,
        isManager: form.isManager,
        managerStallIds: form.isManager ? form.managerStallIds : [],
      });
      if (created.loginCode) {
        uni.showModal({
          title: "负责人登录验证码",
          content: `请把验证码 ${created.loginCode} 发给负责人。负责人微信登录后输入该验证码即可绑定账号。`,
          showCancel: false,
        });
      } else {
        uni.showToast({ title: "员工已保存", icon: "success" });
      }
    }
    resetForm();
    showForm.value = false;
    await loadAll();
  } catch (error) {
    showError(error);
  } finally {
    saving.value = false;
  }
}

async function remove(item: EmployeeDetail) {
  const confirmed = await new Promise<boolean>((resolve) => {
    uni.showModal({
      title: "删除员工",
      content: `确定删除 ${item.name}（${item.code}）？任职记录会一并删除，已有请假记录的员工不能删除。`,
      success: (res) => resolve(!!res.confirm),
      fail: () => resolve(false),
    });
  });
  if (!confirmed) return;
  try {
    await masterApi.deleteEmployee(item.id);
    uni.showToast({ title: "已删除", icon: "success" });
    await loadAll();
  } catch (error) {
    showError(error);
  }
}

function statusLabel(status: string): string {
  if (status === "RESIGNED" || status === "LEFT") return "离职";
  if (status === "INACTIVE" || status === "DISABLED") return "停用";
  return "在职";
}

function copyCode(code?: string | null) {
  if (!code) return;
  uni.setClipboardData({
    data: code,
    success: () => {
      uni.showToast({ title: "验证码已复制", icon: "none" });
    },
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
.save-btn {
  margin-top: 20rpx;
}

.form-actions {
  display: flex;
  gap: 16rpx;
  margin-top: 20rpx;
}

.form-actions .btn {
  flex: 1;
}

.action-row {
  justify-content: flex-end;
  gap: 28rpx;
}

.action-link {
  color: var(--brand-dark);
  font-size: 22rpx;
}

.delete-link {
  color: var(--danger);
  font-size: 22rpx;
}

.manager-option {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 10rpx 0;
  flex-wrap: wrap;
}

.manager-owner {
  color: var(--warning);
}

.manager-rule {
  margin-top: 8rpx;
}

.manager-badge {
  color: var(--brand-dark);
  margin-top: 6rpx;
}

.code-text {
  font-weight: 700;
  letter-spacing: 2rpx;
}

.code-hint {
  margin-top: 6rpx;
}
</style>
