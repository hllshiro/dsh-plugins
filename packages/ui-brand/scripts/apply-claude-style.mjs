// 把本包的品牌资源写进 dsh-claude-style 的既定接缝：品牌图、品牌名、色板方案与品牌方案记录。
// 接缝只有三处，均不触及 dsh-claude-style 的代码：
//   1. <DSH_HOME>/dsh-claude-style/branding/ 下的图片文件（相对引用 ./branding/... 由此解析）；
//   2. profile 的 cordis.patch.yml 中 ui-skin-claude-style 行的 config（默认值）；
//   3. <DSH_HOME>/dsh-claude-style/appearance-overlays.json（页面每次加载读取，令品牌方案立即生效）。
// 用法：node scripts/apply-claude-style.mjs [--profile desktop] [--check]
import { createRequire } from 'node:module'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const here = dirname(fileURLToPath(import.meta.url))
const packageRoot = resolve(here, '..')
const dataDir = join(packageRoot, 'brand', 'claude-style')

const ROW_ID = 'ui-skin-claude-style'
const PLUGIN = 'dsh-claude-style'
const OVERLAY_KEYS = ['paletteSchemeOverrides', 'paletteSchemeDeleted', 'paletteColorsOverride', 'brandingPresetOverrides', 'brandingPresetDeleted', 'brandingPresetOverride', 'sidebarHidden']

const args = process.argv.slice(2)
const check = args.includes('--check')
const profileArg = args.indexOf('--profile')
const profile = profileArg === -1 ? 'desktop' : args[profileArg + 1]
if (profileArg !== -1 && (profile === undefined || profile.startsWith('--'))) {
  throw new Error('--profile 需要一个 profile 名')
}

const defaults = JSON.parse(readFileSync(join(dataDir, 'defaults.json'), 'utf8'))
const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const profileDir = join(home, 'profiles', profile)
const pluginDir = join(profileDir, 'node_modules', PLUGIN)
if (!existsSync(pluginDir)) throw new Error(`profile 未安装 ${PLUGIN}：${pluginDir}`)

const yaml = createRequire(join(profileDir, 'package.json'))('yaml')
const overlayPath = join(home, PLUGIN, 'appearance-overlays.json')
const configPath = join(profileDir, 'cordis.patch.yml')

const presets = defaults.brandingPresets
const schemes = defaults.paletteSchemes
const presetId = defaults.profileRow.brandingPreset
const schemeId = defaults.profileRow.paletteColors
if (!presets.some((record) => record.id === presetId)) throw new Error(`defaults.json 缺少品牌方案记录 ${presetId}`)
if (!schemes.some((record) => record.id === schemeId)) throw new Error(`defaults.json 缺少色板方案记录 ${schemeId}`)

const rowConfig = {
  brand: defaults.profileRow.brand,
  brandName: defaults.profileRow.brandName,
  paletteColors: schemeId,
  brandingPreset: presetId,
  paletteSchemes: schemes,
  brandingPresets: presets,
}

const overlayConfig = {
  paletteSchemeOverrides: schemes.map((record) => JSON.stringify(record)),
  paletteSchemeDeleted: [],
  paletteColorsOverride: schemeId,
  brandingPresetOverrides: presets.map((record) => JSON.stringify(record)),
  brandingPresetDeleted: [],
  brandingPresetOverride: presetId,
}

function assetTargets() {
  return Object.entries(defaults.assets).map(([target, source]) => ({ target: join(home, PLUGIN, ...target.split('/')), source: join(dataDir, source) }))
}

function readOverlay() {
  if (!existsSync(overlayPath)) {
    throw new Error(`缺少外观覆盖文件：${overlayPath}\n先启动一次 DSH，让 ${PLUGIN} 写出该文件`)
  }
  const overlay = JSON.parse(readFileSync(overlayPath, 'utf8'))
  for (const key of OVERLAY_KEYS) if (!Array.isArray(overlay[key]) && typeof overlay[key] !== 'string') throw new Error(`外观覆盖文件缺少字段 ${key}`)
  return overlay
}

function readDocument() {
  const document = yaml.parseDocument(readFileSync(configPath, 'utf8'))
  if (document.errors.length > 0) throw new Error(`无法解析 ${configPath}：${document.errors[0].message}`)
  return document
}

function findRow(document) {
  const items = document.contents?.items ?? []
  for (const item of items) {
    if (typeof item?.get !== 'function') continue
    if (item.get('id') === ROW_ID) return item
  }
  throw new Error(`${configPath} 中没有 ${ROW_ID} 行`)
}

function writeState() {
  for (const asset of assetTargets()) {
    mkdirSync(dirname(asset.target), { recursive: true })
    copyFileSync(asset.source, asset.target)
  }
  const overlay = readOverlay()
  writeFileSync(overlayPath, JSON.stringify({ ...overlay, ...overlayConfig }, null, 2) + '\n')
  const document = readDocument()
  const row = findRow(document)
  const config = row.get('config')
  if (config === undefined || typeof config.set !== 'function') throw new Error(`${ROW_ID} 行没有 config 映射`)
  for (const [key, value] of Object.entries(rowConfig)) config.set(key, value)
  writeFileSync(configPath, document.toString())
}

function inspectState() {
  const problems = []
  for (const asset of assetTargets()) {
    if (!existsSync(asset.target)) problems.push(`缺少图片 ${asset.target}`)
    else if (!readFileSync(asset.target).equals(readFileSync(asset.source))) problems.push(`图片与源不一致 ${asset.target}`)
  }
  const overlay = readOverlay()
  for (const [key, value] of Object.entries(overlayConfig)) {
    if (!isDeepStrictEqual(overlay[key], value)) problems.push(`外观覆盖字段 ${key} 与默认值不一致`)
  }
  const config = findRow(readDocument()).get('config')
  for (const [key, value] of Object.entries(rowConfig)) {
    const stored = config?.get?.(key)
    if (!isDeepStrictEqual(JSON.parse(JSON.stringify(stored)), value)) problems.push(`profile 配置字段 ${key} 与默认值不一致`)
  }
  return problems
}

if (check) {
  const problems = inspectState()
  if (problems.length > 0) {
    for (const problem of problems) console.error(`- ${problem}`)
    process.exit(1)
  }
  console.log(`品牌默认值已就位（profile ${profile}）`)
} else {
  writeState()
  const problems = inspectState()
  if (problems.length > 0) throw new Error('写入后自检失败：\n' + problems.join('\n'))
  console.log(`品牌默认值已写入（profile ${profile}）`)
  console.log(`图片目录：${join(home, PLUGIN, 'branding')}${sep}`)
  console.log(`配置文件：${configPath}`)
  console.log(`外观覆盖文件：${overlayPath}`)
}
