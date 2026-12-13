<script setup lang="ts">
withDefaults(
  defineProps<{
    text?: string;
  }>(),
  {
    text: "暂无数据",
  }
);
</script>

<template>
  <view class="empty">
    <text>{{ text }}</text>
  </view>
</template>
