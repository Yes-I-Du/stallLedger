<template>
  <view class="page">
    <view v-if="!isAdmin" class="card">
      <EmptyState text="仅管理员可管理学校与档口" />
    </view>

    <template v-else>
      <view class="card">
        <view class="row">
          <view>
            <view class="section-title" style="margin: 0">学校与档口</view>
            <view class="tiny">
              {{ schools.length }} 所学校 · {{ stalls.length }} 个档口
            </view>
          </view>
          <button class="btn btn-sm" @click="toggleSchoolForm">
            {{ showSchoolForm ? "收起" : "新增学校" }}
          </button>
        </view>
      </view>

      <view class="card">
        <view class="section-title" style="margin: 0">抽点模式说明</view>
        <view class="tiny mode-line">
          18 大包：抽点包含水费、电费、燃气费，支出录入时这三项不可填。
        </view>
        <view class="tiny mode-line">
          13 模式：抽点仅按比例计算，水费、电费、燃气费需在支出中单独录入。
        </view>
        <view class="tiny mode-line">
          抽点设置仅管理员可改；保存后从本月起生效，历史月份账本不受影响。
        </view>
      </view>

      <view v-if="showSchoolForm" class="card">
        <view class="section-title">
          {{ editingSchoolId ? "编辑学校" : "新增学校" }}
        </view>

        <view class="grid-2">
          <view class="grid-item field">
            <view class="field-label">学校名称</view>
            <input
              v-model="schoolForm.name"
              class="input"
              placeholder="如 商业大学"
              maxlength="30"
            />
          </view>
          <view class="grid-item field">
            <view class="field-label">学校编码</view>
            <input
              v-model="schoolForm.code"
              class="input"
              placeholder="如 DEMO"
              maxlength="20"
            />
          </view>
        </view>

        <view class="tiny">
          新建学校默认 18 大包 / 18%；保存后可在学校卡片点「抽点设置」修改模式与比例。
        </view>

        <button class="btn save-btn" :loading="savingSchool" @click="submitSchool">
          {{ editingSchoolId ? "保存修改" : "保存学校" }}
        </button>
      </view>

      <view v-if="!schools.length" class="card">
        <EmptyState text="暂无学校，请先新增" />
      </view>

      <view v-for="school in schools" :key="school.id" class="card">
        <view class="row">
          <view>
            <view class="strong">{{ school.name }}</view>
            <view class="tiny">
              {{ school.code }} · {{ modeText(school) }}
            </view>
            <view class="tiny">
              {{ school.status === "INACTIVE" ? "已停业" : "营业中" }}
            </view>
          </view>
          <view class="school-actions">
            <button class="btn btn-sm" @click="toggleStallForm(school.id)">
              新增档口
            </button>
            <text class="action-link" @click="editSchool(school)">
              编辑学校
            </text>
            <text class="action-link" @click="openCommissionForm(school)">
              抽点设置
            </text>
            <text class="action-link" @click="toggleSchoolStatus(school)">
              {{ school.status === "INACTIVE" ? "恢复营业" : "停业" }}
            </text>
          </view>
        </view>

        <view
          v-if="commissionForm.schoolId === school.id"
          class="sub-form"
        >
          <view class="field-label" style="margin-bottom: 12rpx">
            抽点设置
          </view>
          <view class="grid-2">
            <view class="grid-item field">
              <view class="field-label">抽点模式</view>
              <picker
                :range="modeLabels"
                :value="commissionModeIndex"
                @change="onCommissionMode"
              >
                <view class="field-value">
                  {{ modeLabels[commissionModeIndex] }}
                </view>
              </picker>
            </view>
            <view class="grid-item field">
              <view class="field-label">抽点比例（%）</view>
              <input
                v-model="commissionForm.commissionRate"
                class="input"
                type="digit"
                placeholder="如 18"
              />
            </view>
          </view>
          <view class="tiny">{{ commissionModeHint }}</view>
          <view class="tiny">
            保存后从本月起生效，历史月份账本不受影响。
          </view>
          <button
            class="btn save-btn"
            :loading="savingCommission"
            @click="submitCommission(school)"
          >
            保存抽点设置
          </button>
        </view>

        <view v-if="showStallFormId === school.id" class="sub-form">
          <view class="field-label" style="margin-bottom: 12rpx">
            {{ editingStallId ? "编辑档口" : "新增档口" }}
          </view>
          <view class="grid-2">
            <view class="grid-item field">
              <view class="field-label">食堂名称</view>
              <input
                v-model="stallForm.canteen"
                class="input"
                placeholder="如 一食堂"
                maxlength="30"
              />
            </view>
            <view class="grid-item field">
              <view class="field-label">档口名称</view>
              <input
                v-model="stallForm.name"
                class="input"
                placeholder="如 3 号档口"
                maxlength="30"
              />
            </view>
          </view>
          <view class="grid-2">
            <view class="grid-item field">
              <view class="field-label">档口编码</view>
              <input
                v-model="stallForm.code"
                class="input"
                placeholder="如 1-3"
                maxlength="20"
              />
            </view>
            <view class="grid-item field">
              <view class="field-label">状态</view>
              <picker
                :range="statusLabels"
                :value="stallStatusIndex"
                @change="onStallStatus"
              >
                <view class="field-value">
                  {{ statusLabels[stallStatusIndex] }}
                </view>
              </picker>
            </view>
          </view>
          <button
            class="btn save-btn"
            :loading="savingStall"
            @click="submitStall(school.id)"
          >
            {{ editingStallId ? "保存修改" : "保存档口" }}
          </button>
        </view>

        <view v-if="!stallsOf(school.id).length" class="empty tiny">
          暂无档口
        </view>

        <view
          v-for="item in stallsOf(school.id)"
          :key="item.id"
          class="stall-block"
        >
          <view class="row">
            <view>
              <view class="strong">
                {{ item.displayName || item.name }}
              </view>
              <view class="tiny">
                {{ item.code }} ·
                {{ item.status === "OPEN" ? "营业中" : "已停业" }}
              </view>
              <view class="tiny manager-line">
                负责人：{{ item.managerName || "未设置" }}
              </view>
            </view>
            <view class="row-actions">
              <text class="action-link" @click="editStall(item)">
                编辑档口
              </text>
              <text class="action-link" @click="openManagerForm(item)">
                {{ item.managerName ? "更换负责人" : "设置负责人" }}
              </text>
              <text
                v-if="item.managerName"
                class="action-link danger"
                @click="clearManager(item)"
              >
                清除负责人
              </text>
              <text class="action-link" @click="toggleStallStatus(item)">
                {{ item.status === "OPEN" ? "停业" : "恢复营业" }}
              </text>
            </view>
          </view>

          <view v-if="managerForm.stallId === item.id" class="sub-form">
            <view class="grid-2">
              <view class="grid-item field">
                <view class="field-label">负责人姓名</view>
                <input
                  v-model="managerForm.name"
                  class="input"
                  placeholder="姓名"
                  maxlength="20"
                />
              </view>
              <view class="grid-item field">
                <view class="field-label">手机号（联系/识别）</view>
                <input
                  v-model="managerForm.phone"
                  class="input"
                  type="number"
                  placeholder="不用于登录"
                  maxlength="20"
                />
              </view>
            </view>
            <view class="tiny">
              保存后会生成 6 位登录验证码；负责人用微信登录后输入验证码即可绑定账号。
            </view>
            <button
              class="btn save-btn"
              :loading="savingManager"
              @click="submitManager(item)"
            >
              保存负责人
            </button>
          </view>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import EmptyState from "@/components/EmptyState.vue";
