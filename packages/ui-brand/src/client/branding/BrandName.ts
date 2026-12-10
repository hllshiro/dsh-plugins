// 占位品牌名：文本来自同目录 locales.ts（品牌源生成），本文件只负责呈现。
// 真实品牌名落地时替换本文件；宿主侧栏品牌行负责字号与颜色继承。
import { createElement, type ReactElement } from 'react'
import { brand } from './locales.ts'
import { brandNameStyle } from './BrandMark.ts'

/** 侧栏展开态的品牌名。 */
export function BrandName(): ReactElement {
  return createElement('span', { style: brandNameStyle }, brand.sidebarName)
}
