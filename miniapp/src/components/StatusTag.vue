<script setup lang="ts">
import type { TagTone } from "@/types/api";

withDefaults(
  defineProps<{
    text: string;
    tone?: TagTone;
  }>(),
  {
    tone: "gray",
  }
);
</script>

<template>
  <text class="tag" :class="tone">{{ text }}</text>
</template>
