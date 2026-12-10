# @hllshiro/ui-brand

内网换标的**占位品牌插件**（bundle 包）。它不实现品牌设计，只保证"换标自动检查"在运行时总有可查对象：四个官方品牌槽在 local 构建下全部由本插件占用。

## 为什么需要它

官方 `@deepseek-ai/dsh-client-ui-brand-official` 只在 `DSH_CLIENT_BUILD_PROFILE === 'official'` 时注册侧栏品牌（`packages/client/ui-brand-official/src/client/index.ts:21`）。我们构建 profile 是 `local`，侧栏品牌槽为空、首页 hero 标回退到官方鱼形动画。本包先停用官方行，再补位。

## 结构

| 文件 | 职责 |
|---|---|
| `cordis.patch.yml` | 停用 `ui-brand-official`，insert `our-ui-brand` |
| `src/index.ts` | Host 半边：空 `apply`（只有组合行） |
| `src/client/index.ts` | 客户端入口：`inject = ['slots']`，四个槽注册 |
| `src/client/branding/BrandMark.ts` | 占位图形：圆角方块 + 双色渐变 + 中心光点 |
| `src/client/branding/BrandName.ts` | 侧栏品牌名 |
| `src/client/branding/HeroFrame.ts` | 首页主视觉帧层（`display:contents`，不改变布局）|
| `src/client/branding/locales.ts` | **生成文件**：文案与调色板，来源 `brand.json` |
| `scripts/generate-branding.mjs` | 品牌源 → `locales.ts`，构建前置 |

替换资源时只改 `src/client/branding/` 下的组件与文案（文本经生成器来自品牌源）；注册逻辑不动。

## 槽

| 槽 | 类型 | 组件 |
|---|---|---|
| `sidebar.brand.mark` | single | `BrandMark`（宿主给 `size`）|
| `sidebar.brand.name` | single | `BrandName` |
| `conversation.hero.frame` | hoc | `HeroFrame`（带 id，非首页原样下传）|
| `conversation.hero.brand.mark` | single | `HeroBrandMark` |

## 构建

```sh
node scripts/generate-branding.mjs        # 生成 locales.ts（DSH_BRAND_DIR 可覆盖品牌源）
node scripts/generate-branding.mjs --check # 只校验生成物是否过期
pnpm build                                 # 生成 + tsdown
```

`lib/client.js` 由 `scripts/plugin-build.ts` 产出，React 与 `@deepseek-ai/*` 走壳的模块表，不内联、无运行时依赖。`files` 只含 `lib` 与 `cordis.patch.yml`；`dsh.client.inject` 声明 renderer/sidebar/conversation 三条类型边。

## 离线发行

```sh
pnpm pack:release          # 按 release/plugins.lock.json 校验并离线装临时 profile 验证
pnpm pack:release:update   # 版本变化时重写锁条目
```
