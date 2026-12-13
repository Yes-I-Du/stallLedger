<template>
  <view class="page">
    <view class="card profile-card">
      <view class="row">
        <view class="row" style="justify-content: flex-start">
          <view class="avatar big">{{ avatarText }}</view>
          <view>
            <view class="profile-name">{{ auth.userName || "未登录" }}</view>
            <view class="tiny">{{ roleLabel }}</view>
          </view>
        </view>
        <text class="pill gray">
          {{
            auth.isLoggedIn
              ? isAdmin
                ? "全部档口"
                : auth.currentStall
                  ? auth.currentStall.status === "OPEN"
                    ? "营业中"
                    : "已停业"
                  : "未分配"
              : "未登录"
          }}
        </text>
      </view>

      <template v-if="auth.isLoggedIn">
        <view class="divider" />

        <template v-if="isAdmin">
          <view class="list-item">
            <text class="muted">管理范围</text>
            <text class="strong">全部档口（{{ stallCount }} 个）</text>
          </view>
          <view class="list-item">
            <text class="muted">学校</text>
            <text class="strong">{{ schoolCount }} 所</text>
          </view>
        </template>
        <template v-else>
          <view
            v-for="stall in myStalls"
            :key="stall.id"
            class="list-item"
          >
            <text class="muted">负责档口</text>
            <text class="strong">{{ stallDisplay(stall) }}</text>
          </view>
          <view v-if="!myStalls.length" class="list-item">
            <text class="muted">负责档口</text>
            <text class="strong">未分配</text>
          </view>
          <view class="list-item">
            <text class="muted">档口编码</text>
            <text class="strong">
              {{ myStalls.length === 1 ? myStalls[0].code : "—" }}
            </text>
          </view>
          <view class="list-item">
            <text class="muted">抽点模式</text>
            <text class="strong">{{ commissionModeText }}</text>
          </view>
        </template>
        <view
          v-if="isAdmin || auth.stalls.length > 1"
          class="list-item"
        >
          <text class="muted">当前录入档口</text>
          <picker
            v-if="canSwitch"
            mode="selector"
            :range="stallOptions"
            :value="stallIndex"
            @change="onStallChange"
          >
            <text class="strong">
              {{ currentStallName }}
              <text class="switch-link">切换</text>
            </text>
          </picker>
          <text v-else class="strong">{{ currentStallName }}</text>
        </view>
      </template>

      <template v-else>
        <view class="divider" />
        <view class="tiny">登录后可查看档口信息、报表与请假记录。</view>
        <button class="btn login-btn" @click="goLogin">微信登录</button>
      </template>
    </view>

    <view v-if="auth.isLoggedIn && subscribeOn" class="card">
      <!-- #ifdef MP-WEIXIN -->
      <view class="list-item" @click="enableSubscribe">
        <view>
          <view>报单状态提醒</view>
          <view class="tiny">开启后，报单提交/确认/计入时收到微信通知</view>
        </view>
        <text class="pill green">开启</text>
      </view>
      <!-- #endif -->
    </view>

    <view v-if="editingProfile" class="card">
      <view class="section-title">编辑个人信息</view>
      <view class="field">
        <view class="field-label">姓名</view>
        <input
          v-model="profileForm.realName"
          class="input"
          placeholder="请输入姓名"
          maxlength="20"
        />
      </view>
      <view class="field">
        <view class="field-label">手机号（可选，仅联系/识别）</view>
        <input
          v-model="profileForm.phone"
          class="input"
          type="number"
          placeholder="不用于登录"
          maxlength="20"
        />
      </view>
      <view class="form-actions">
        <button class="btn" :loading="savingProfile" @click="saveProfile">
          保存
        </button>
        <button class="btn btn-secondary" @click="cancelProfile">
          取消
        </button>
      </view>
    </view>

    <view class="card">
      <view v-if="auth.isLoggedIn" class="list-item" @click="startEditProfile">
        <text>个人信息</text>
        <text class="tiny">编辑 ›</text>
      </view>
      <view v-if="isAdmin" class="list-item" @click="goSchools">
        <text>学校与档口</text>
        <text class="tiny">›</text>
      </view>
      <view v-if="isAdmin" class="list-item" @click="goEmployees">
        <text>员工管理</text>
        <text class="tiny">›</text>
      </view>
      <view class="list-item" @click="goReport">
        <text>我的报表</text>
        <text class="tiny">›</text>
      </view>
      <view class="list-item" @click="goLeave">
        <text>请假记录</text>
        <text class="tiny">›</text>
      </view>
      <view class="list-item" @click="showAbout">
        <text>关于</text>
        <text class="tiny">v0.1.0 ›</text>
      </view>
    </view>

    <button
      v-if="auth.isLoggedIn"
      class="btn btn-danger"
      @click="confirmLogout"
    >
      退出登录
    </button>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { ApiException } from "@/api/errors";
import { authApi } from "@/api/auth";
import { ROLE_LABELS } from "@/constants/labels";
import { useAuthStore } from "@/stores/auth";
import type { Stall } from "@/types/api";
import { openLogin, requireLogin } from "@/utils/login-guard";
import { useStallSwitcher } from "@/utils/stall-switch";
import {
  requestPurchaseSubscribe,
  subscribeConfigured,
} from "@/utils/subscribe";

