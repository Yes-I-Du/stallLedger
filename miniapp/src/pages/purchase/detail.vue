<template>
  <view class="page">
    <view v-if="loading && !request" class="card">
      <view class="empty">加载中…</view>
    </view>

    <template v-else-if="request">
      <view class="card">
        <view class="row">
          <view>
            <view class="strong">{{ request.requestNo }}</view>
            <view class="tiny">
              需求 {{ request.needDate }}
              <text v-if="request.expectedDate">
                · 期望 {{ request.expectedDate }}
              </text>
            </view>
          </view>
          <StatusTag :text="statusLabel" :tone="statusTone" />
        </view>

        <view class="divider" />

        <view class="grid-2">
          <view class="grid-item">
            <view class="tiny">预估合计</view>
            <view class="amount-sm">
              {{ formatMoneyWithSymbol(request.totalEstAmount) }}
            </view>
          </view>
          <view class="grid-item" style="text-align: right">
            <view class="tiny">实际合计</view>
            <view class="amount-sm">
              {{
                Number(request.totalActualAmount) > 0
                  ? formatMoneyWithSymbol(request.totalActualAmount)
                  : "待回填"
              }}
            </view>
          </view>
        </view>

        <view v-if="request.remark" class="field">
          <view class="field-label">说明</view>
          <view>{{ request.remark }}</view>
        </view>
      </view>

      <view class="card">
        <view class="row">
          <text class="section-title" style="margin: 0">食材明细</text>
          <text class="tiny">{{ items.length }} 项</text>
        </view>

        <view v-for="item in items" :key="item.id" class="goods">
          <view class="row row-top">
            <view class="goods-main">
              <view class="strong">
                {{ item.name }}
                <text v-if="item.spec" class="tiny"> · {{ item.spec }}</text>
              </view>
              <view class="tiny">
                数量 {{ item.quantity }}{{ item.unit }}
                <text v-if="item.remark"> · {{ item.remark }}</text>
              </view>
            </view>
            <view class="goods-amount">
              <view
                v-if="item.actualAmount != null"
                class="amount-sm"
              >
                {{ formatMoneyWithSymbol(item.actualAmount) }}
              </view>
              <view
                v-else-if="item.estAmount != null"
                class="amount-sm"
              >
                {{ formatMoneyWithSymbol(item.estAmount) }}
              </view>
              <view v-if="item.estPrice != null" class="tiny">
                预估 {{ formatMoneyWithSymbol(item.estPrice) }}/{{ item.unit }}
              </view>
              <view v-if="item.actualPrice != null" class="tiny">
                实际 {{ formatMoneyWithSymbol(item.actualPrice) }}/{{ item.unit }}
              </view>
            </view>
          </view>
        </view>
      </view>

      <view class="card">
        <view class="row">
          <text class="section-title" style="margin: 0">
            附件（发票/送货单）
          </text>
          <text class="tiny">{{ attachments.length }}/{{ MAX_ATTACHMENTS }}</text>
        </view>

        <view class="att-grid">
          <view
            v-for="att in attachments"
            :key="att.id"
            class="att-item"
          >
            <image
              class="att-img"
              :src="att.url || att.fileID"
              mode="aspectFill"
              @click="preview(att)"
            />
            <view
              v-if="canDelete(att)"
              class="att-del"
              @click.stop="removeAttachment(att)"
            >
              ×
            </view>
          </view>

          <view
            v-if="canUpload"
            class="att-add"
            :class="{ busy: uploading }"
            @click="upload"
          >
            <text class="att-plus">＋</text>
            <text class="tiny">{{ uploading ? "上传中" : "上传" }}</text>
          </view>
        </view>

        <view v-if="!attachments.length" class="tiny att-hint">
          可上传小票、发票或送货单照片，最多 {{ MAX_ATTACHMENTS }} 张。
        </view>
      </view>

      <view v-if="showPurchaseForm" class="card">
        <view class="section-title">回填实际金额</view>
        <view v-for="item in items" :key="item.id" class="fill-row">
          <view class="fill-name">
            {{ item.name }}（{{ item.quantity }}{{ item.unit }}）
          </view>
          <input
            v-model="actualInputs[itemKey(item)]"
            class="input fill-input"
            type="digit"
            placeholder="实际单价"
          />
          <text class="tiny fill-total">
            {{ formatMoneyWithSymbol(actualAmountOf(item)) }}
          </text>
        </view>
        <picker mode="date" :value="purchasedAt" @change="onPurchasedAt">
          <view class="field">
            <view class="field-label">采购日期</view>
            <view class="field-value">{{ purchasedAt }}</view>
          </view>
        </picker>
        <button class="btn" :loading="acting" @click="submitActual">
          保存实际金额并标记已采购
        </button>
      </view>

      <view v-if="hasActions" class="actions">
        <button
          v-if="request.status === 'DRAFT'"
          class="btn"
          :loading="acting"
          @click="submitRequest"
        >
          提交学校采购
        </button>
        <button
          v-if="isAdmin && request.status === 'SUBMITTED'"
          class="btn"
          :loading="acting"
          @click="confirmRequest"
        >
          确认采购
        </button>
        <button
          v-if="isAdmin && request.status === 'PURCHASED'"
          class="btn"
          :loading="acting"
          @click="postRequest"
        >
          计入本月支出
        </button>
        <button
          v-if="canCancel"
          class="btn btn-secondary"
          :loading="acting"
          @click="cancelRequest"
        >
          取消报单
        </button>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { onLoad, onPullDownRefresh } from "@dcloudio/uni-app";
