// 源码级定位回归：模拟 React / Vue 开发态 hooks 与 data-clipmark-source，
// 验证标注捕获、编辑窗展示与四种导出格式中的源码位置，并确认无外部请求。
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' }

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost')
      let file
      if (url.pathname === '/' || url.pathname === '/demo.html') file = path.join(__dirname, 'demo.html')
      else if (url.pathname.startsWith('/extension/')) file = path.join(root, url.pathname)
      if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return }
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' })
      fs.createReadStream(file).pipe(res)
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

async function main() {
  const server = await serve()
  const port = server.address().port
  const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.PINS_BROWSER })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    const externalRequests = []
    page.on('request', req => {
      if (!req.url().startsWith(`http://127.0.0.1:${port}/`) && !req.url().startsWith('data:')) externalRequests.push(req.url())
    })
    await page.addInitScript(() => {
      const attach = Element.prototype.attachShadow
      Element.prototype.attachShadow = function (init) {
        return attach.call(this, init && init.mode === 'closed' ? { ...init, mode: 'open' } : init)
      }
      window.__clipMarkSourceRoot = '/proj'
    })
    await page.goto(`http://127.0.0.1:${port}/demo.html`)
    await page.locator('clipmark-overlay').waitFor({ state: 'attached' })

    // 注入三类开发态来源信号 + 一个无信号对照元素
    await page.evaluate(() => {
      const parentFiber = {
        type: function Header () {},
        return: null,
        _debugSource: { fileName: '/proj/src/pages/Header.jsx', lineNumber: 24, columnNumber: 3 }
      }
      const h1 = document.querySelector('h1')
      h1['__reactFiber$test'] = {
        type: 'h1',
        return: parentFiber,
        _debugSource: { fileName: '/proj/src/components/Hero.jsx', lineNumber: 18, columnNumber: 5 }
      }
      document.querySelector('[data-testid="create-project"]').__vueParentComponent = {
        type: { __file: '/proj/src/ProjectToolbar.vue', __name: 'ProjectToolbar' },
        parent: null
      }
      document.querySelectorAll('article button')[0].setAttribute('data-clipmark-source', 'src/Card.vue:41:3')
    })

    async function annotate (selector, note) {
      const box = await page.locator(selector).boundingBox()
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await page.locator('.editor textarea').first().fill(note)
      const source = await page.locator('.editor .source-code').innerText()
      await page.keyboard.press('Control+Enter')
      return source
    }

    assert.equal(await annotate('h1', 'React 源码定位'), 'src/components/Hero.jsx:18（Header）')
    assert.equal(await annotate('[data-testid="create-project"]', 'Vue 源码定位'), 'src/ProjectToolbar.vue（ProjectToolbar）')
    assert.equal(await annotate('article button >> nth=0', '属性源码定位'), 'src/Card.vue:41')
    assert.equal(await annotate('article button >> nth=1', '无源码信号'), '')

    await page.getByRole('button', { name: '详情', exact: true }).click()
    const preview = page.locator('.preview')
    const format = page.getByLabel('导出格式')
    const md = await preview.inputValue()
    assert.match(md, /源码位置：src\/components\/Hero\.jsx:18（Header）/)
    assert.match(md, /源码位置：src\/ProjectToolbar\.vue（ProjectToolbar）/)
    assert.match(md, /源码位置：src\/Card\.vue:41/)

    await format.selectOption({ label: 'JSON' })
    const json = JSON.parse(await preview.inputValue())
    const targets = json[0].items.flatMap(item => item.targets)
    assert.deepEqual(targets.map(t => t.source?.file || null),
      ['src/components/Hero.jsx', 'src/ProjectToolbar.vue', 'src/Card.vue', null])
    assert.equal(targets[0].source.line, 18)
    assert.equal(targets[0].source.framework, 'react')
    assert.equal(targets[1].source.framework, 'vue')
    assert.equal(targets[2].source.column, 3)

    await format.selectOption({ label: 'GitHub Issue' })
    assert.match(await preview.inputValue(), /源码位置：`src\/components\/Hero\.jsx:18（Header）`/)
    await format.selectOption({ label: 'Codex 提示词' })
    assert.match(await preview.inputValue(), /源码位置：`src\/ProjectToolbar\.vue（ProjectToolbar）`/)

    assert.deepEqual(externalRequests, [], 'source location must not make network requests')
    assert.deepEqual(errors, [])
    console.log('SOURCE PASS')
  } finally {
    await browser.close()
    server.close()
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