import { ApiException } from "@/api/errors";
import { masterApi } from "@/api/master";
import { useAuthStore } from "@/stores/auth";
import type { School, Stall } from "@/types/api";
import { currentMonth } from "@/utils/format";
import { ensureSession, requireLoginForPage } from "@/utils/login-guard";

interface PickerEvent {
  detail: { value: string };
}

const auth = useAuthStore();
const isAdmin = computed(() => auth.role === "SUPER_ADMIN");

const schools = ref<School[]>([]);
const stalls = ref<Stall[]>([]);

const showSchoolForm = ref(false);
const editingSchoolId = ref(0);
const savingSchool = ref(false);
const schoolForm = reactive({
  code: "",
  name: "",
});

const modeLabels = [
  "18 大包（水电燃气含在抽点内）",
  "13 模式（水电燃气另计）",
];
const commissionForm = reactive({
  schoolId: 0,
  commissionMode: "18" as "18" | "13",
  commissionRate: "",
  effectiveMonth: currentMonth(),
});
const savingCommission = ref(false);
const commissionModeIndex = computed(() =>
  commissionForm.commissionMode === "13" ? 1 : 0
);
const commissionModeHint = computed(() =>
  commissionForm.commissionMode === "13"
    ? "13 模式：水费、电费、燃气费需在支出中单独录入。"
    : "18 大包：水费、电费、燃气费包含在抽点内，支出录入时会隐藏。"
);