import StatusTag from "@/components/StatusTag.vue";
import { ApiException } from "@/api/errors";
import { purchaseApi } from "@/api/purchase";
import {
  PURCHASE_STATUS_LABELS,
  PURCHASE_STATUS_TONES,
} from "@/constants/labels";
import { useAuthStore } from "@/stores/auth";
import type {
  PurchaseAttachment,
  PurchaseItem,
  PurchaseRequest,
  TagTone,
} from "@/types/api";
import { formatMoneyWithSymbol, todayISO } from "@/utils/format";
import { requireLogin } from "@/utils/login-guard";
import { requestPurchaseSubscribe } from "@/utils/subscribe";

const MAX_ATTACHMENTS = 9;
const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
const BACKEND = import.meta.env.VITE_APP_BACKEND || "http";
const SUPPORTS_UPLOAD = USE_MOCK || BACKEND === "cloud";

interface PickerEvent {
  detail: { value: string };
}

interface LocalImage {
  path: string;
  name: string;
  size: number;
}

const auth = useAuthStore();
const request = ref<PurchaseRequest | null>(null);
const loading = ref(false);
const acting = ref(false);
const uploading = ref(false);
const purchasedAt = ref(todayISO());
const actualInputs = reactive<Record<number, string>>({});

const items = computed(() => request.value?.items || []);
const attachments = computed(() => request.value?.attachments || []);
const isAdmin = computed(() => auth.role === "SUPER_ADMIN");
const statusLabel = computed(() =>
  request.value ? PURCHASE_STATUS_LABELS[request.value.status] : ""
);
const statusTone = computed<TagTone>(() =>
  request.value ? PURCHASE_STATUS_TONES[request.value.status] : "gray"
);
const showPurchaseForm = computed(
  () => isAdmin.value && request.value?.status === "CONFIRMED"
);
const canUpload = computed(
  () =>
    SUPPORTS_UPLOAD &&
    !!request.value &&
    request.value.status !== "CANCELLED" &&
    attachments.value.length < MAX_ATTACHMENTS
);
const canCancel = computed(
  () =>
    !!request.value &&
    request.value.status !== "POSTED" &&
    request.value.status !== "CANCELLED"
);
const hasActions = computed(
  () =>
    !!request.value &&
    (request.value.status === "DRAFT" ||
      canCancel.value ||
      (isAdmin.value &&
        (request.value.status === "SUBMITTED" ||
          request.value.status === "CONFIRMED" ||
          request.value.status === "PURCHASED")))
);

onLoad((options?: Record<string, string>) => {
  const id = Number(options?.id || 0);
  if (!id) return;
  if (!requireLogin({ redirect: `/pages/purchase/detail?id=${id}`, replace: true })) {
    return;
  }
  request.value = null;
  load(id);
});

onPullDownRefresh(async () => {
  if (request.value) {
    await load(request.value.id);
  }
  uni.stopPullDownRefresh();
});

async function load(id: number) {
  if (!requireLogin({ redirect: `/pages/purchase/detail?id=${id}`, replace: true })) {
    return;
  }
  loading.value = true;
  try {
    request.value = await purchaseApi.detail(id);
    syncInputs();
  } catch (error) {
    showError(error);
  } finally {
    loading.value = false;
  }
}

function syncInputs() {
  (request.value?.items || []).forEach((item) => {
    const key = itemKey(item);
    if (actualInputs[key] !== undefined) {
      return;
    }
    if (item.actualPrice != null) {
      actualInputs[key] = String(item.actualPrice);
    } else if (item.estPrice != null) {
      actualInputs[key] = String(item.estPrice);
    } else {
      actualInputs[key] = "";
    }
  });
}

