# DSH 插件开发规范

## 1. 适用范围与依据

本规范适用于本仓库 `D:\Project\AI\dsh-plugins` 中的全部 DSH 插件包，以及围绕这些插件执行的编写、构建、注入、调试、验收、打包和发布操作。

依据是仓库内 `node_modules\@deepseek-ai\dsh` 的官方文档与源码，以及日常实例的版本号。日常实例的安装包位于 `app.asar` 归档内，PowerShell 不能直接读取其中的文件。核对接口时使用同版本的仓库依赖，或者 `dsh-doc` 技能提供的资料。DSH 处于 pre-stable 阶段，升级日常实例后必须重新核对第 11 节列出的接口。

优先级：用户在当前对话中的明确要求 > 仓库根 `AGENTS.md` > 本规范 > 子模块 `AGENTS.md` > 官方文档。

本规范只约束开发行为，不改变日常实例的配置。日常实例的插件安装由用户在界面中确认，安装步骤见第 8 节。

## 2. 隔离边界

### 2.1 三个位置

| 位置 | 当前机器的路径 | 开发期间的权限 |
| --- | --- | --- |
| 日常主目录 | `C:\Users\18037\.dsh` | 只读。禁止写入任何文件 |
| 隔离开发主目录 | `D:\Project\AI\dsh-plugins\.dsh-dev` | 可以写入。全部开发运行只使用这个目录 |
| 仓库工作区 | `D:\Project\AI\dsh-plugins` | 可以写入。构建、测试、临时文件都放在这里 |

`<仓库>` 指包含 `pnpm-workspace.yaml` 的目录。隔离开发主目录只能是 `<仓库>\.dsh-dev`，不得指向日常主目录，不得指向日常主目录的子目录，也不得指向其他项目的 `.dsh-dev`。

日常主目录里的 `profiles\desktop` 由桌面应用管理。开发过程不得把该目录复制到隔离主目录后继续使用，因为其中的绝对路径、凭据和插件链接都指向日常环境。

### 2.2 环境变量

| 变量 | 日常实例中的值 | 开发实例的要求 |
| --- | --- | --- |
| `DSH_HOME` | `C:\Users\18037\.dsh` | 必须覆盖为 `<仓库>\.dsh-dev` |
| `DSH_PROFILE` | `desktop` | 必须移除。由 `--profile web` 指定 |
| `DSH_PROFILE_DIR` | `C:\Users\18037\.dsh\profiles\desktop` | 必须移除。由 CLI 计算 |
| `DSH_INSTALL_DIR` | 日常实例安装目录 | 只读。不得写入 |
| `DSH_NODE_EXECUTABLE` | `DeepSeek Harness.exe` | 必须移除。开发实例使用仓库的 `node` |
| `DSH_WEB_URL` | `http://127.0.0.1:55229` | 必须移除。开发地址固定为 `http://127.0.0.1:3080` |
| `DSH_SESSION_ID` | 当前代理会话 | 必须移除。开发实例创建自己的会话 |
| `DSH_SHELL` | `1` | 必须移除 |

规则：

1. 开发脚本的 `DSH_HOME` 只能由仓库路径计算，不得把父进程的 `DSH_HOME` 作为默认值。
2. 启动开发实例前清除除 `DSH_HOME` 以外的全部 `DSH_*` 变量。
3. 任何命令都不得使用日常实例的 `DSH_WEB_URL`，不得向 `127.0.0.1:55229` 发起请求。
4. 需要核对日常实例的版本时，读取它的 `package.json` 元数据，或者查看桌面应用的关于页面。不得执行安装目录内的脚本。

### 2.3 启动前断言

在启动开发实例、执行注入、执行 `--dump-config` 之前，必须运行以下检查。任何一项失败就停止，不继续执行后续命令。

