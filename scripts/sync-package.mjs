// 将扩展目录内的共享源文件同步到 npm 包目录。
// prepack 钩子在 npm pack / npm publish 前自动执行；手动运行也幂等。
// 单一事实源是 extension/，本目录内的同名文件只是发布产物，不要直接修改。
import {copyFileSync, existsSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const extension = join(root, 'extension')
const pkg = join(root, 'packages', 'clipmark')
const sources = [
  ...['core.js', 'settings.js', 'adapter-local.js'].map(name => [join(extension, name), name]),
  [join(root, 'LICENSE'), 'LICENSE']
]

for (const [from, name] of sources) {
  if (!existsSync(from)) throw new Error('clipmark: missing source file ' + from)
  copyFileSync(from, join(pkg, name))
  console.log('clipmark: synced ' + name)
}
