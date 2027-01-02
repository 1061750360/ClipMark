const {chromium} = require('playwright')
const assert = require('node:assert/strict')
async function main() {
  const browser = await chromium.launch({channel:'chromium',executablePath:process.env.PINS_BROWSER})
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    // 仅测试环境：把闭合 Shadow DOM 打开，便于 Playwright 读取预览内容。
    await page.addInitScript(() => {
      const attach = Element.prototype.attachShadow
      Element.prototype.attachShadow = function (init) {
        return attach.call(this, init && init.mode === 'closed' ? {...init, mode:'open'} : init)
      }
    })
    const externalRequests = []
    page.on('request', req => {
      if (!req.url().startsWith('http://localhost:5199/') && !req.url().startsWith('data:')) externalRequests.push(req.url())
    })
    await page.goto('http://localhost:5199/')
    await page.locator('clipmark-overlay').waitFor({state:'attached'})
    const h1 = await page.locator('h1').boundingBox()
    await page.mouse.click(h1.x + h1.width/2, h1.y + h1.height/2)
    await page.keyboard.insertText('npm 模式下提出的第一条需求')
    const url = page.url()
    const stored = await page.evaluate(key => localStorage.getItem(key), 'clipmark:annotations:' + new URL(url).origin + new URL(url).pathname)
    assert.ok(stored, 'annotation should persist in page localStorage')
    assert.match(stored, /npm 模式下提出的第一条需求/)
    assert.match(stored, /"status":"open"/)
    assert.match(stored, /"createdAt":"/)
    await page.getByRole('button', {name: '详情', exact: true}).click()
    await page.getByRole('button', {name: '设置', exact: true}).click()
    assert.equal(await page.getByRole('checkbox', {name: '标注附带截图'}).count(), 0, 'screenshot setting is extension-only')
    assert.equal(await page.getByRole('button', {name: '截取截图', exact: true}).count(), 0)
    assert.deepEqual(externalRequests, [], 'npm mode must not make external requests')
    assert.deepEqual(errors, [])
    console.log('SMOKE PASS')
  } finally {
    await browser.close()
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