const auth = useAuthStore();
const {
  options: stallOptions,
  canSwitch,
  index: stallIndex,
  onChange: onStallChange,
} = useStallSwitcher();
const currentStallName = computed(
  () =>
    auth.currentStall?.displayName ||
    auth.currentStall?.name ||
    "未绑定档口"
);
const subscribeOn = subscribeConfigured();
const isAdmin = computed(() => auth.role === "SUPER_ADMIN");
const editingProfile = ref(false);
const savingProfile = ref(false);
const profileForm = reactive({ realName: "", phone: "" });

const roleLabel = computed(() => {
  const role = auth.me?.user.role;
  return role ? ROLE_LABELS[role] : "未登录";
});

const avatarText = computed(() => (auth.userName || "我").slice(0, 1));

const stallCount = computed(() => auth.me?.stalls.length || 0);
const schoolCount = computed(
  () => new Set((auth.me?.stalls || []).map((stall) => stall.schoolId)).size
);
const myStalls = computed<Stall[]>(() =>
  isAdmin.value ? [] : auth.me?.stalls || []
);

function stallDisplay(stall: Stall): string {
  if (stall.displayName) return stall.displayName;
  return (
    [stall.schoolName, stall.canteen, stall.name]
      .filter(Boolean)
      .join("-") || stall.name
  );
}

const commissionModeText = computed(() => {
  const stalls = myStalls.value;
  if (!stalls.length) return "—";
  const keys = new Set(
    stalls.map((stall) => `${stall.commissionMode}:${stall.commissionRate}`)
  );
  if (keys.size > 1) return "按学校/档口分别配置";
  const stall = stalls[0];
  const rate =
    stall.commissionRate ?? (stall.commissionMode === "13" ? 13 : 18);
  return stall.commissionMode === "13"
    ? `13 模式 · ${rate}%（水电燃气另计）`
    : `18 大包 · ${rate}%（水电燃气含在抽点）`;
});

onShow(async () => {
  auth.restore();
  if (!auth.isLoggedIn) {
    return;
  }
  try {
    // 切换微信账号/角色变更后必须重新拉取，避免显示上一个账号的信息
    await auth.fetchMe({ quiet: true });
  } catch {
    // 拉取失败时保留当前展示，勿直接退出
  }
});

function startEditProfile() {
  if (!auth.isLoggedIn) return;
  profileForm.realName = auth.userName || "";
  profileForm.phone = auth.me?.user.phone || "";
  editingProfile.value = true;
}

function cancelProfile() {
  editingProfile.value = false;
}

async function saveProfile() {
  if (savingProfile.value) return;
  const realName = profileForm.realName.trim();
  if (!realName) {
    uni.showToast({ title: "请填写姓名", icon: "none" });
    return;
  }
  savingProfile.value = true;
  try {
    await authApi.updateProfile({
      realName,
      phone: profileForm.phone.trim(),
    });
    await auth.fetchMe({ quiet: true });
    editingProfile.value = false;
    uni.showToast({ title: "已保存", icon: "success" });
  } catch (error) {
    const message =
      error instanceof ApiException
        ? error.message
        : error instanceof Error
          ? error.message
          : "保存失败";
    uni.showToast({ title: message, icon: "none" });
  } finally {
    savingProfile.value = false;
  }
}

function goLogin() {
  openLogin();
}

function goSchools() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/school/index" });
}

function goEmployees() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/employee/index" });
}

function goReport() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/report/index" });
}

function goLeave() {
  if (!requireLogin()) return;
  uni.navigateTo({ url: "/pages/leave/index" });
}

function showAbout() {
  uni.showModal({
    title: "关于",
    content:
      "食堂多档口营收记账系统\n小程序端 v0.1.0\n技术栈：uni-app + Vue3 + TypeScript",
    showCancel: false,
  });
}


async function enableSubscribe() {
  const accepted = await requestPurchaseSubscribe();
  uni.showToast({
    title: accepted ? "已开启提醒" : "未开启提醒",
    icon: accepted ? "success" : "none",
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

function confirmLogout() {
  uni.showModal({
    title: "退出登录",
    content: "退出后需要重新绑定微信，确认退出？",
    success: (res) => {
      if (!res.confirm) {
        return;
      }
      auth.logout();
      uni.reLaunch({ url: "/pages/login/index" });
    },
  });
}
</script>

<style scoped lang="scss">
.profile-card {
  background: linear-gradient(135deg, #ffffff, #f2fbf6);
}

.form-actions {
  display: flex;
  gap: 16rpx;
  margin-top: 20rpx;
}

.form-actions .btn {
  flex: 1;
}

.avatar.big {
  width: 88rpx;
  height: 88rpx;
  border-radius: 26rpx;
  font-size: 30rpx;
  background: var(--brand-soft);
  color: var(--brand-dark);
}

.profile-name {
  font-size: 34rpx;
  font-weight: 700;
}

.login-btn {
  margin-top: 24rpx;
}

.switch-link {
  color: var(--brand-dark);
  margin-left: 8rpx;
}
</style>
