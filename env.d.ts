/// <reference types="vite/client" />

/** 构建时注入的 WebUI 自身版本（来自 package.json） */
declare const __WEBUI_VERSION__: string;

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
declare module "qs";
declare module "codemirror";
