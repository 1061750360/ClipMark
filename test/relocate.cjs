// 失效标注「重新选点」回归：原地替换目标，覆盖元素 / 文字 / 框选区域与持久化。
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' }
let variant = 1

const variants = {
  1: '<h1 id="s-title">会消失的标题</h1><p id="para" style="width:240px">原本文案需要调整措辞与排版</p><button id="keep-btn">保留按钮</button>',
  2: '<button id="only-btn">唯一按钮</button><p id="para" style="width:240px">整段文字已经完全重写过了</p><button id="keep-btn">保留按钮</button>',
  3: '<button id="only-btn">唯一按钮</button><p id="para" style="width:240px">全新的文案内容用于验证重新选点功能</p><button id="keep-btn">保留按钮</button>'
}
function html (body) {
  return '<!doctype html><html><head><meta charset="utf-8"><title>Relocate</title></head>' +
    '<body style="margin:0;padding:60px;font:16px system-ui"><main style="max-width:240px">' + body + '</main>' +
    '<div style="height:1200px"></div>' +
    '<script src="/extension/settings.js"></script>' +
    '<script src="/extension/core.js"></script>' +
    '<script src="/extension/adapter-local.js"></script>' +
    '</body></html>'
}
function serve () {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const pathname = new URL(req.url, 'http://localhost').pathname
      let body
      if (pathname === '/relocate') body = html(variants[variant])
      else if (pathname.startsWith('/extension/')) body = fs.readFileSync(path.join(root, pathname))
      if (!body) { res.writeHead(404); res.end(); return }
      const type = pathname === '/relocate' ? mime['.html'] : mime[path.extname(pathname)] || 'application/octet-stream'
      res.writeHead(200, { 'Content-Type': type })
      res.end(body)
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}
async function selectText (page, selector, from, to) {
  const [sx, sy, ex, ey] = await page.evaluate(({ selector, from, to }) => {
    const node = document.querySelector(selector).firstChild
    const at = index => {
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      const rect = range.getClientRects()[0]
      return [rect.x + rect.width / 2, rect.y + rect.height / 2]
    }
    return [...at(from), ...at(to)]
  }, { selector, from, to })
  await page.mouse.move(sx, sy)
  await page.mouse.down()
  await page.mouse.move(ex, ey, { steps: 6 })
  await page.mouse.up()
}
async function main () {
  const server = await serve()
  const port = server.address().port
  const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.PINS_BROWSER })
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } })
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => {
      const attach = Element.prototype.attachShadow
      Element.prototype.attachShadow = function (init) {
        return attach.call(this, init && init.mode === 'closed' ? { ...init, mode: 'open' } : init)
      }
    })
    const url = `http://127.0.0.1:${port}/relocate`
    await page.goto(url)
    await page.locator('clipmark-overlay').waitFor({ state: 'attached' })
    await page.getByRole('button', { name: '详情', exact: true }).click()

    const note = page.getByRole('textbox', { name: '修改需求', exact: true })
    const preview = page.locator('.preview')
    const editor = page.locator('.editor')
    const prompt = page.locator('.pair-prompt')
    const hit = async selector => {
      await page.locator(selector).scrollIntoViewIfNeeded()
      const box = await page.locator(selector).boundingBox()
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    }
    const reload = async () => {
      await page.reload()
      await page.locator('clipmark-overlay').waitFor({ state: 'attached' })
      await page.getByRole('button', { name: '详情', exact: true }).click()
    }

    // 1. 元素标注失效 → 原地重新选点
    await hit('#s-title')
    await note.fill('标题字体加大')
    await page.getByRole('textbox', { name: '预期结果', exact: true }).fill('加大到 28px')
    await page.getByRole('button', { name: '关闭编辑窗' }).click()
    assert.match(await preview.inputValue(), /#s-title/)
    await page.locator('.pin').first().waitFor()

    variant = 2
    await reload()
    await page.getByText(/⚠ 未找到/).waitFor()
    await page.locator('.pin').waitFor({ state: 'hidden' })
    assert.doesNotMatch(await preview.inputValue(), /标题字体加大/)
    await page.locator('.entry-note').first().click()
    assert.equal(await note.inputValue(), '标题字体加大')
    assert.equal(await page.locator('.selector-code').innerText(), '#s-title')
    const relocateBtn = page.getByRole('button', { name: '重新选点', exact: true })
    await relocateBtn.waitFor()
    assert.match(await page.locator('.editor-message').innerText(), /重新选点/)

    // 取消重新选点不改动原标注
    await relocateBtn.click()
    await prompt.waitFor({ state: 'visible' })
    assert.match(await prompt.innerText(), /替换失效的标注位置/)
    await page.keyboard.press('Escape')
    await editor.waitFor({ state: 'visible' })
    assert.equal(await page.locator('.selector-code').innerText(), '#s-title')

    // 点击新元素替换失效目标
    await relocateBtn.click()
    await hit('#only-btn')
    await editor.waitFor({ state: 'visible' })
    assert.match(await page.locator('.target-name').innerText(), /按钮 <button>/)
    assert.equal(await page.locator('.selector-code').innerText(), '#only-btn')
    assert.equal(await note.inputValue(), '标题字体加大')
    assert.equal(await page.getByRole('textbox', { name: '预期结果', exact: true }).inputValue(), '加大到 28px')
    assert.equal(await page.getByText(/⚠ 未找到/).count(), 0)
    assert.match(await preview.inputValue(), /标题字体加大/)
    assert.match(await preview.inputValue(), /CSS选择器：#only-btn/)
    await page.locator('.pin').first().waitFor()
    await reload()
    assert.equal(await page.getByText(/⚠ 未找到/).count(), 0)
    assert.match(await preview.inputValue(), /CSS选择器：#only-btn/)
    const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('clipmark:annotations:' + location.href)))
    assert.equal(persisted.length, 1)
    assert.equal(persisted[0].targets[0].selector, '#only-btn')
    assert.equal(persisted[0].status, 'open')

    // 2. 文字标注失效 → 重新划选文字替换
    await page.evaluate(() => localStorage.clear())
    variant = 2
    await reload()
    await selectText(page, '#para', 4, 9)
    await editor.waitFor({ state: 'visible' })
    assert.match(await page.locator('.target-name').innerText(), /文字 <p>/)
    await note.fill('文案改成疑问句')
    await page.getByRole('button', { name: '关闭编辑窗' }).click()
    assert.match(await preview.inputValue(), /选中文字：「已经完全重」/)
    variant = 3
    await reload()
    await page.getByText(/⚠ 未找到/).waitFor()
    await page.locator('.entry-note').first().click()
    await page.getByRole('button', { name: '重新选点', exact: true }).click()
    await selectText(page, '#para', 1, 10)
    await editor.waitFor({ state: 'visible' })
    assert.match(await preview.inputValue(), /选中文字：「新的文案内容用于验」/)
    assert.match(await preview.inputValue(), /文案改成疑问句/)
    assert.equal(await page.getByText(/⚠ 未找到/).count(), 0)

    // 3. 多目标中单个失效 → 通过区域标签切到失效目标，用框选区域替换
    await page.evaluate(() => localStorage.clear())
    variant = 1
    await reload()
    await hit('#s-title')
    await note.fill('标题与按钮统一调整')
    await page.getByRole('button', { name: '关联区域', exact: true }).click()
    await hit('#keep-btn')
    await editor.waitFor({ state: 'visible' })
    await page.getByRole('button', { name: '关闭编辑窗' }).click()
    assert.equal(await page.locator('.target-tabs button').count(), 2)

    variant = 2
    await reload()
    await page.locator('.entry-note').first().click()
    await page.locator('.target-tabs').getByRole('button', { name: '区域 A', exact: true }).click()
    await page.getByRole('button', { name: '重新选点', exact: true }).waitFor()
    // 重复目标保护：选已关联的同条标注中的按钮，提示且不替换
    await page.getByRole('button', { name: '重新选点', exact: true }).click()
    await hit('#keep-btn')
    await prompt.waitFor({ state: 'visible' })
    assert.match(await prompt.innerText(), /已在同一条标注中/)
    await page.keyboard.press('Escape')
    await editor.waitFor({ state: 'visible' })

    await page.getByRole('button', { name: '重新选点', exact: true }).click()
    await page.getByRole('button', { name: '框选区域', exact: true }).click()
    const button = await page.locator('#only-btn').boundingBox()
    const x1 = Math.round(button.x + 2), y1 = Math.round(button.y + 2)
    const x2 = Math.round(button.x + 60), y2 = Math.round(button.y + 24)
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    await page.mouse.move(x2, y2, { steps: 5 })
    await page.mouse.up()
    await editor.waitFor({ state: 'visible' })
    assert.match(await page.locator('.target-name').innerText(), /框选区域/)
    assert.equal(await page.locator('.target-tabs button').count(), 2)
    assert.match(await preview.inputValue(), /标题与按钮统一调整/)
    assert.match(await preview.inputValue(), /元素：框选区域/)
    assert.match(await preview.inputValue(), /CSS选择器：#keep-btn/)
    await reload()
    const multi = await page.evaluate(() => JSON.parse(localStorage.getItem('clipmark:annotations:' + location.href)))
    assert.equal(multi.length, 1)
    assert.equal(multi[0].targets.length, 2)
    assert.equal(multi[0].targets[0].region, true)
    assert.equal(multi[0].targets[1].selector, '#keep-btn')
    assert.deepEqual(errors, [])
    console.log('PASS')
  } finally {
    await browser.close()
    server.close()
  }
}
main().catch(err => { console.error(err); process.exitCode = 1 })
