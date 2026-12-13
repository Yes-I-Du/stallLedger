<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    label: string;
    value: string;
    tone?: "green" | "red" | "default";
    hint?: string;
  }>(),
  {
    tone: "default",
    hint: "",
  }
);

/** 金额较长时自动缩小字号，避免超出整行 */
const sizeClass = computed(() => {
  const length = (props.value || "").length;
  if (length > 13) return "xs";
  if (length > 10) return "sm";
  return "";
});
</script>

<template>
  <view class="stat">
    <view class="stat-main">
      <view class="stat-label">{{ label }}</view>
      <view v-if="hint" class="stat-hint">{{ hint }}</view>
    </view>
    <view
      class="stat-value"
      :class="[
        sizeClass,
        tone === 'green' ? 'green' : tone === 'red' ? 'red' : '',
      ]"
    >
      {{ value }}
    </view>
  </view>
</template>

<style scoped lang="scss">
.stat {
  width: 100%;
  min-width: 0;
  background: #fff;
  border-radius: 20rpx;
  padding: 22rpx 24rpx;
  border: 1rpx solid #f0f2f5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
}

.stat-main {
  min-width: 0;
  flex: 1;
}

.stat-label {
  font-size: 24rpx;
  color: var(--muted);
}

.stat-value {
  flex: none;
  max-width: 62%;
  text-align: right;
  font-size: 34rpx;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.5rpx;
  white-space: nowrap;
}

.stat-value.sm {
  font-size: 29rpx;
}

.stat-value.xs {
  font-size: 25rpx;
}

.stat-hint {
  font-size: 20rpx;
  color: var(--muted);
  margin-top: 4rpx;
}
</style>
