# 品牌默认值（dsh-claude-style）

本目录把 `../dsh-desktop-rebrand/branding/` 的品牌资源转成 [dsh-claude-style](https://github.com/Nwflower/dsh-claude-style) 已声明的接缝，令它在不修改自身代码的前提下呈现内网智能体的品牌。脚本在 `packages/ui-brand/scripts/apply-claude-style.mjs`。

## 三个接缝

| 接缝 | 位置 | 作用 |
|---|---|---|
| 品牌图片 | `$DSH_HOME/dsh-claude-style/branding/intranet/mark.svg` | 品牌方案记录以 `./branding/intranet/mark.svg` 相对引用，由宿主按插件目录解析并通过 `BRANDING_ASSET_PATH` 返回 |
| profile 配置 | `%DSH_HOME%/profiles/<profile>/cordis.patch.yml` 的 `ui-skin-claude-style` 行 | 持久默认值：`brand`、`brandName`、`paletteColors`、`brandingPreset`、`paletteSchemes`、`brandingPresets` |
| 外观覆盖 | `$DSH_HOME/dsh-claude-style/appearance-overlays.json` | 页面加载时读取；写入 `paletteColorsOverride`、`brandingPresetOverride`、`paletteSchemeOverrides`、`brandingPresetOverrides` 后刷新即生效 |

`sidebarHidden` 等既有字段原样保留。`defaults.json` 是唯一数据源：`profileRow` 写默认值，`assets` 映射图片落点，`brandingPresets` 与 `paletteSchemes` 是记录本体（覆盖文件里存为 JSON 字符串，配置行里存为结构化对象，两者都由脚本从同一份记录派生）。

## 运行

```powershell
pnpm --filter @hllshiro/ui-brand apply:claude-style
pnpm --filter @hllshiro/ui-brand check:claude-style
```

`--profile <name>` 指定 profile，缺省 `desktop`。写入后立即自检；`--check` 只比对图片字节、覆盖文件字段与配置行字段，未就位时逐条列出差异并以非零码退出。

## 生效范围

- 品牌图形（侧栏标记、折叠栏标记、首屏标记）来自覆盖文件与图片资产，刷新页面即生效。
- 色板（强调色、画布、正文、代码、链接）来自 `paletteSchemes` 记录，记录来自配置行，刷新后由宿主设置表单装载，随后由品牌功能写入 CSS 变量。
- `brandName` 只在配置行中，宿主启动时装载进设置表单，改动后重启 DSH 生效。

## 不覆盖的内容

- 首屏标题与副标题是 dsh-claude-style 自己的文案，不在它暴露的品牌偏好里。
- 字体、圆角、动效等外观风格属于皮肤本体。

## 恢复

删除 `cordis.patch.yml` 中上述六个字段的内容（`brandName`、`paletteColors`、`brandingPreset` 置空，两个记录列表置空）并清空覆盖文件的四个 override 字段，刷新页面即回到皮肤默认品牌。
