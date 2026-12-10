// 首页主视觉占位：包住 Conversation 滚动体的 HOC 帧层（conversation.hero.frame）。
// 只画装饰层与品牌文案，不接管点击；布局中性（display: contents），不改变宿主 flex 结构。
// 装饰层与官方 PixelWhale 用同一套定位（absolute + inset: 0 + z-index: -1），
// 因此不依赖父级是否 position: relative。真实主视觉落地时替换本文件与 BrandMark.ts。
import { createElement, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import type { HeroBrandMarkOwnerProps, HeroFrameOwnerProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { BrandMark } from './BrandMark.ts'
import { brand, palette } from './locales.ts'

/** HOC 帧层组件收到的 props：owner 值 + 被包裹内容。 */
export type HeroFrameProps = HeroFrameOwnerProps & { readonly children: ReactNode }

const frameStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  zIndex: -1,
  pointerEvents: 'none',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 10,
  paddingTop: '12%',
  background: `radial-gradient(60% 50% at 50% 38%, color-mix(in srgb, ${palette.primary} 14%, transparent) 0%, transparent 72%)`,
}

const titleStyle: CSSProperties = {
  fontSize: 20,
  fontWeight: 600,
  letterSpacing: '0.01em',
  color: 'var(--dsw-alias-label-primary, #e6ecf5)',
}

const subtitleStyle: CSSProperties = {
  fontSize: 13,
  color: 'var(--dsw-alias-label-secondary, #9aa7b8)',
}

/**
 * 首页主视觉帧层。
 * @param props - 宿主给出的是否处于首页状态与包裹内容。
 * @returns 布局中性的装饰层；非首页状态原样返回内容。
 */
export function HeroFrame({ hero, children }: HeroFrameProps): ReactNode {
  if (!hero) return children ?? null
  return createElement(
    'div',
    { style: { display: 'contents' } },
    createElement(
      'div',
      { style: frameStyle, 'aria-hidden': true },
      createElement(BrandMark, { size: 34 }),
      createElement('span', { style: titleStyle }, brand.heroTitle),
      createElement('span', { style: subtitleStyle }, brand.heroSubtitle),
    ),
    children,
  )
}

/** 首页 hero 品牌标：占用 conversation.hero.brand.mark，避免回退到官方鱼形动画。 */
export function HeroBrandMark({ size, className }: HeroBrandMarkOwnerProps): ReactElement {
  return createElement(BrandMark, { size, className })
}
