// 本文件由 packages/ui-brand/scripts/generate-branding.mjs 从品牌源生成，不要手改。
// 替换品牌：改 D:\Project\AI\dsh-desktop-rebrand\branding/brand.json 后重跑 pnpm --filter @hllshiro/ui-brand run generate:brand。
// 生成输入指纹用于发现过期：brand.json 1163b0194d974d5a43e9e05c55718a94791fd25ce01a2a7fd49c179d19810448 / locale/zh.json 0d391244e8f8c85909b159e6923d04f8da472029ced48223f94ed64037766dbc。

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
export const brand: BrandLocale = {
  "productName": "内网智能体",
  "productNameEn": "Intranet Agent",
  "vendorName": "内部研发中心",
  "vendorLegalName": "示例科技股份有限公司",
  "windowTitle": "内网智能体",
  "sidebarName": "内网智能体",
  "sidebarMarkAlt": "内网智能体图标",
  "heroTitle": "把任务交给它",
  "heroSubtitle": "本地运行，数据不出内网",
  "aboutTitle": "关于内网智能体",
  "aboutBody": "内网智能体 · 内部发行版"
}

/** 品牌源 brand.json 的调色板。 */
export const palette = {
  "primary": "#3E6FB0",
  "onPrimary": "#FFFFFF",
  "accent": "#E8A33D",
  "background": "#0F1520"
} as const

/** 生成输入指纹；判断生成文件是否过期用。 */
export const brandSource = {
  brandSha256: '1163b0194d974d5a43e9e05c55718a94791fd25ce01a2a7fd49c179d19810448',
  localeSha256: '0d391244e8f8c85909b159e6923d04f8da472029ced48223f94ed64037766dbc',
} as const