function itemKey(item: PurchaseItem): number {
  return Number(item.id || 0);
}

function actualAmountOf(item: PurchaseItem): string {
  const price = Number(actualInputs[itemKey(item)] || 0);
  const quantity = Number(item.quantity || 0);
  return (price * quantity).toFixed(2);
}

function onPurchasedAt(event: PickerEvent) {
  purchasedAt.value = event.detail.value;
}

async function submitRequest() {
  if (!request.value) return;
  await requestPurchaseSubscribe();
  const ok = await confirmDialog("提交报单", "提交后由学校统一采购，确认提交？");
  if (!ok) return;
  await runAction(() => purchaseApi.submit(request.value!.id), "已提交");
}

async function confirmRequest() {
  if (!request.value) return;
  await requestPurchaseSubscribe();
  const ok = await confirmDialog("确认采购", "确认学校已受理该报单？");
  if (!ok) return;
  await runAction(() => purchaseApi.confirm(request.value!.id), "已确认");
}

async function postRequest() {
  if (!request.value) return;
  await requestPurchaseSubscribe();
  const ok = await confirmDialog(
    "计入支出",
    "将实际金额计入本档口当月学校进货支出，确认？"
  );
  if (!ok) return;
  await runAction(() => purchaseApi.post(request.value!.id), "已计入");
}

async function cancelRequest() {
  if (!request.value) return;
  await requestPurchaseSubscribe();
  const reason = await inputDialog("取消报单", "请输入取消原因");
  if (reason === null) return;
  if (!reason.trim()) {
    uni.showToast({ title: "请填写取消原因", icon: "none" });
    return;
  }
  await runAction(
    () => purchaseApi.cancel(request.value!.id, reason.trim()),
    "已取消"
  );
}

async function submitActual() {
  if (!request.value) return;
  await requestPurchaseSubscribe();
  const lines = items.value.map((item) => ({
    itemId: itemKey(item),
    actualPrice: String(actualInputs[itemKey(item)] ?? "").trim(),
    actualAmount: actualAmountOf(item),
  }));
  if (lines.some((line) => line.actualPrice === "")) {
    uni.showToast({ title: "请填写所有实际单价", icon: "none" });
    return;
  }
  await runAction(
    () =>
      purchaseApi.purchase(request.value!.id, {
        purchasedAt: purchasedAt.value,
        items: lines,
      }),
    "已保存"
  );
}

async function runAction(action: () => Promise<unknown>, message: string) {
  if (acting.value) return;
  acting.value = true;
  try {
    await action();
    uni.showToast({ title: message, icon: "success" });
    await load(request.value!.id);
  } catch (error) {
    showError(error);
  } finally {
    acting.value = false;
  }
}

async function upload() {
  if (!canUpload.value || uploading.value || !request.value) return;
  const remaining = MAX_ATTACHMENTS - attachments.value.length;
  try {
    const images = await chooseImages(remaining);
    if (!images.length) return;
    uploading.value = true;
    for (const image of images) {
      const fileID = await uploadOne(image.path);
      await purchaseApi.addAttachment(request.value.id, {
        fileID,
        fileName: image.name,
        size: image.size,
      });
    }
    uni.showToast({ title: "上传成功", icon: "success" });
    await load(request.value.id);
  } catch (error) {
    showError(error);
  } finally {
    uploading.value = false;
  }
}

function chooseImages(count: number): Promise<LocalImage[]> {
  return new Promise((resolve, reject) => {
    uni.chooseImage({
      count,
      sizeType: ["compressed"],
      sourceType: ["album", "camera"],
      success: (res) => {
        const paths = (res.tempFilePaths || []) as string[];
        const files = (res.tempFiles || []) as Array<{
          path?: string;
          size?: number;
        }>;
        resolve(
          paths.map((path, index) => ({
            path,
            name: fileNameOf(path, index),
            size: Number(files[index]?.size) || 0,
          }))
        );
      },
      fail: (error) => {
        if (String(error?.errMsg || "").includes("cancel")) {
          resolve([]);
        } else {
          reject(new Error(error?.errMsg || "选择图片失败"));
        }
      },
    });
  });
}

