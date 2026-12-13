<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";
import { authApi } from "@/api/auth";
import { useAuthStore } from "@/stores/auth";

onLaunch(() => {
  // 云开发模式：初始化 wx.cloud（H5 无 wx，安全跳过）
  const wxApi = (globalThis as { wx?: AnyObject }).wx;
  if (wxApi?.cloud && import.meta.env.VITE_APP_BACKEND === "cloud") {
    wxApi.cloud.init({
      env: import.meta.env.VITE_CLOUD_ENV,
      traceUser: true,
    });
    // 预热云会话：切换微信账号后首次云调用需要重建会话，
    // 提前触发，避免用户在登录按钮上等待或触发云 SDK 的重试弹窗。
    authApi.ping().catch(() => {
      // 预热失败不阻断启动，登录时仍会正常重试
    });
  }
  useAuthStore().restore();
});
</script>

<style lang="scss">
@import "./styles/global.scss";
</style>
