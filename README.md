# @innerfire/auth-center-react

面向 React SPA 的统一账户中心 SDK（`0.2.0`），**开箱即用 + 纯净零重型 UI 依赖**。

- **一行即用，保持原有调用体验**：直接导出完整内置的 `<AccountCenter />`（触发头像、桌面 Popover、移动端底部抽屉、资料编辑、密码修改、1:1 头像裁剪、退出二次确认），**无需拆分组件或手动组装**。
- **彻底移除重型 UI 依赖**：零 `antd`、零 `@ant-design/icons`、零 `styled-components`、零 `.css` 文件；内置 UI 直接读取 shadcn / `jolio` / UnoCSS / Tailwind 同名语义 CSS 变量（`--background`、`--foreground`、`--popover`、`--muted`、`--border`、`--primary`、`--destructive`、`--radius`），100% 跟随宿主主题与暗黑模式。
- **完全 SPA 是一等公民（默认零后端依赖）**：任何前端框架（Vite / Next.js SPA / Remix / TanStack Start 等）只需配置公开 OAuth 参数与同源 rewrite 代理即可使用；同时保留非侵入式可选 `session` 会话桥接扩展点，供未来需要 BFF / HttpOnly Cookie 的宿主按需接入。
- **多租户路由与 Casdoor 共享应用安全加固**：支持按 `organization` 动态切换与隔离存储、OAuth 回调强制校验 JWT `owner` 与自定义 claims、以及禁用共享应用高危 `refresh_token` 跨租户提权。
- **进阶可定制**：同时导出全套 Headless Hooks 与基于 UnoCSS / Tailwind + `jolio` 的 shadcn Custom Registry（[`registry.json`](./registry.json)），有深度改版需求时再按需使用。

> Token 密文存入 `localStorage`，不可导出的 AES-GCM Key 单独存入 IndexedDB。该机制保护静态存储，不抵御已能在页面执行代码的 XSS；宿主仍必须部署 CSP、依赖审计和 HTTPS。

---

## 安装

```bash
pnpm add @innerfire/auth-center-react react react-dom
```

`zustand` 与 `@tanstack/react-query` 作为包依赖自动安装；无需安装任何 CSS loader、Tailwind 插件或 `styled-components` Registry。

---

## 纯 SPA 快速接入（直接一行使用）

```tsx
"use client";

import {
  AccountCenter,
  AccountCenterCallback,
  AccountCenterProvider,
} from "@innerfire/auth-center-react";

const config = {
  casdoor: {
    authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
    // 可选，省略时默认走 `${gateway.baseUrl}/v1/auth/oauth/token`
    clientId: "spa-public-client",
    applicationOwner: "built-in",
    applicationName: "genaiw-app",
    redirectUri: "https://app.example.com/login/callback",
    scopes: ["openid", "profile", "email"],
  },
  gateway: {
    baseUrl: "/gateway",
  },
  routes: {
    afterLogin: "/",
    afterLogout: "/login",
  },
};

export function Root({ children }: { children: React.ReactNode }) {
  return (
    <AccountCenterProvider config={config}>
      <header className="flex justify-end p-4">
        <AccountCenter avatarSize={32} />
      </header>
      {children}
    </AccountCenterProvider>
  );
}

// 在 redirectUri 对应路由渲染：
export function CallbackPage() {
  return <AccountCenterCallback />;
}
```

### 同源 Rewrite 示例（Vite / Next.js / Nginx）

除浏览器顶层授权跳转 `${casdoorOrigin}/login/oauth/authorize` 外，换票、刷新、资料、头像、改密、登出均通过 Gateway 代理（`casdoor.tokenEndpoint` 默认为 `${gateway.baseUrl}/v1/auth/oauth/token`，`capabilities.avatarUpload` 默认为 `true`；如需独立覆写 `tokenEndpoint` 或配合 `session.exchangeCode` 传 `""` 仍支持）：

```ts
// next.config.ts 或 Vite server.proxy
{
  source: "/gateway/:path*",
  destination: `${gatewayOrigin}/:path*`,
}
```

### 主题适配说明（UnoCSS / Tailwind / Jolio / 暗黑模式）

内置 `<AccountCenter />` 默认优先读取宿主 `:root` / `.dark` 上的语义 CSS 变量（与 shadcn / `jolio` / `unocss-preset-shadcn` 完全一致）：

- `--background` / `--foreground`
- `--popover` / `--popover-foreground`
- `--muted` / `--muted-foreground`
- `--border` / `--input` / `--ring` / `--radius`
- `--primary` / `--primary-foreground` / `--destructive` / `--destructive-foreground`

如省略 `themeColor`，主操作按钮与裁剪框自动跟随宿主的 `--primary`（含暗黑模式切换）；传入 `themeColor="#0075de"` 则可按需覆写主强调色。可选传入 `onNotify={({ type, message }) => ...}` 对接宿主自己的 Toast；不传时内置轻量提示条。

---

## 多租户路由与 Casdoor 共享应用安全配置

Casdoor 共享应用（`IsShared=true`）通常归属 `built-in`，其 `RefreshToken` 接口按 `application.Organization` 查找用户。当非 `built-in` 租户存在同名用户（如 `acme/admin`）时，使用 `refresh_token` 刷新可能会被提权为 `built-in/admin`。

`@innerfire/auth-center-react` 默认在启用 `organization` 时开启以下防护：

