# AI Agent 插件开发仓库

DSH（DeepSeek Harness）插件的开发仓库：pnpm workspace 单仓多包，一个插件一个包。开发调试时经官方 `dsh plugin add link:` 机制把全部插件自动注入隔离的 DSH 运行时，`pnpm dev` 一条命令构建、注入并启动。

需求与边界见 `../ai-agent-plan/README.md`（硬约束、扩展位置分解、构建发行策略），此处只记录仓库自身的结构与用法。

## 快速开始

```sh
pnpm install    # 安装依赖（含 @deepseek-ai/dsh 运行时，版本锁定）
pnpm run check  # 类型检查
pnpm run inject # 构建全部插件并注入开发 profile，用 --dump-config 验证组合
pnpm dev        # 注入后启动 dsh web（后台 watch 重建插件）
```

`pnpm dev -- --no-open` 可禁止自动打开浏览器，其余参数同样透传给 `dsh web`。

## 目录结构

| 路径 | 职责 |
|---|---|
| `packages/*` | 插件包，一个插件一个包（清单见下） |
| `scripts/plugin-build.ts` | 构建共享预设：宿主半 ESM，客户端半产出 `__ModuleLoader__` 工厂包装 |
| `scripts/inject.mjs` | 自动注入：`link:` 安装进开发 profile 并验证组合（幂等） |
| `scripts/pack-release.mjs` | 离线发行：`pnpm pack` 出 tgz、按 `release/plugins.lock.json` 校验完整性、离线装临时 profile 验证 |
| `scripts/dev.mjs` | 开发入口：watch 重建 + 启动 `dsh web` |
| `dev/cordis.patch.yml` | 开发调试覆盖层，`pnpm dev` 经 `--patch` 传入 |
| `.dsh-dev/` | 隔离的开发 DSH_HOME（gitignore，勿手工修改其 profiles） |

## 插件清单

| 包 | 行 id | 类型 | 职责 |
|---|---|---|---|
| `@hllshiro/business-example` | `our-business-example` | host | 业务系统对接插件模板，每个业务系统一个 |
| `@hllshiro/ui-brand` | `our-ui-brand` | client | 自有品牌呈现（四个品牌 slot） |
| `@hllshiro/dsh-lanpost-bridge` | `our-dsh-lanpost-bridge` | host+client | DSH ↔ lanpost-im 适配（工具发消息、入站驱动会话、设置页） |

行 id 一律以 `our-` 开头，与官方配置行区分；各插件的机制归属与开发要点见各包 `src/index.ts` 注释与 `AGENTS.md`。

## 注入机制

- 每个插件包是标准 bundle：`dsh.bundle.patch` 声明 `cordis.patch.yml`，其中 `insert` 一行插件（行 id + 包名）。
- `scripts/inject.mjs` 把 `packages/*` 逐个以 `link:` 依赖安装进 `.dsh-dev/profiles/web`，安装走官方 `dsh plugin` 命令；随后 `dsh --profile web --dump-config` 验证每一行进入组合。
- 注入幂等：已安装的包跳过，可反复执行。
- 客户端插件经 `dsh-client-modules` 扫描进 `__DSH_BOOT__` 引导清单，`lib/client.js` 由 `/plugins/??<包名>/client.js&rev=<哈希>` 路由提供，整条外部客户端插件链路已在 `dsh web` 下验证。
- `DSH_HOME` 环境变量可指向其他 home（例如把插件注入自己的日常环境），默认 `<仓库>/.dsh-dev`。

## 品牌占位插件（`@hllshiro/ui-brand`）

官方 `@deepseek-ai/dsh-client-ui-brand-official` 只在 `DSH_CLIENT_BUILD_PROFILE === 'official'` 时注册侧栏品牌槽（`packages/client/ui-brand-official/src/client/index.ts:21`），local 构建下 `sidebar.brand.mark` / `sidebar.brand.name` 是空槽，首页 hero 标也会回退到官方鱼形动画。本包的第一职责是补上这四个槽，让换标检查在运行时始终有可查对象：

