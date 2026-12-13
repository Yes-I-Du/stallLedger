import { computed } from "vue";
import { useAuthStore } from "@/stores/auth";

/**
 * 当前录入档口切换：管理员可在全部档口间切换，负责人可在自己负责的档口间切换。
 */
export function useStallSwitcher() {
  const auth = useAuthStore();

  const options = computed(() =>
    auth.stalls.map((stall) => stall.displayName || stall.name)
  );

  const canSwitch = computed(
    () => auth.isLoggedIn && auth.stalls.length > 1
  );

  const index = computed(() => {
    const currentId = auth.currentStall?.id;
    const found = auth.stalls.findIndex(
      (stall) => Number(stall.id) === Number(currentId)
    );
    return found >= 0 ? found : 0;
  });

  function onChange(event: Event) {
    const detail = (
      event as unknown as { detail?: { value?: string | number } }
    ).detail;
    const selected = auth.stalls[Number(detail?.value ?? 0)];
    if (selected) {
      auth.setCurrentStall(selected.id);
    }
  }

  return { auth, options, canSwitch, index, onChange };
}
