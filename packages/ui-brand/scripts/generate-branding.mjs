// 从品牌源（dsh-desktop-rebrand/branding）生成客户端品牌文案常量。
// 品牌源是产品仓库的唯一文本源；本脚本只做"源 → 常量"的确定性转换，不在插件里手写文案。
// 用法：
//   node scripts/generate-branding.mjs           生成 src/client/branding/locales.ts
//   node scripts/generate-branding.mjs --check   只校验已生成文件与品牌源一致（不一致退出 1）
// 品牌源目录解析顺序：DSH_BRAND_DIR → 本仓库同级的 dsh-desktop-rebrand/branding。
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageDir = fileURLToPath(new URL('..', import.meta.url))
const output = join(packageDir, 'src', 'client', 'branding', 'locales.ts')
const checkOnly = process.argv.includes('--check')

function fail(message) {
  console.error(`generate-branding: ${message}`)
  process.exit(1)
}

function resolveBrandDir() {
  const explicit = process.env.DSH_BRAND_DIR
  if (explicit !== undefined && explicit !== '') return resolve(explicit)
  const sibling = resolve(packageDir, '..', '..', '..', 'dsh-desktop-rebrand', 'branding')
  if (existsSync(sibling)) return sibling
  fail('找不到品牌源目录：设置 DSH_BRAND_DIR，或把本仓库与 dsh-desktop-rebrand 放在同一目录')
}

const brandDir = resolveBrandDir()
const brandPath = join(brandDir, 'brand.json')
const localePath = join(brandDir, 'locale', 'zh.json')
for (const file of [brandPath, localePath]) {
  if (!existsSync(file)) fail(`品牌源缺少 ${file}`)
}

const brandBytes = readFileSync(brandPath)
const localeBytes = readFileSync(localePath)
const brandJson = JSON.parse(brandBytes.toString('utf8'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

const identity = brandJson.identity ?? {}
const ui = brandJson.ui ?? {}
const palette = brandJson.palette ?? {}

function required(source, key, value) {
  if (typeof value !== 'string' || value === '') fail(`品牌源 brand.json 缺少 ${source}.${key}`)
  return value
}

// 只取客户端呈现需要的字段；新增字段时同步扩展本映射与 BrandLocale。
const brand = {
  productName: required('identity', 'productName', identity.productName),
  productNameEn: required('identity', 'productNameEn', identity.productNameEn),
  vendorName: required('identity', 'vendorName', identity.vendorName),
  vendorLegalName: required('identity', 'vendorLegalName', identity.vendorLegalName),
  windowTitle: required('identity', 'windowTitle', identity.windowTitle),
  sidebarName: required('ui', 'sidebarName', ui.sidebarName),
  sidebarMarkAlt: required('ui', 'sidebarMarkAlt', ui.sidebarMarkAlt),
  heroTitle: required('ui', 'heroTitle', ui.heroTitle),
  heroSubtitle: required('ui', 'heroSubtitle', ui.heroSubtitle),
  aboutTitle: required('ui', 'aboutTitle', ui.aboutTitle),
  aboutBody: required('ui', 'aboutBody', ui.aboutBody),
}
const colors = {
  primary: required('palette', 'primary', palette.primary),
  onPrimary: required('palette', 'onPrimary', palette.onPrimary),
  accent: required('palette', 'accent', palette.accent),
  background: required('palette', 'background', palette.background),
}

const serialize = (value) => JSON.stringify(value, null, 2)
const generated = `// 本文件由 packages/ui-brand/scripts/generate-branding.mjs 从品牌源生成，不要手改。
// 替换品牌：改 ${brandDir}/brand.json 后重跑 pnpm --filter @hllshiro/ui-brand run generate:brand。
// 生成输入指纹用于发现过期：brand.json ${sha256(brandBytes)} / locale/zh.json ${sha256(localeBytes)}。

/** 品牌源 brand.json 中客户端可见的文本字段。 */
export interface BrandLocale {
  readonly productName: string
  readonly productNameEn: string
  readonly vendorName: string
  readonly vendorLegalName: string
  readonly windowTitle: string
  readonly sidebarName: string
  readonly sidebarMarkAlt: string
  readonly heroTitle: string
  readonly heroSubtitle: string
  readonly aboutTitle: string
  readonly aboutBody: string
}

/** 品牌源 brand.json 的 ui 文本。 */
export const brand: BrandLocale = ${serialize(brand)}

/** 品牌源 brand.json 的调色板。 */
export const palette = ${serialize(colors)} as const

/** 生成输入指纹；判断生成文件是否过期用。 */
export const brandSource = {
  brandSha256: '${sha256(brandBytes)}',
  localeSha256: '${sha256(localeBytes)}',
} as const
`

if (checkOnly) {
  if (!existsSync(output)) fail(`缺少生成文件 ${output}，先运行 pnpm --filter @hllshiro/ui-brand run generate:brand`)
  const current = readFileSync(output, 'utf8')
  if (current !== generated) fail(`生成文件已过期：${output} 与品牌源不一致，重跑 generate:brand`)
  console.log('generate-branding: 生成文件与品牌源一致')
} else {
  writeFileSync(output, generated)
  console.log(`generate-branding: 已生成 ${output}`)
  console.log(`  brand.json  sha256 ${sha256(brandBytes)}`)
  console.log(`  locale/zh.json sha256 ${sha256(localeBytes)}`)
}