const showStallFormId = ref(0);
const editingStallId = ref(0);
const savingStall = ref(false);
const stallForm = reactive({
  canteen: "",
  name: "",
  code: "",
  status: "OPEN" as "OPEN" | "CLOSED",
});
const statusLabels = ["营业中", "已停业"];
const stallStatusIndex = computed(() =>
  stallForm.status === "CLOSED" ? 1 : 0
);

const managerForm = reactive({
  stallId: 0,
  name: "",
  phone: "",
});
const savingManager = ref(false);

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
    const [schoolResult, stallResult] = await Promise.all([
      masterApi.schools(),
      masterApi.stalls(),
    ]);
    schools.value = schoolResult.items || [];
    stalls.value = stallResult.items || [];
  } catch (error) {
    showError(error);
  }
}

function stallsOf(schoolId: number): Stall[] {
  return stalls.value.filter(
    (item) => Number(item.schoolId) === Number(schoolId)
  );
}

function modeText(school: School): string {
  const rate =
    school.commissionRate ??
    (school.commissionMode === "13" ? 13 : 18);
  const since = school.commissionEffectiveMonth
    ? `，${school.commissionEffectiveMonth} 起`
    : "";
  if (school.commissionMode === "13") {
    return `13 模式 · ${rate}%（水电燃气另计${since}）`;
  }
  return `18 大包 · ${rate}%（水电燃气含在抽点内${since}）`;
}

function resetSchoolForm() {
  schoolForm.name = "";
  schoolForm.code = "";
}

function toggleSchoolForm() {
  if (showSchoolForm.value) {
    showSchoolForm.value = false;
    editingSchoolId.value = 0;
    resetSchoolForm();
    return;
  }
  editingSchoolId.value = 0;
  resetSchoolForm();
  showSchoolForm.value = true;
  showStallFormId.value = 0;
  editingStallId.value = 0;
  commissionForm.schoolId = 0;
}

function editSchool(school: School) {
  editingSchoolId.value = school.id;
  schoolForm.name = school.name;
  schoolForm.code = school.code;
  showSchoolForm.value = true;
  showStallFormId.value = 0;
  editingStallId.value = 0;
  commissionForm.schoolId = 0;
}

function openCommissionForm(school: School) {
  if (commissionForm.schoolId === school.id) {
    commissionForm.schoolId = 0;
    return;
  }
  commissionForm.schoolId = school.id;
  commissionForm.commissionMode =
    school.commissionMode === "13" ? "13" : "18";
  commissionForm.commissionRate =
    school.commissionRate != null ? String(school.commissionRate) : "";
  commissionForm.effectiveMonth = currentMonth();
  showSchoolForm.value = false;
  showStallFormId.value = 0;
  editingStallId.value = 0;
  managerForm.stallId = 0;
}

function onCommissionMode(event: PickerEvent) {
  commissionForm.commissionMode =
    Number(event.detail.value) === 1 ? "13" : "18";
  commissionForm.commissionRate = Number(commissionForm.commissionMode).toString();
}