```powershell
$repo = (Resolve-Path '.').Path
$devHome = [System.IO.Path]::GetFullPath((Join-Path $repo '.dsh-dev'))
$liveHome = [System.IO.Path]::GetFullPath((Join-Path $env:USERPROFILE '.dsh'))

if ($devHome -eq $liveHome) { throw "隔离主目录不能等于日常主目录：$devHome" }
$sep = [System.IO.Path]::DirectorySeparatorChar
if ($devHome.StartsWith($liveHome + $sep)) { throw "隔离主目录不能位于日常主目录内：$devHome" }
if ($liveHome.StartsWith($devHome + $sep)) { throw "隔离主目录不能包含日常主目录：$devHome" }

$devPort = 3080
if ($devPort -eq 55229) { throw "开发端口不能是日常实例端口" }
$occupied = Get-NetTCPConnection -LocalPort $devPort -State Listen -ErrorAction SilentlyContinue
if ($occupied) { throw "端口 $devPort 已经被进程 $($occupied.OwningProcess) 占用" }
```

### 2.4 启动契约

开发实例必须同时满足：

- 主目录：`<仓库>\.dsh-dev`。
- profile：`web`。
- 监听地址：`127.0.0.1`。
- 端口：`3080`。
- 覆盖层：`dev/cordis.patch.yml`。
- 浏览器：`--no-open`。
- 进程：仓库 `node` 运行 `node_modules\@deepseek-ai\dsh\lib\bin.js`。

首次准备：

- 如果 `<仓库>\.dsh-dev` 不存在，运行 `pnpm run inject` 将会初始化它。
- 如果 `<仓库>\.dsh-dev` 来自旧仓库路径，其中的 `@hllshiro/*` 依赖指向其他目录，确认路径后删除整个 `<仓库>\.dsh-dev`，再运行 `pnpm run inject` 重新初始化。
- 不得把日常主目录的 profile 复制到 `<仓库>\.dsh-dev`。

手动命令：

以下命令在仓库根目录执行。本文中的 `dsh` 指仓库内 `node_modules\@deepseek-ai\dsh\lib\bin.js`，除非特别说明。

```powershell
$repo = (Resolve-Path '.').Path
$env:DSH_HOME = Join-Path $repo '.dsh-dev'
$dshVariables = Get-ChildItem Env: | Where-Object {
  $_.Name -like 'DSH_*' -and $_.Name -ne 'DSH_HOME'
}
foreach ($item in $dshVariables) { Remove-Item "Env:$($item.Name)" }

pnpm run inject

node (Join-Path $repo 'node_modules\@deepseek-ai\dsh\lib\bin.js') `
  --profile web `
  --patch (Join-Path $repo 'dev\cordis.patch.yml') `
  --host 127.0.0.1 `
  --port 3080 `
  --no-open
```

`pnpm run dev` 只有在满足本节全部条件时才可以使用。启动脚本必须显式传入上述主目录、profile、端口、覆盖层与 `--no-open`，不得继承父进程的环境变量。

### 2.5 日常主目录的写保护

- 禁止运行 `dsh plugin --profile desktop ...`。CLI 将会拒绝，桌面应用独占这个 profile。
- 禁止在 `C:\Users\18037\.dsh` 内运行 `pnpm install`、`pnpm add`、`pnpm update`。
- 禁止编辑 `profiles\desktop\package.json`、`profiles\desktop\cordis.patch.yml`、`profiles\web\package.json`、`profiles\web\cordis.patch.yml`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`。
- 禁止编辑 `.credentials.yaml`、`settings.yaml`、`desktop-preferences*.json`、`sessions\**`、`storages\**`、`logs\**`、`cache\**`、`recovery\**`、`rewind-snapshots\**`。
- 允许读取日常主目录的文件用于版本核对和故障排查。读取时不得触发写入。
- `scripts/pack-release.mjs` 只在仓库内工作，可以在开发期间运行。它不加载 DSH 运行时。
- 只有第 8 节的发布安装可以在用户确认后写入日常实例，写入动作由插件管理器执行。

### 2.6 开发前后的隔离验收

在开始任务前记录，在任务结束后复验：

```powershell
$live = Join-Path $env:USERPROFILE '.dsh'
$liveProfile = Join-Path $live 'profiles\desktop'
$files = @('package.json', 'cordis.patch.yml', 'pnpm-lock.yaml') |
  ForEach-Object { Join-Path $liveProfile $_ } |
  Where-Object { Test-Path $_ }
Get-FileHash $files | Select-Object Path, Hash

$liveListener = Get-NetTCPConnection -LocalPort 55229 -State Listen | Select-Object -First 1
$liveListener | Select-Object LocalAddress, LocalPort, OwningProcess
if ($liveListener) {
  Get-Process -Id $liveListener.OwningProcess | Select-Object Id, StartTime
} else {
  Write-Host '日常实例没有在 55229 监听'
}
```