async function uploadOne(path: string): Promise<string> {
  if (USE_MOCK) {
    return path;
  }
  const wxApi = (globalThis as { wx?: AnyObject }).wx;
  if (!wxApi || !wxApi.cloud) {
    throw new Error("云开发未初始化，无法上传附件");
  }
  const ext = (path.match(/\.(jpe?g|png|webp|heic)$/i)?.[1] || "jpg").toLowerCase();
  const cloudPath = `attachments/purchase/${request.value!.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const result = await new Promise<{ fileID: string }>((resolve, reject) => {
    wxApi.cloud.uploadFile({
      cloudPath,
      filePath: path,
      success: resolve,
      fail: (error: AnyObject) =>
        reject(new Error(error?.errMsg || "上传失败")),
    });
  });
  return result.fileID;
}

function fileNameOf(path: string, index: number): string {
  const name = path.split(/[\\/]/).pop() || `附件${index + 1}`;
  return name.split("?")[0];
}

function canDelete(attachment: PurchaseAttachment): boolean {
  const myId = auth.me?.user.id;
  return (
    attachment.uploadedBy != null &&
    (Number(attachment.uploadedBy) === Number(myId) || auth.role === "SUPER_ADMIN")
  );
}

async function removeAttachment(attachment: PurchaseAttachment) {
  if (!request.value) return;
  const ok = await confirmDialog("删除附件", "确定删除这张附件？");
  if (!ok) return;
  acting.value = true;
  try {
    await purchaseApi.removeAttachment(request.value.id, attachment.id);
    uni.showToast({ title: "已删除", icon: "success" });
    await load(request.value.id);
  } catch (error) {
    showError(error);
  } finally {
    acting.value = false;
  }
}

async function preview(attachment: PurchaseAttachment) {
  let url = attachment.url || "";
  if (!url && !USE_MOCK && attachment.fileID.indexOf("cloud://") === 0) {
    url = await tempUrlOf(attachment.fileID);
  }
  if (!url) {
    url = attachment.fileID;
  }
  uni.previewImage({ urls: [url], current: url });
}

function tempUrlOf(fileID: string): Promise<string> {
  const wxApi = (globalThis as { wx?: AnyObject }).wx;
  if (!wxApi || !wxApi.cloud) {
    return Promise.resolve("");
  }
  return new Promise((resolve) => {
    wxApi.cloud.getTempFileURL({
      fileList: [fileID],
      success: (res: { fileList?: Array<{ tempFileURL?: string; status?: number }> }) => {
        const file = (res.fileList || [])[0];
        resolve(file && file.status === 0 ? file.tempFileURL || "" : "");
      },
      fail: () => resolve(""),
    });
  });
}

function confirmDialog(title: string, content: string): Promise<boolean> {
  return new Promise((resolve) => {
    uni.showModal({
      title,
      content,
      success: (res) => resolve(!!res.confirm),
      fail: () => resolve(false),
    });
  });
}

function inputDialog(title: string, placeholder: string): Promise<string | null> {
  return new Promise((resolve) => {
    uni.showModal({
      title,
      editable: true,
      placeholderText: placeholder,
      success: (res) => resolve(res.confirm ? res.content || "" : null),
      fail: () => resolve(null),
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
.goods {
  padding: 18rpx 0;
  border-bottom: 1rpx solid #f1f3f5;
}

.goods:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.goods-main {
  flex: 1;
  min-width: 0;
}

.goods-amount {
  text-align: right;
  flex: none;
}

.att-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-top: 16rpx;
}

.att-item,
.att-add {
  width: 196rpx;
  height: 196rpx;
  border-radius: 16rpx;
  overflow: hidden;
  position: relative;
  background: #f7f8fa;
}

.att-img {
  width: 100%;
  height: 100%;
}

.att-del {
  position: absolute;
  top: 8rpx;
  right: 8rpx;
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 30rpx;
  line-height: 44rpx;
  text-align: center;
}

.att-add {
  border: 1rpx dashed #cfd4da;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
}

.att-add.busy {
  opacity: 0.6;
}

.att-plus {
  font-size: 48rpx;
  color: var(--muted);
  line-height: 1;
}

.att-hint {
  margin-top: 12rpx;
}

.fill-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 12rpx 0;
}

.fill-name {
  flex: 1;
  min-width: 0;
  font-size: 26rpx;
}

.fill-input {
  flex: 0 0 240rpx;
  width: 240rpx;
  min-width: 0;
  font-size: 28rpx;
  text-align: right;
  background: #f7f8fa;
  border-radius: 12rpx;
  padding: 14rpx 16rpx;
}

.fill-total {
  flex: 0 0 130rpx;
  width: 130rpx;
  text-align: right;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  margin-top: 8rpx;
}
</style>
