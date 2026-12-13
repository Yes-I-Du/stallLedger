import { useAuthStore } from "@/stores/auth";

interface LoginOptions {
  /** 登录成功后要回到的页面路径（含查询参数） */
  redirect?: string;
  /** 用 redirectTo 替换当前页面，避免取消登录后回到受限页面再次弹登录 */
  replace?: boolean;
}

export function isLoginPage(): boolean {
  const pages = getCurrentPages();
  const current = pages[pages.length - 1] as
    | { route?: string }
    | undefined;
  return current?.route === "pages/login/index";
}

export function openLogin(options: LoginOptions = {}): void {
  if (isLoginPage()) {
    return;
  }
  const query = options.redirect
    ? `?redirect=${encodeURIComponent(options.redirect)}`
    : "";
  const url = `/pages/login/index${query}`;
  if (options.replace) {
    uni.redirectTo({ url });
  } else {
    uni.navigateTo({ url });
  }
}

/**
 * 需要登录才能继续的操作 / 页面。
 * @returns 已登录返回 true；未登录会打开登录页并返回 false
 */
export function requireLogin(options: LoginOptions = {}): boolean {
  const auth = useAuthStore();
  if (auth.isLoggedIn) {
    return true;
  }
  openLogin(options);
  return false;
}

/** 受限页面使用：替换当前页打开登录，登录后回到当前页 */
export function requireLoginForPage(redirect?: string): boolean {
  const pages = getCurrentPages();
  const current = pages[pages.length - 1] as
    | { route?: string }
    | undefined;
  const target = redirect || (current?.route ? `/${current.route}` : "");
  return requireLogin({ redirect: target, replace: true });
}

/**
 * 确保当前用户信息已加载。
 * 冷启动或开发者工具重新编译后直接落在受限页面时，Pinia 里的 me 会为空，
 * 仅靠 token 判断会导致角色为空、页面误显示无权限。
 */
export async function ensureSession(): Promise<boolean> {
  const auth = useAuthStore();
  auth.restore();
  if (!auth.isLoggedIn) return false;
  if (!auth.me) {
    try {
      await auth.fetchMe();
    } catch {
      return false;
    }
  }
  return true;
}