- 本包 `cordis.patch.yml` 先按 id 停用官方行 `ui-brand-official`，再插入 `our-ui-brand`；
- 客户端 `src/client/index.ts` 经 `ctx.slots.inject()` 占用 `sidebar.brand.mark`、`sidebar.brand.name`、`conversation.hero.frame`（HOC 帧层）、`conversation.hero.brand.mark`；
- 只从官方包 `import type` 契约，不 import 官方值；React/Cordis 由壳的模块表提供，`lib/client.js` 只 `require('react')`。

**资源与文本集中替换**：所有呈现集中在 `packages/ui-brand/src/client/branding/`——`BrandMark.ts`（占位图形，侧栏与 hero 共用）、`BrandName.ts`（侧栏名）、`HeroFrame.ts`（首页主视觉帧层与文案排版）、`locales.ts`（生成文件，勿手改）。替换品牌时只改 `brand.json` 与占位组件，不动注册逻辑。

**文案来自品牌源生成**（不写死客户端文本）：构建前跑 `packages/ui-brand/scripts/generate-branding.mjs`，从 `DSH_BRAND_DIR`（默认 `../dsh-desktop-rebrand/branding`）读 `brand.json` 与 `locale/zh.json`，生成为 `src/client/branding/locales.ts`；源目录缺失或生成物过期直接构建失败，`pnpm --filter @hllshiro/ui-brand run check:brand` 可单独核对。

**离线发行**：`pnpm pack:release` 构建并用 `pnpm pack` 产出 `release/artifacts/*.tgz`，按 `release/plugins.lock.json` 的 `{name, version, integrity: sha512-…}` 校验，再以 `file:` 依赖离线装入临时 profile 验证 `lib/client.js`、`cordis.patch.yml` 与模块包装格式。首次或升级版本时用 `pnpm pack:release:update` 重写锁条目（`--filter @hllshiro/ui-brand` 只重打指定包，其余锁条目原样保留）；产物线（`dsh-desktop-rebrand`）复用同一锁格式。

**发布到私服**：私服是 Verdaccio（`http://192.168.2.8:4873/`），`@hllshiro` 作用域在 `~/.npmrc` 里指向它并带 authToken（token 只在本机，不进仓库）。包内 `publishConfig.registry` 固定到私服、`private` 必须去掉（只靠作用域路由防误发公网）。发布：`pnpm --filter <包名> publish --no-git-checks`（版本已被占用时先升 `version`，再从源码重新构建）。`release/plugins.lock.json` 记录的是本仓库 `pnpm pack` 产物，与私服 tgz 是两条通道，integrity 不要求相同。

**验收**：装进 profile 启动后 ① 侧栏出现占位名 + 占位图形（无官方图形）② 首页出现 hero 占位 ③ 壳层负责窗口标题/关于的占位厂商文案 ④ 产物扫描无官方品牌残留（`local` 构建的 `本地构建`、`FishLogo`、`PixelWhale` 等，由 `pack:release` 校验）。

## 开发循环

| 改动 | 生效方式 |
|---|---|
| host 插件代码 | 保存后 watch 自动重建，需重启 `dsh web` |
| 客户端插件代码 | 保存后 watch 自动重建，运行中的页面经 rev 重哈希自动刷新 |
| `dev/cordis.patch.yml` | HMR 热组合，无需重启 |
| 新增插件包 | `pnpm run inject` 后重启 `dsh web` |

调试排查顺序：`dsh --profile web --dump-config` 看行是否进组合，激活审计看 fiber 是否因服务缺失停在 inactive，`ctx.logger` 输出带 fiber 名。

## 版本策略

`@deepseek-ai/*` 依赖精确锁定（当前 dsh `0.2.2-rc.5`、cordis `4.1.0`），升级即改版本号并全量回归；API 处于 pre-stable，机制事实以 `../deepseek-harness` 仓库源码为准。

## 已知限制

- `link:` 依赖指向本仓库源码目录，安装产物不包含构建结果拷贝；发行打包另行处理（见 `../ai-agent-plan/README.md` 第 6 节）。
- 客户端共享预设目前只处理 JavaScript 与 TypeScript；CSS Modules、样式与图片资源管道需要时先扩展 `scripts/plugin-build.ts`。
