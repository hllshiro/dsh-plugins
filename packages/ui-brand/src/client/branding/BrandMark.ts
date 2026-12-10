// 占位品牌图形（侧栏标与首页 hero 标共用）。真实图形落地时替换本文件即可；
// 文案不在此处，全部来自同目录 locales.ts（由品牌源生成）。
// 仓库 tsconfig 没有 jsx 配置，客户端组件统一用 createElement 写。
import { createElement, useId, type CSSProperties, type ReactElement } from 'react'
import { brand, palette } from './locales.ts'

/** 品牌图形接受的最小呈现参数；不依赖宿主样式表。 */
export interface BrandMarkProps {
  /** 图形边长（像素），由插槽 owner 传入。 */
  readonly size: number
  /** 宿主附加的布局类名（hero 标用它控制 34×25 的占位盒），可选。 */
  readonly className?: string | undefined
}

/** 占位品牌标：单圆角方块 + 双色渐变 + 中心光点，替代官方鱼形。 */
export function BrandMark({ size, className }: BrandMarkProps): ReactElement {
  const gradientId = `hllshiro-brand-${useId().replaceAll(':', '')}`
  return createElement(
    'svg',
    {
      className,
      width: size,
      height: size,
      viewBox: '0 0 32 32',
      role: 'img',
      'aria-label': brand.sidebarMarkAlt,
      focusable: 'false',
    },
    createElement(
      'defs',
      null,
      createElement(
        'linearGradient',
        { id: gradientId, x1: '0', y1: '0', x2: '1', y2: '1' },
        createElement('stop', { offset: '0', stopColor: palette.primary }),
        createElement('stop', { offset: '1', stopColor: palette.accent }),
      ),
    ),
    createElement('rect', { x: 1.5, y: 1.5, width: 29, height: 29, rx: 8, fill: `url(#${gradientId})` }),
    createElement('circle', { cx: 16, cy: 16, r: 5, fill: palette.onPrimary }),
  )
}

/** 品牌名占位样式：继承宿主品牌行的字号与颜色，只补字重。 */
export const brandNameStyle: CSSProperties = {
  fontWeight: 600,
  letterSpacing: '0.01em',
  whiteSpace: 'nowrap',
}
