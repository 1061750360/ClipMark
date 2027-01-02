// ClipMark Vite 插件：仅在 dev server 生效（apply: 'serve'），生产构建零污染。
// 作用：serve 包内的 settings.js / core.js / adapter-local.js，并向页面注入
// 源码根路径与三个 <script> 标签（顺序固定：settings 先于 core，adapter 最后启动）。
// 标注数据存在页面自己的 localStorage，经 adapter-local 读写，不发任何网络请求。
const path = require('node:path')
const fs = require('node:fs')

const scriptFiles = ['settings.js', 'core.js', 'adapter-local.js']
const mountPath = '/__clipmark/'

module.exports = function clipmark() {
  let projectRoot = ''
  return {
    name: 'clipmark',
    apply: 'serve',
    configResolved(config) {
      projectRoot = config.root || ''
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = req.url && req.url.match(/^\/__clipmark\/([\w.-]+\.js)(?:\?.*)?$/)
        if (!match || !scriptFiles.includes(match[1])) return next()
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        fs.createReadStream(path.join(__dirname, match[1])).pipe(res)
      })
    },
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          children: 'window.__clipMarkSourceRoot=' + JSON.stringify(projectRoot.replace(/\\/g, '/')) + ';',
          injectTo: 'body'
        },
        ...scriptFiles.map(file => ({
          tag: 'script',
          attrs: { src: mountPath + file },
          injectTo: 'body'
        }))
      ]
    }
  }
}