```tsx
const tenantConfig = {
  casdoor: {
    authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
    clientId: "spa-public-client",
    applicationOwner: "built-in",
    applicationName: "genaiw-app",
    organization: orgSlug, // 如 "acme" -> client_id 自动拼装为 spa-public-client-org-acme
    // 配置 organization 时默认 true（丢弃 refresh_token，过期直接触发重新登录）
    disableRefreshToken: true,
    // 回调校验 JWT owner claim（默认取 pending.organization ?? casdoor.organization）
    expectedOrganization: orgSlug,
    // 可选自定义 claims 校验；抛错即清空本地状态并中止登录
    validateTokenClaims: (claims, { expectedOrganization }) => {
      if (claims.owner !== expectedOrganization) {
        throw new Error("组织校验失败");
      }
    },
    redirectUri: `${window.location.origin}/t/${orgSlug}/callback`,
  },
  gateway: { baseUrl: "/gateway" },
  routes: {
    afterLogin: `/t/${orgSlug}`,
    afterLogout: `/t/${orgSlug}/login`,
  },
};
```

关键行为保证：
1. **动态租户切换**：`AccountCenterProvider` 监听配置指纹变化（`clientId`、`organization`、`storageKey`、`redirectUri`、`afterLogout`、`baseUrl`、`tokenEndpoint` 等），响应式重建 `store`、`oauth`、`adapter` 与 `QueryClient`，清理旧订阅与 `auth:unauthorized` 监听，并重置防重入锁。
2. **默认 `storageKey` 隔离**：配置了 `organization` 时默认使用 `` `account-center:${clientId}:${organization}` ``；未配置时保持 `` `account-center:${clientId}` ``。
3. **回调安全校验**：`startLogin()` 将 `organization` 写入一次性 `sessionStorage` pending；`processCallback()` 优先解析 `id_token`（兜底 `access_token`）并强制校验 `claims.owner === expectedOrganization`，不匹配时立即 `clearTokens()` 并抛出 `AccountCenterError({ code: "TENANT_MISMATCH" })`。
4. **Refresh Token 防护**：
   - `disableRefreshToken === true` 时，`parseTokenResponse` 直接丢弃 `refresh_token` 永不落盘；Token 过期后 `getAccessToken()` 清空本地态并抛出 `Authentication expired`。
   - 允许刷新时，`refresh()` 会比对新旧 JWT 的 `sub` 与 `owner`（及 `expectedOrganization`），不一致立即清空本地态并抛出 `TENANT_MISMATCH`。
5. **局域网 HTTP 联调**：设置 `casdoor.allowInsecureHttp: true` 时，`authorizationEndpoint` 与 `redirectUri` 均允许 `http://192.168.x.x:...`（仍严格拒绝非 `http:` / `https:` 协议）。

---

## 可选 BFF / HttpOnly Cookie 会话桥接（非侵入式）

当宿主需要把 `code` 交换放到 BFF 并使用 HttpOnly Cookie 时，无需改动业务代码，只需配置可选的 `session` 桥接与 `gateway.credentials`：

```tsx
const bffConfig = {
  casdoor: {
    authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
    tokenEndpoint: "", // 使用 session.exchangeCode 时可留空
    clientId: "spa-public-client",
    applicationOwner: "built-in",
    applicationName: "genaiw-app",
    redirectUri: `${window.location.origin}/login/callback`,
  },
  gateway: {
    baseUrl: "/api/gateway",
    credentials: "same-origin" as const,
  },
  session: {
    exchangeCode: async ({ code, codeVerifier, redirectUri, organization, state }) => {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, codeVerifier, redirectUri, organization, state }),
      });
      if (!res.ok) throw new Error("BFF session exchange failed");
      return { mode: "external" as const };
    },
    resolveExternalStatus: async () => {
      const res = await fetch("/api/auth/status", { credentials: "same-origin" });
      return res.ok ? "authenticated" : "unauthenticated";
    },
    clearExternalSession: async () => {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    },
  },
};
```

---

## 进阶：深度自定义 UI（Headless Hooks / shadcn + `jolio` Registry）

大多数场景直接使用内置 `<AccountCenter />` 即可；如需完全重写界面，可用以下两种方式：

### 方式 A：通过 shadcn Registry 安装 `jolio` / UnoCSS / Tailwind 源码组件

仓库内置 [`registry.json`](./registry.json) 与构建产物 `public/r/account-center.json`，支持 **UnoCSS**（`unocss-preset-shadcn`）和 **Tailwind CSS（v3 / v4）**：

```bash
npx shadcn@latest add https://your-registry-host/r/account-center.json
```

### 方式 B：直接消费 Headless Hooks

- `useAccountCenterMenuState({ adapter, authScope })`：菜单开关、桌面/移动断点、键盘焦点陷阱与方向键导航、编辑/改密/登出弹窗状态机。
- `useEditProfileForm({ adapter, open, onSuccess, onError })`：资料表单状态、NFC 规范化、差量字段提交与待上传头像预览生命周期管理。
- `useChangePasswordForm({ adapter, open, onSuccess, onError })`：原密码/新密码/确认密码校验、502/504 不确定态提示与修改后自动重认证登出。
- `useAvatarCropper({ open, outputSize, stageSize, onCropped, onError })`：JPG/PNG 校验、Pointer 拖拽/缩放状态及 Canvas 1:1 裁剪导出。
- 底层 Query / Mutation Hooks：`useProfile`、`useCapabilities`、`usePatchProfile`、`useUploadAvatar`、`useChangePassword`、`useLogout`、`useIsMobile`。
- 校验与工具：`validateNickname`、`validateProfileForm`、`validatePasswordChange`、`validateAvatarFile`、`decodeJwtPayload`、`resolveStorageKey`、`isRefreshTokenDisabled`。

---

## 开发与验证

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm validate:package
pnpm registry:build
```
