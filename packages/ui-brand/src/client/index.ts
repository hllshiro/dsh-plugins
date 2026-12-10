// 客户端半：自有品牌呈现。
// 官方 @deepseek-ai/dsh-client-ui-brand-official 只在 DSH_CLIENT_BUILD_PROFILE === 'official'
// 时注册侧栏品牌槽（packages/client/ui-brand-official/src/client/index.ts:21），local 构建下
// 两个侧栏槽是空的、home hero 标回退到官方鱼形动画。本插件的首要职责就是补上这四个槽，
// 让"换标自动检查"在运行时始终有可查对象。
//
// 约束：
// - 只 import 官方契约的类型（import type），不 import 任何官方值；
// - 文案与图形全部来自 ./branding/（文案由品牌源生成，图形是同目录占位组件）；
// - 每个注册都由 ctx.slots.inject 的 fiber effect 记账，插件卸载时自动回卷。
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SidebarBrandMarkOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { BrandMark } from './branding/BrandMark.ts'
import { BrandName } from './branding/BrandName.ts'
import { HeroBrandMark, HeroFrame } from './branding/HeroFrame.ts'

/** 浏览器侧依赖的槽服务；客户端插件经 dsh.client.inject 声明。 */
export const inject = ['slots']

/** 侧栏标用宿主给出的尺寸，其余呈现由占位图形决定。 */
function SidebarBrandMark({ size }: SidebarBrandMarkOwnerProps) {
  return BrandMark({ size })
}

/**
 * 占用四个品牌槽。
 * @param ctx - 客户端上下文；apply 运行在插件 fiber 内，注册随 fiber 卸载回卷。
 */
export function apply(ctx: ClientContext): void {
  // 首页主视觉帧层：hoc 槽，必须带 id；非首页时原样返回内容。
  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register({ name: 'conversation.hero.frame', id: 'hllshiro-brand-hero' }, HeroFrame))

  // 首页 hero 品牌标：不占用就会回退到官方鱼形动画。
  ctx.slots.inject('conversation.hero.brand.mark', () =>
    ctx.slots.register({ name: 'conversation.hero.brand.mark' }, HeroBrandMark))

  // 侧栏品牌：官方在 local 构建下不注册，这里补位。name 只在 mark 槽已声明后注册。
  ctx.slots.inject('sidebar.brand.mark', () =>
    ctx.slots.inject('sidebar.brand.name', function* () {
      yield ctx.slots.register({ name: 'sidebar.brand.mark' }, SidebarBrandMark)
      yield ctx.slots.register({ name: 'sidebar.brand.name' }, BrandName)
    }))
}
