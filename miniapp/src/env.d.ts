/// <reference types="vite/client" />
/// <reference types="@dcloudio/types" />

interface ImportMetaEnv {
  readonly VITE_USE_MOCK: string;
  readonly VITE_APP_BACKEND: string;
  readonly VITE_CLOUD_ENV: string;
  readonly VITE_SUBSCRIBE_TMPL_PURCHASE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<{}, {}, any>;
  export default component;
}
