// 离线打包 + 版本化锁校验：pnpm pack 出 tgz → 记录 {name, version, integrity} →
// 按锁复验包内容 → 离线装进临时 profile 目录验证可解析、可加载。
//
// 用法：
//   node scripts/pack-release.mjs            # 构建、打包、按 release/plugins.lock.json 复验
//   node scripts/pack-release.mjs --update   # 首次或有意升级时重写锁条目
//   node scripts/pack-release.mjs --update --filter @hllshiro/business-example   # 只重打指定包
//   node scripts/pack-release.mjs --skip-build / --no-verify
//
// dsh-desktop-rebrand 产物线复用同一格式：plugins.lock.json 用 integrity: "sha512-<base64>"，
// 安装侧只接受与锁条目（name + version + integrity）完全一致的 tgz。
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pluginPackages, repoRoot } from './inject.mjs'

const artifactsDir = join(repoRoot, 'release', 'artifacts')
const verifyRoot = join(repoRoot, '.pack-verify')
const lockPath = join(repoRoot, 'release', 'plugins.lock.json')

// 产物里不允许出现的官方品牌残留（client.js 是预构建浏览器代码，注释已剥离）。
const forbidden = ['本地构建', 'FishLogo', 'PixelWhale']

const argv = process.argv.slice(2)
const options = new Set(argv)
// --filter 可重复：只重打/复验指定插件包，其余锁条目原样保留。
const filters = argv.flatMap((arg, index) => (arg === '--filter' ? [argv[index + 1]] : [])).filter(Boolean)
const updateLock = options.has('--update')
const skipBuild = options.has('--skip-build')
const noVerify = options.has('--no-verify')

function fail(message) {
  console.error(`pack-release: ${message}`)
  process.exit(1)
}

function run(command, argv, cwd) {
  // Windows 上 pnpm 是 .cmd，spawnSync 直接执行会 EINVAL，交给 cmd 解析。
  const result = spawnSync(command, argv, { stdio: 'inherit', cwd, shell: process.platform === 'win32' })
  if (result.error) fail(`${command} 无法执行：${result.error.message}`)
  if (result.status !== 0) fail(`${command} ${argv.join(' ')} 退出码 ${result.status}`)
}

function pnpm(argv, cwd = repoRoot) {
  run('pnpm', argv, cwd)
}

function sha512(file) {
  return `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`
}

function tarballName(name, version) {
  return `${name.replace(/^@/, '').replace('/', '-')}-${version}.tgz`
}

function readLock() {
  if (!existsSync(lockPath)) return { plugins: [] }
  return JSON.parse(readFileSync(lockPath, 'utf8'))
}

function matches(entry, actual) {
  return entry?.name === actual.name && entry.version === actual.version && entry.integrity === actual.integrity
}