通过标准：

1. 日常 desktop profile 的 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml` 的哈希与任务开始前一致。
2. `55229` 的监听进程号与任务开始前一致。
3. 监听 `55229` 的进程号与启动时间没有变化。
4. 开发实例的 `--dump-config` 输出中，profile 层、home 层、`--patch` 层的路径都在 `<仓库>\.dsh-dev` 或仓库内，没有 `C:\Users\18037\.dsh`。
5. 开发实例的启动日志没有把 `C:\Users\18037\.dsh` 列为配置层。

如果第 1 到 3 项有任何一项不一致，立即停止开发，按第 9 节处置。

### 2.7 端口与进程

- 开发实例只监听 `127.0.0.1:3080`。
- 日常实例监听 `127.0.0.1:55229`。开发过程不得停止、重启、连接或调试这个端口。
- 如果 3080 被占用，先查明占用进程，停止占用进程后再启动。不得自动改用其他端口，不得回退到 55229。
- 不得同时启动两个开发实例。需要重启时先停止旧进程，确认 3080 释放。
- 开发实例的浏览器页面使用启动日志打印的 token URL，主机与端口固定为 `127.0.0.1:3080`。

## 3. 插件形态与导出契约

### 3.1 导出形式

宿主插件与双面包必须具名导出以下成员，不得提供 default export：

| 成员 | 要求 |
| --- | --- |
| `name` | 插件名称，字符串，与包名区分 |
| `inject` | 依赖的宿主服务名称数组。没有依赖时导出空数组 |
| `Config` | 使用 schemastery 定义的配置模式。没有配置时省略 |
| `apply` | 插件主体，接收 `ctx` 与配置 |

```ts
import type { Context } from '@deepseek-ai/cordis'

export const name = 'our-example'
export const inject = ['tools']