async function submitCommission(school: School) {
  if (savingCommission.value) return;
  const rate = Number(commissionForm.commissionRate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    uni.showToast({ title: "抽点比例不正确", icon: "none" });
    return;
  }

  savingCommission.value = true;
  try {
    await masterApi.updateSchool(school.id, {
      commissionMode: commissionForm.commissionMode,
      commissionRate: rate,
      effectiveMonth: currentMonth(),
    });
    uni.showToast({
      title: "抽点设置已保存，从本月起生效",
      icon: "none",
    });
    commissionForm.schoolId = 0;
    await loadAll();
    // 刷新当前档口的抽点信息，让支出录入页立即按新模式显示
    try {
      await auth.fetchMe({ quiet: true });
    } catch {
      // 静默失败，不阻断抽点设置保存
    }
  } catch (error) {
    showError(error);
  } finally {
    savingCommission.value = false;
  }
}

async function submitSchool() {
  if (savingSchool.value) return;
  const name = schoolForm.name.trim();
  const code = schoolForm.code.trim();
  if (!name) {
    uni.showToast({ title: "请填写学校名称", icon: "none" });
    return;
  }
  if (!code) {
    uni.showToast({ title: "请填写学校编码", icon: "none" });
    return;
  }
  savingSchool.value = true;
  try {
    if (editingSchoolId.value) {
      await masterApi.updateSchool(editingSchoolId.value, { code, name });
      uni.showToast({ title: "学校已更新", icon: "success" });
    } else {
      await masterApi.createSchool({
        code,
        name,
        commissionMode: "18",
        commissionRate: 18,
      });
      uni.showToast({ title: "学校已保存", icon: "success" });
    }
    editingSchoolId.value = 0;
    resetSchoolForm();
    showSchoolForm.value = false;
    await loadAll();
  } catch (error) {
    showError(error);
  } finally {
    savingSchool.value = false;
  }
}

async function toggleSchoolStatus(school: School) {
  const nextStatus = school.status === "INACTIVE" ? "ACTIVE" : "INACTIVE";
  const confirmed = await new Promise<boolean>((resolve) => {
    uni.showModal({
      title: nextStatus === "INACTIVE" ? "学校停业" : "恢复营业",
      content:
        nextStatus === "INACTIVE"
          ? `确定将 ${school.name} 设为停业？停业后仍保留历史数据，可随时恢复营业。`
          : `确定恢复 ${school.name} 营业？`,
      success: (res) => resolve(!!res.confirm),
      fail: () => resolve(false),
    });
  });
  if (!confirmed) return;
  try {
    await masterApi.updateSchool(school.id, { status: nextStatus });
    uni.showToast({ title: "已更新", icon: "success" });
    await loadAll();
  } catch (error) {
    showError(error);
  }
}

function toggleStallForm(schoolId: number) {
  if (showStallFormId.value === schoolId) {
    showStallFormId.value = 0;
    editingStallId.value = 0;
    return;
  }
  showStallFormId.value = schoolId;
  editingStallId.value = 0;
  stallForm.canteen = "";
  stallForm.name = "";
  stallForm.code = "";
  stallForm.status = "OPEN";
  showSchoolForm.value = false;
  commissionForm.schoolId = 0;
}

function editStall(item: Stall) {
  editingStallId.value = item.id;
  showStallFormId.value = item.schoolId;
  stallForm.canteen = item.canteen || "";
  stallForm.name = item.name;
  stallForm.code = item.code;
  stallForm.status = item.status;
  showSchoolForm.value = false;
  commissionForm.schoolId = 0;
}

function onStallStatus(event: PickerEvent) {
  stallForm.status = Number(event.detail.value) === 1 ? "CLOSED" : "OPEN";
}

