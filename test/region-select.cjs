// 手动框选区域回归：拖拽矩形标注、导出、刷新恢复、滚动锚定与多区域关联。
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' }

function serve () {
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

async function main () {
  const server = await serve()
  const port = server.address().port
  const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.PINS_BROWSER })
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 420 } })
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => {
      const attach = Element.prototype.attachShadow
      Element.prototype.attachShadow = function (init) {
        return attach.call(this, init && init.mode === 'closed' ? { ...init, mode: 'open' } : init)
      }
    })
    await page.goto(`http://127.0.0.1:${port}/demo.html`)
    await page.locator('clipmark-overlay').waitFor({ state: 'attached' })

    const regionBtn = page.getByRole('button', { name: '框选区域', exact: true })
    assert.equal(await regionBtn.getAttribute('aria-pressed'), 'false')

    // 过小的拖动不生成标注
    await regionBtn.click()
    assert.equal(await regionBtn.getAttribute('aria-pressed'), 'true')
    await page.mouse.move(60, 60)
    await page.mouse.down()
    await page.mouse.move(63, 62)
    await page.mouse.up()
    assert.equal(await page.locator('.editor').evaluate(el => el.hidden), true)

    // 拖出矩形，覆盖 h1 的一部分
    const h1 = await page.locator('h1').boundingBox()
    const x1 = Math.round(h1.x + 4), y1 = Math.round(h1.y + 2)
    const x2 = Math.round(h1.x + 160), y2 = Math.round(h1.y + 34)
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    await page.mouse.move(x2, y2, { steps: 5 })
    await page.mouse.up()
    await page.locator('.editor').waitFor({ state: 'visible' })
    assert.match(await page.locator('.editor .target-name').innerText(), /框选区域/)
    assert.equal(await page.locator('.editor .selector-code').isVisible(), false)
    assert.equal(await page.locator('.editor .coord-code').innerText(), `${x1}, ${y1}, ${x2 - x1}, ${y2 - y1}`)
    await page.locator('.editor textarea').first().fill('框选区域的需求')
    await page.keyboard.press('Control+Enter')

    // 四种导出格式均含页面坐标，且不出现空 CSS 选择器
    await page.getByRole('button', { name: '详情', exact: true }).click()
    const preview = page.locator('.preview')
    const format = page.getByLabel('导出格式')
    const md = await preview.inputValue()
    assert.match(md, /元素：框选区域/)
    assert.match(md, /页面坐标 x,y,w,h（px）：[\d, ]+/)
    assert.doesNotMatch(md, /CSS选择器：\s*$/m)
    await format.selectOption({ label: 'JSON' })
    const json = JSON.parse(await preview.inputValue())
    const target = json[0].items[0].targets[0]
    assert.equal(target.region, true)
    assert.deepEqual(target.docRect, [x1, y1, x2 - x1, y2 - y1])
    assert.equal(target.selector, '')
    await format.selectOption({ label: 'GitHub Issue' })
    assert.match(await preview.inputValue(), /框选区域，页面坐标 x,y,w,h：`[\d, ]+`/)
    await format.selectOption({ label: 'Codex 提示词' })
    assert.match(await preview.inputValue(), /框选区域，页面坐标 x,y,w,h：`[\d, ]+`/)
    await format.selectOption({ label: 'Markdown' })

    // 刷新后恢复，区域边框仍绘制
    await page.reload()
    await page.locator('clipmark-overlay').waitFor({ state: 'attached' })
    await page.getByRole('button', { name: '编辑标注 1', exact: true }).waitFor()
    const drawn = page.locator('.marks .region:not([hidden])')
    await drawn.first().waitFor()
    const before = await drawn.first().boundingBox()

    // 滚动后区域随文档坐标锚定移动
    await page.evaluate(() => window.scrollTo(0, 120))
    await page.waitForFunction(prevTop => {
      const el = document.querySelector('clipmark-overlay').shadowRoot.querySelector('.marks .region:not([hidden])')
      return el && Math.abs(el.getBoundingClientRect().top - prevTop) > 60
    }, before.y)
    const after = await drawn.first().boundingBox()
    assert.ok(Math.abs((before.y - after.y) - 120) <= 2, 'region should follow page scroll')
    await page.evaluate(() => window.scrollTo(0, 0))

    // 框选模式与元素点选可混合关联为一条标注
    await regionBtn.click()
    assert.equal(await regionBtn.getAttribute('aria-pressed'), 'true')
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    await page.mouse.move(x2, y2, { steps: 4 })
    await page.mouse.up()
    await regionBtn.click()
    assert.equal(await regionBtn.getAttribute('aria-pressed'), 'false')
    await page.getByRole('button', { name: '关联区域', exact: true }).click()
    await page.mouse.click(h1.x + 180, h1.y + 18)
    await page.locator('.editor .target-tabs button').nth(1).waitFor()
    assert.match(await page.locator('.editor .target-tabs button').nth(0).getAttribute('title'), /框选区域/)
    await page.keyboard.press('Control+Enter')

    // 切到浏览模式会关闭框选模式
    await regionBtn.click()
    assert.equal(await regionBtn.getAttribute('aria-pressed'), 'true')
    await page.getByRole('button', { name: '标注模式', exact: true }).click()
    assert.equal(await regionBtn.count(), 0, 'region button hidden in browse mode')

    assert.deepEqual(errors, [])
    console.log('REGION PASS')
  } finally {
    await browser.close()
    server.close()
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