export function apply(ctx: Context) {
  ctx.effect(() => ctx.on('agent/pre-step', (props, next) => next()))
}
```

class plugin 与 object plugin 同样只能使用具名导出。同一个文件只能选择一种形式，不得同时导出 function 与 class。

宿主半为空的客户端包只导出 `apply`，不导出 `name`、`inject`、`Config`。

### 3.2 生命周期与清理

- 每一项注册都必须经过 `ctx.effect()` 或 `ctx.on()` 记账，插件卸载时全部回卷。
- 禁止模块级副作用注册。不在模块顶层调用 `ctx.*`，不在模块顶层创建定时器、监听器、文件句柄。
- `ctx.plugin()` 注册子插件。子插件的清理由父 fiber 负责。
- 插件卸载后，不得残留定时器、事件监听器、DOM 节点、HTTP 路由、文件监听器。
- 清理函数必须幂等。重复调用不抛出异常。

### 3.3 依赖注入与激活

- `inject` 只列出插件真正使用的服务。缺少服务时 fiber 停在 `inactive`，插件不会激活。
- 排查插件没有生效时，先看 `--dump-config` 的组合行，再看 fiber 状态与 `ctx.logger` 输出。
- 不得用轮询、延时或 `setTimeout` 等待服务出现。服务由 Cordis 的 fiber 机制驱动。
- 不得在 `inject` 中声明没有使用的服务，避免不必要的激活顺序约束。

### 3.4 配置

- 配置使用 `Config` 导出，由 schemastery 校验。校验失败时插件激活失败，并在日志中给出字段路径。
- 配置的默认值写在 schema 中。运行时不对缺失字段做隐式补全。
- profile 的 `cordis.patch.yml` 中 `config` 字段是整体替换。覆盖配置时必须写完整对象，不得只写变更字段。
- 配置变更后需要重启宿主才生效。客户端配置通过宿主服务读取，不在浏览器缓存副本。

### 3.5 扩展点选择

按影响范围从弱到强选择：

1. 客户端 slot、主题 token、样式。
2. 工具、技能、提示词段。
3. 会话事件监听器。
4. waterfall 拦截器。

只能使用满足需求的最弱扩展点。修改模型输入时使用 `agent/pre-step`、`agent/request`、`llm/stream`；修改工具结果时使用 `tools/*` 中对应的结果事件，具体事件名以当前版本源码为准。waterfall 监听器必须调用 `next()` 委托。`agent/turn-stopping` 例外，它串行执行并且没有 `next()`。

- guard 必须同步执行。不得在 guard 中执行异步操作。
- 不得追加新的事件类型。需要跨轮状态时使用 `sessionProjections`。
- 不得修改会话日志的原始记录。需要派生数据时写 projection。
- 拦截器出错时就地抛出异常，不捕获后继续。

### 3.6 工具、技能、提示词

- 工具 schema 必须稳定。模型可见的描述、参数名、枚举值不包含动态内容。
- 工具执行失败时返回结构化错误。不把异常吞掉后返回空结果。
- 技能正文只写调用时机、参数含义、结果解读。算法、业务规则、数据样本、内部端点留在 CLI 或 MCP 的实现侧。
- 技能正文以插件代码字符串或 provider `get()` 的运行时返回值提供。仓库里不为技能正文建立明文 `.md` 文件。
- 内部技能设置 `userInvocable: false`。
- 提示词段使用 `ctx.systemPrompt.section()` 注册。内容保持确定性，不插入时间戳、随机数、会话编号。
- 模型可见内容的变更必须在 `dsh web` 会话中实测一次调用路径。

### 3.7 客户端

- 双面包的 `package.json` 必须包含 `exports["./client"]`，指向 `lib/client.js`。
- `dsh.client` 声明 `platform: "web"` 与 `inject`。`inject` 只列出模块表内的包。
- 客户端运行时只能 import `react`、`react-dom`、`dsh.client.inject` 中声明的 `@deepseek-ai/*` 包，以及本包相对路径。
- 禁止跨插件值导入。插件之间通过 cordis 服务与 slot 协作。
- slot 注册必须声明自己渲染的 `children`。向其他插件声明的插槽贡献内容时使用 `ctx.slots.inject()` 等待声明出现。
- 客户端代码不得替换应用根节点，不得在模块加载时执行副作用。
- 样式使用宿主主题 token。不硬编码颜色、间距、字体。
- 客户端 bundle 必须由 `scripts/plugin-build.ts` 的 `pluginBuilds()` 产出。不得手写 `__ModuleLoader__` 包装。

### 3.8 打包与清单

插件包的 `package.json` 必须包含：

```json
{
  "name": "@hllshiro/our-example",
  "version": "0.1.0",
  "type": "module",
  "main": "lib/index.js",
  "exports": {
    ".": "./lib/index.js",
    "./client": "./lib/client.js"
  },
  "files": ["lib", "cordis.patch.yml"],
  "dsh": {
    "engines": { "dsh": ">=0.3.0-rc.1" },
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": { "platform": "web", "inject": [] }
  }
}
```

仅宿主包省略 `exports["./client"]` 与 `dsh.client`。

字段位置随版本变化。仓库内 0.2.2 的官方文档使用顶层 `engines.dsh`，当前 0.3.0 日常实例中的 `dsh-ui-style` 使用 `dsh.engines.dsh`。新插件按目标版本声明，并在安装前用插件管理器确认一次。

`cordis.patch.yml` 的最小形式：

```yaml
- insert:
    - id: our-example
      name: '@hllshiro/our-example'
```

规则：

- 行 id 以 `our-` 开头，全局唯一。不得与官方行或其他插件的行重复。
- `dsh.engines.dsh` 必须覆盖目标日常实例的版本。禁止写 `*`、`latest`。
- `@deepseek-ai/*` 依赖使用精确版本或有限范围。禁止 `latest`、`workspace:*` 等浮动标签。
- `files` 使用白名单，不把 `src`、`test`、`docs`、`.map` 打进发布包。
- `prepare` 脚本只做构建，不访问网络、不写仓库外路径。通过 Git 地址安装时，`prepare` 会在用户机器上执行。
- 发布包不包含 `.env`、凭据、日志、本地绝对路径。

## 4. 仓库工程约定

### 4.1 目录与工具

| 路径 | 作用 |
| --- | --- |
| `packages/<name>/` | 独立插件包 |
| `packages/dsh-ui-style/` | git 子模块，独立 npm 工具链 |
| `scripts/inject.mjs` | 注入依赖并执行 `--dump-config` 验证 |
| `scripts/dev.mjs` | 启动开发实例 |
| `scripts/plugin-build.ts` | host 与 client 的构建预设 |
| `scripts/pack-release.mjs` | 生成发布包并校验完整性 |
| `dev/cordis.patch.yml` | 开发覆盖层 |
| `docs/` | 规范与设计文档 |
| `pnpm-workspace.yaml` | 工作区清单 |

- 根工作区使用 pnpm。`packages/dsh-ui-style` 是 git 子模块，使用独立的 `npm` 工具链，根 `pnpm -r` 不进入该目录。
- 新增插件在 `packages/` 下建立独立包，包名使用 `@hllshiro/` 前缀。
- 每个包的构建入口是 `scripts/plugin-build.ts` 的 `pluginBuilds()`。不得手写构建脚本复制包装逻辑。
- 根 `package.json` 的 `check`、`build`、`inject`、`pack:release` 是统一入口。子模块的命令在子模块目录执行。

### 4.2 代码规则

- 直接 import 需要的库。禁止用 `try/catch` 包裹 import。
- 出错就地抛出异常。禁止捕获错误后吞掉，禁止静默回退。
- 禁止 mock、伪造实现、只为通过测试的绕过。
- 禁止用程序化方式修改任何代码，包括脚本、heredoc、`sed`、`perl` 等。所有代码改动都通过编辑工具完成。
- 禁止手写成熟文件格式的 parser。使用第三方库解析。
- 注释使用中文，标识符保持英文。注释只解释代码无法表达的原因、约束和失败模式。
- 临时文件、调试脚本、截图放在 `.debug/`，该目录被 gitignore。
- 禁止读写系统临时目录。

### 4.3 技能与会话层

- 技能正文不建立明文文件。正文由插件内字符串或 provider 运行时返回。
- 会话层拦截统一走 `agent/pre-step`、`agent/request`、`llm/stream`。不通过修改工具结果或全局变量绕过会话记录。
- 需要跨轮记忆时使用 `sessionProjections`。不追加新事件类型。
- 拦截器只修改当前请求需要的内容。不把完整会话复制到内存或日志。

### 4.4 模型可见内容的稳定性

- 工具描述、schema、提示词段、技能正文在两次构建之间保持字节级一致。
- 不在模型可见文本中插入时间、随机数、会话编号、构建编号、绝对路径。
- 动态数据通过工具参数或运行时服务传递，不进入提示词模板。
- 修改模型可见内容后，清理旧会话并新建会话验证，避免 KV Cache 掩盖问题。

### 4.5 品牌与文案

- 面向用户的名称、描述、图标放在插件清单与 `locale` 资源中。
- 客户端不散落硬编码的品牌文本。换标通过宿主品牌来源或设置项完成。
- 发布包的品牌禁用词检查以 `scripts/pack-release.mjs` 为准。检查失败时停止发布。

## 5. 开发流程

### 5.1 开始任务

1. 读取仓库根 `AGENTS.md` 与目标包的 `AGENTS.md`。
2. 读取目标包涉及的官方文档与 DSH 源码接口。API 处于 pre-stable，不凭记忆编写。
3. 读取日常实例的 `package.json` 元数据，确认目标版本。
4. 如果仓库的 `@deepseek-ai/dsh` 版本与日常实例不同，先升级仓库依赖并完成回归，再开始插件开发。
5. 运行第 2.3 节的断言。
6. 记录第 2.6 节的隔离基线。

### 5.2 实现与调试

1. 修改 `packages/<name>/src` 下的源码。
2. 运行 `pnpm run check` 与 `pnpm run build`。
3. 运行 `pnpm run inject`，确认 `--dump-config` 中出现 `our-` 行 id。
4. 使用第 2.4 节的手动命令启动开发实例。
5. 在启动日志打印的 3080 URL 上验证功能。
6. 修改客户端 bundle 后刷新页面。修改宿主代码后重启开发实例。
7. 每次重启前确认 3080 已经释放，55229 没有被触碰。

### 5.3 完成判据

一个改动只有同时满足以下条件才算完成：

1. `pnpm run check` 通过。
2. `pnpm run build` 通过。
3. `pnpm run inject` 通过，新增插件的行 id 出现在 `--dump-config` 中。
4. 模型可见内容在 `dsh web` 会话中实测通过。
5. 客户端呈现变化在 `dsh web` 界面确认，刷新后不残留。
6. 卸载插件后重新加载，没有残留注册、定时器、DOM 节点。
7. 第 2.6 节的隔离复验全部通过。

### 5.4 提交

- 一个提交只包含一个逻辑改动。不提交 WIP、无关格式化、构建产物。
- 提交信息使用中文，采用约定式前缀：`feat:`、`fix:`、`docs:`、`chore:`、`test:`。
- `lib/`、`.dsh-dev/`、`.debug/`、`release/artifacts/`、`node_modules/` 不提交。
- 子模块的改动在子模块内单独提交，再更新父仓库的子模块指针。
- 推送前运行完整检查。不把失败的检查推送到远端。

## 6. 验收清单

| 检查项 | 命令或操作 | 通过标准 |
| --- | --- | --- |
| 类型检查 | `pnpm run check` | 退出码 0 |
| 构建 | `pnpm run build` | 退出码 0。`lib/index.js` 存在 |
| 注入 | `pnpm run inject` | 退出码 0。`--dump-config` 包含 `our-` 行 id |
| 配置层 | `dsh --profile web --dump-config`，`DSH_HOME` 指向 `.dsh-dev` | 所有配置层路径位于 `.dsh-dev` 或仓库内，没有日常主目录路径 |
| 开发实例 | 启动日志打印的 3080 URL | 页面加载，日志没有 55229 |
| 工具调用 | 在 `dsh web` 会话中调用新增工具 | 返回结构符合 schema，错误路径返回结构化错误 |
| 技能 | 在 `dsh web` 会话中触发技能 | 正文加载，`userInvocable` 行为符合声明 |
| 提示词 | 新建会话，检查系统提示词段 | 内容确定，没有动态片段 |
| 客户端 | 刷新页面，检查 slot 与主题 | 渲染正确，刷新后不残留 |
| 卸载 | `dsh plugin --profile web remove <pkg>`，重启开发实例 | 行消失，没有残留副作用 |
| 打包 | `pnpm run pack:release` | 产物生成，完整性校验通过 |
| 隔离复验 | 第 2.6 节 | 日常主目录哈希、55229 监听进程不变 |

## 7. 发布包

### 7.1 打包

- 运行 `pnpm run pack:release` 生成 `release/artifacts/*.tgz` 与 `release/plugins.lock.json`。
- 发布包的 `package.json` 必须包含 `dsh.bundle.patch`、`files` 白名单、`dsh.engines.dsh`。
- 双面包必须包含 `lib/client.js`，并且文件开头是 `window.__ModuleLoader__.load({ id: "<包名>", factory: (require) => {`。
- 发布包不得包含品牌禁用文本。`pack-release.mjs` 的检查失败时停止发布。
- 安装验证在 `.pack-verify/<pkg>` 中进行。验证使用离线安装，不启动 DSH 运行时，不写日常主目录。

### 7.2 版本

- `version` 使用 SemVer。预发布版本带 `-rc.N` 或 `-alpha.N` 后缀。
- `dsh.engines.dsh` 的最小版本必须小于或等于日常实例版本。最大版本不限制到未来主版本时使用 `>=`。
- 升级日常实例后，先更新 `dsh.engines.dsh` 的下限，再重新运行验收。
- 不兼容的版本通过插件的版本豁免机制处理。豁免只针对精确的 `包名@版本` 与精确的 DSH 版本，并且需要用户确认。

## 8. 安装到日常实例

安装动作只能在以下条件全部满足后执行：

1. 目标插件已经在与日常实例相同版本的 DSH 上完成第 6 节的验收。
2. 发布包已经生成，完整性校验通过。
3. 用户在界面中明确确认安装。

安装通过插件管理器执行。把 `.tgz` 交给插件管理器的安装入口，由插件管理器写入日常 profile。禁止手工编辑日常 profile 的 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`。

安装后验证：

- 日常实例的监听进程号与启动时间没有变化。如果需要重启，由用户决定。
- 插件的设置页、工具、技能、客户端呈现符合验收结果。
- 卸载通过插件管理器执行。卸载后确认 profile 中没有残留的 `link:` 或 `file:` 依赖。

如果安装后日常实例出现异常，停止继续操作，保留日志，按第 9 节处置。不通过手工编辑 profile 尝试修复。

## 9. 事故处置

### 9.1 写入了日常主目录

1. 立即停止当前开发实例与相关命令。
2. 记录被修改的文件、时间、命令与输出。
3. 不删除、不覆盖、不手工还原日常 profile 文件。
4. 告知用户，由用户决定是否通过插件管理器卸载或恢复。
5. 在隔离复验通过之前，不继续开发。

### 9.2 开发实例占用了 55229

1. 立即停止开发实例。
2. 确认 55229 的监听进程恢复为日常实例的进程。
3. 检查开发命令的端口参数与 `DSH_WEB_URL`。
4. 修复启动脚本的端口断言后，重新运行第 2.3 节。

### 9.3 日常实例行为变化

1. 停止开发操作。
2. 对比第 2.6 节的基线，确认变化来自开发操作还是用户操作。
3. 如果变化来自开发操作，记录完整命令与配置层，交给用户。
4. 不重启、不调试、不连接日常实例，除非用户明确要求。

## 10. 禁止事项

- 禁止修改 `node_modules/@deepseek-ai/dsh`、日常实例安装目录、`app.asar`。
- 禁止运行 `dsh plugin --profile desktop ...`。
- 禁止在 `C:\Users\18037\.dsh` 内运行任何包管理命令。
- 禁止手工编辑 profile 的 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`。
- 禁止把开发实例的 `DSH_HOME` 指向日常主目录。
- 禁止向 `127.0.0.1:55229` 发起请求、打开页面、执行浏览器自动化。
- 禁止在开发实例中加载日常 profile 的插件集合。
- 禁止提交 `.dsh-dev/`、`.debug/`、`release/artifacts/`、凭据、日志。
- 禁止用 mock、伪造数据、静默回退通过验收。
- 禁止在模型可见文本中插入动态内容。

## 11. 升级后的复核

DSH 升级后，依次复核：

1. `dsh --help`、`dsh plugin --help` 的参数与子命令。
2. 插件导出契约：`name`、`inject`、`Config`、`apply`。
3. 生命周期：`ctx.effect`、`ctx.on`、`ctx.plugin` 的清理语义。
4. 扩展点：`agent/pre-step`、`agent/request`、`llm/stream`、`tools/*` 的签名与 `next()` 语义。
5. 客户端：`dsh.client`、`exports["./client"]`、模块表、slot API。
6. 打包：`dsh.bundle.patch`、`dsh.engines.dsh`、`files`。
7. profile：`dsh plugin` 的命令、profile 初始化、`--dump-config` 的层顺序。
8. 版本：日常实例版本、仓库 `@deepseek-ai/dsh` 版本、`dsh.engines.dsh` 下限。
9. 验收：第 6 节全部项目在新版本上重新运行。

复核结果写回本文与仓库根 `AGENTS.md`。不保留旧版本的接口说明。

## 12. 架构示意

```mermaid
flowchart LR
  subgraph ISO["隔离开发域"]
    Repo["dsh-plugins 仓库"] --> DevHome[".dsh-dev 主目录"]
    DevHome --> DevProfile["profiles/web"]
    DevProfile --> DevServer["dsh web 127.0.0.1:3080"]
    DevServer --> Verify["第 6 节验收"]
  end
  subgraph DAILY["日常域（开发期间只读）"]
    LiveHome["C:/Users/18037/.dsh"]
    LiveApp["127.0.0.1:55229"]
  end
  Verify -->|"发布包，用户确认后安装"| LiveApp
```

## 13. 术语

| 术语 | 含义 |
| --- | --- |
| 日常实例 | 用户当前使用的 DSH 桌面应用，监听 `127.0.0.1:55229` |
| 开发实例 | 由仓库启动的 DSH Web 进程，使用 `.dsh-dev`，监听 `127.0.0.1:3080` |
| 隔离开发主目录 | `<仓库>\.dsh-dev`，开发实例的 `DSH_HOME` |
| profile | `$DSH_HOME/profiles/<name>`，包含依赖、补丁与锁文件 |
| bundle patch | 插件包 `dsh.bundle.patch` 指向的 `cordis.patch.yml`，向 profile 组合插入行 |
| 行 id | `cordis.patch.yml` 中条目的 `id`，本项目使用 `our-` 前缀 |