async function submitStall(schoolId: number) {
  if (savingStall.value) return;
  const canteen = stallForm.canteen.trim();
  const name = stallForm.name.trim();
  const code = stallForm.code.trim();
  if (!canteen) {
    uni.showToast({ title: "请填写食堂名称", icon: "none" });
    return;
  }
  if (!name) {
    uni.showToast({ title: "请填写档口名称", icon: "none" });
    return;
  }
  if (!code) {
    uni.showToast({ title: "请填写档口编码", icon: "none" });
    return;
  }

  savingStall.value = true;
  try {
    if (editingStallId.value) {
      await masterApi.updateStall(editingStallId.value, {
        canteen,
        name,
        code,
        status: stallForm.status,
      });
      uni.showToast({ title: "档口已更新", icon: "success" });
    } else {
      await masterApi.createStall({
        schoolId,
        canteen,
        code,
        name,
        status: stallForm.status,
      });
      uni.showToast({ title: "档口已保存", icon: "success" });
    }
    editingStallId.value = 0;
    showStallFormId.value = 0;
    await loadAll();
  } catch (error) {
    showError(error);
  } finally {
    savingStall.value = false;
  }
}

function openManagerForm(item: Stall) {
  if (managerForm.stallId === item.id) {
    managerForm.stallId = 0;
    return;
  }
  managerForm.stallId = item.id;
  managerForm.name = item.managerName || "";
  managerForm.phone = "";
  commissionForm.schoolId = 0;
}

async function submitManager(item: Stall) {
  if (savingManager.value) return;
  const name = managerForm.name.trim();
  const phone = managerForm.phone.trim();
  if (!name) {
    uni.showToast({ title: "请填写负责人姓名", icon: "none" });
    return;
  }
  if (!phone) {
    uni.showToast({ title: "请填写负责人手机号", icon: "none" });
    return;
  }

  savingManager.value = true;
  try {
    const result = await masterApi.assignStallManager({
      stallId: item.id,
      name,
      phone,
    });
    if (result.loginCode) {
      uni.showModal({
        title: "负责人已保存",
        content: `登录验证码：${result.loginCode}\n请把验证码发给负责人，微信登录后输入即可绑定。`,
        showCancel: false,
      });
    } else {
      uni.showToast({ title: "负责人已保存", icon: "success" });
    }
    managerForm.stallId = 0;
    await loadAll();
  } catch (error) {
    showError(error);
  } finally {
    savingManager.value = false;
  }
}

async function clearManager(item: Stall) {
  const confirmed = await new Promise<boolean>((resolve) => {
    uni.showModal({
      title: "清除负责人",
      content: `确定清除 ${item.name} 的负责人？清除后该负责人将不能再录入此档口数据。`,
      success: (res) => resolve(!!res.confirm),
      fail: () => resolve(false),
    });
  });
  if (!confirmed) return;
  try {
    await masterApi.clearStallManager(item.id);
    uni.showToast({ title: "已清除", icon: "success" });
    await loadAll();
  } catch (error) {
    showError(error);
  }
}

async function toggleStallStatus(item: Stall) {
  const nextStatus = item.status === "OPEN" ? "CLOSED" : "OPEN";
  const confirmed = await new Promise<boolean>((resolve) => {
    uni.showModal({
      title: nextStatus === "CLOSED" ? "停业" : "恢复营业",
      content:
        nextStatus === "CLOSED"
          ? `确定将 ${item.name} 设为停业？停业后仍保留历史数据，可随时恢复营业。`
          : `确定恢复 ${item.name} 营业？`,
      success: (res) => resolve(!!res.confirm),
      fail: () => resolve(false),
    });
  });
  if (!confirmed) return;
  try {
    await masterApi.updateStall(item.id, { status: nextStatus });
    uni.showToast({ title: "已更新", icon: "success" });
    await loadAll();
  } catch (error) {
    showError(error);
  }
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
.sub-form {
  margin-top: 16rpx;
  padding: 20rpx;
  background: var(--brand-soft);
  border-radius: 12rpx;
}

.stall-block {
  margin-top: 16rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid var(--line);
}

.manager-line {
  margin-top: 4rpx;
}

.row-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10rpx;
}

.action-link {
  color: var(--brand-dark);
  font-size: 22rpx;
}

.action-link.danger {
  color: var(--danger);
}

.school-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10rpx;
}

.mode-line {
  margin-top: 8rpx;
}
</style>