// 临时 profile：最小 package.json + 只有本插件一条 file: 依赖，安装后逐项断言。
// pnpm 参数关掉 peer 自动安装：壳提供 React/Cordis 基线，插件包自身不得引入运行时依赖。
function verifyOffline(pkg, tarball) {
  const dir = join(verifyRoot, pkg.name.replace(/^@/, '').replace('/', '-'))
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const spec = `file:${relative(dir, tarball).split(sep).join('/')}`
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify({
    name: 'pack-verify',
    private: true,
    dependencies: { [pkg.name]: spec },
  }, null, 2)}\n`)
  pnpm(['install', '--offline', '--ignore-scripts', '--config.auto-install-peers=false', '--config.strict-peer-dependencies=false'], dir)

  const installed = join(dir, 'node_modules', ...pkg.name.split('/'))
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  if (manifest.dsh?.bundle?.patch !== './cordis.patch.yml') fail(`${pkg.name} 安装后缺少 dsh.bundle.patch`)
  for (const file of ['lib/index.js', 'cordis.patch.yml']) {
    if (!existsSync(join(installed, file))) fail(`${pkg.name} 安装后缺少 ${file}`)
  }
  // 只有声明了浏览器半边的包才有客户端产物；宿主半为空的包只校验 host 侧。
  if (manifest.dsh?.client !== undefined) {
    if (manifest.dsh.client.platform !== 'web') fail(`${pkg.name} 的 dsh.client.platform 不是 web`)
    if (manifest.exports?.['./client'] !== './lib/client.js') fail(`${pkg.name} 安装后 ./client 导出不是预构建文件`)
    if (!existsSync(join(installed, 'lib/client.js'))) fail(`${pkg.name} 安装后缺少 lib/client.js`)
    const client = readFileSync(join(installed, 'lib/client.js'), 'utf8')
    if (!client.includes('__ModuleLoader__')) fail(`${pkg.name} 的 lib/client.js 不是壳的包装格式`)
    for (const token of forbidden) {
      if (client.includes(token)) fail(`${pkg.name} 的 lib/client.js 残留官方品牌文本「${token}」`)
    }
  }
}

const packages = pluginPackages().filter((pkg) => filters.length === 0 || filters.includes(pkg.name))
if (packages.length === 0) fail(`--filter 没有匹配的插件包：${filters.join(', ')}`)

const previousLock = updateLock ? readLock() : { plugins: [] }
const entries = []
for (const pkg of packages) {
  const manifest = JSON.parse(readFileSync(join(pkg.dir, 'package.json'), 'utf8'))
  const tarball = join(artifactsDir, tarballName(manifest.name, manifest.version))
  // 锁校验的对象是发布产物本身：重新打包会刷新文件 mtime，同一份源码也会得到不同 tgz，
  // 所以默认模式只复验既有产物的 integrity；只有 --update（确认升级）才重新构建打包。
  if (updateLock) {
    if (!skipBuild) pnpm(['--filter', pkg.name, 'run', 'build'])
    mkdirSync(artifactsDir, { recursive: true })
    pnpm(['--filter', pkg.name, 'pack', '--pack-destination', artifactsDir])
  } else if (!existsSync(tarball)) {
    fail(`${manifest.name} 缺少发布产物 ${tarball}；先运行 node scripts/pack-release.mjs --update 打包并写锁`)
  }

  const actual = { name: manifest.name, version: manifest.version, integrity: sha512(tarball) }

  const locked = readLock().plugins.find((entry) => entry.name === manifest.name)
  if (updateLock) {
    entries.push(actual)
    console.log(`- ${manifest.name}@${manifest.version} 写入锁条目 ${actual.integrity}`)
  } else if (locked === undefined) {
    fail(`${manifest.name} 不在 release/plugins.lock.json；首次打包先运行 node scripts/pack-release.mjs --update`)
  } else if (!matches(locked, actual)) {
    fail(`${manifest.name} 产物与锁不一致：lock=${locked.version} ${locked.integrity} / actual=${actual.version} ${actual.integrity}。确认升级后运行 --update 重新打包并重写锁`)
  } else {
    entries.push(actual)
    console.log(`- ${manifest.name}@${manifest.version} 锁校验通过 ${actual.integrity}`)
  }

  if (!noVerify) {
    verifyOffline(pkg, tarball)
    console.log(`- ${manifest.name} 离线安装验证通过（${tarball}）`)
  }
}

if (updateLock) {
  mkdirSync(join(repoRoot, 'release'), { recursive: true })
  // 只重打部分包时合并写回：未参与本次打包的锁条目保持原样与原顺序。
  const merged = new Map(previousLock.plugins.map((entry) => [entry.name, entry]))
  for (const entry of entries) merged.set(entry.name, entry)
  const order = [...new Set([...previousLock.plugins.map((entry) => entry.name), ...entries.map((entry) => entry.name)])]
  writeFileSync(lockPath, `${JSON.stringify({ plugins: order.map((name) => merged.get(name)) }, null, 2)}\n`)
  console.log(`锁已更新：${lockPath}`)
}
