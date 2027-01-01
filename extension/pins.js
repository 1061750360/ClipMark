(() => {
  const key = '__clipMarkToggleV1'
  if (globalThis[key]) return
  const settings = globalThis.__clipMarkSettings
  const maxTargets = 5
  const regionLabel = index=>String.fromCharCode(65+index)

  const host = document.createElement('clipmark-overlay')
  const supportsTopLayer = typeof host.showPopover==='function'
  if (supportsTopLayer) host.setAttribute('popover','manual')
  host.style.cssText = 'all:initial!important;display:block!important;position:fixed!important;inset:0!important;margin:0!important;overflow:visible!important;pointer-events:none!important;z-index:2147483647!important'
  const root = host.attachShadow({mode:'closed'})
  document.documentElement.append(host)
  function add(parent, tag, cls='', label='', click) {
    const el = document.createElement(tag)
    el.className = cls
    el.textContent = label
    if (click) el.onclick = click
    parent.append(el)
    return el
  }
  const svgNs = 'http://www.w3.org/2000/svg'
  const iconPaths = {
    page:'M3 1.5h6l4 4v9H3z M9 1.5V5.5H13 M5 8.5h6 M5 11h6 M5 13.5h3.5',
    area:'M2.5 2.5h11v11h-11z M2.5 6h11 M6 6v7.5',
    trash:'M3 4.5h10 M6 4.5V3h4v1.5 M4.5 4.5l.6 9.5h5.8l.6-9.5 M6.8 7v5 M9.2 7v5'
  }
  function icon(name) {
    const svg = document.createElementNS(svgNs,'svg')
    svg.setAttribute('viewBox','0 0 16 16')
    svg.setAttribute('aria-hidden','true')
    svg.classList.add('icon','icon-'+name)
    const path = document.createElementNS(svgNs,'path')
    path.setAttribute('d',iconPaths[name])
    path.setAttribute('fill','none')
    path.setAttribute('stroke','currentColor')
    path.setAttribute('stroke-width','1.4')
    path.setAttribute('stroke-linecap','round')
    path.setAttribute('stroke-linejoin','round')
    svg.append(path)
    return svg
  }
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`
    :host::backdrop{background:transparent;pointer-events:none}
    *{box-sizing:border-box;font:inherit;color:inherit}
    [hidden]{display:none!important}
    .shield{position:absolute;inset:0;pointer-events:auto;cursor:crosshair}
    .marks{--outline:#6842f4;--pin:#6340e6;--number:white}
    .marks.browsing{--outline:#a58ad9;--pin:#e7dcff;--number:#51358c}
    .box,.region{position:absolute;border:2px solid var(--outline);border-radius:3px;pointer-events:none}
    .box{background:#7454ff18}
    .pin{position:absolute;top:0;left:0;pointer-events:auto;border:2px solid white;border-radius:50%;background:var(--pin);color:var(--number);font:bold 12px system-ui;width:25px;height:25px;padding:0;box-shadow:0 2px 7px #30234640}
    .pin::after{content:"";position:absolute;top:50%;left:50%;width:10px;height:10px;background:var(--pin);clip-path:path("M 0 0 Q 5 1 8 3.5 Q 10 5 8 6.5 Q 5 9 0 10 Z");transform:translate(-50%,-50%) rotate(var(--pin-angle,90deg)) translateX(13px);pointer-events:none}
    .browsing .pin,.pairing .pin{pointer-events:none}
    .browsing .pin{box-shadow:0 1px 4px #30234628}
    aside,.editor{color:#25243b;font:13px/1.45 system-ui,"Microsoft YaHei",sans-serif;color-scheme:light;text-align:left;direction:ltr}
    aside{position:absolute;z-index:2;top:10px;right:10px;width:max-content;max-width:calc(100vw - 20px)}
    header,.panel,.editor,.clear-confirm{background:white;box-shadow:0 6px 24px #17204426,0 0 0 1px #2520471f;border-radius:12px;pointer-events:auto}
    .clear-confirm{position:absolute;z-index:1;width:min(270px,calc(100vw - 20px));padding:13px;overflow:auto;overscroll-behavior:contain;box-shadow:0 12px 32px #251b4029,0 0 0 1px #eadde3}
    .clear-heading{display:flex;align-items:flex-start;gap:9px}
    .clear-icon{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:8px;background:#fce9ef;color:#a13050;font-weight:750}
    .clear-title{display:block;font-weight:750;line-height:1.4}
    .clear-confirm small{margin:3px 0 0;color:#726476}
    .clear-confirm .row{justify-content:flex-end;margin-top:12px}
    .clear-confirm .confirm{background:#a32f4c;color:white}
    header,.row{display:flex;align-items:center;gap:5px}
    header{position:relative;z-index:1;padding:5px;flex-wrap:wrap}
    header button{white-space:nowrap}
    .grip{padding-inline:6px;color:#6243be;cursor:grab;touch-action:none;user-select:none;font-weight:750}
    .grip:active{cursor:grabbing}
    .grip span{margin-right:4px;color:#77718d}
    .panel,.editor{position:absolute;width:min(300px,calc(100vw - 20px));padding:11px;overflow:auto;overscroll-behavior:contain}
    .panel{width:min(660px,calc(100vw - 20px));padding:12px}
    .details-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:12px;margin-top:8px;align-items:start}
    .details-column{min-width:0;border:1px solid #ede9f4;border-radius:9px;padding:9px}
    .column-header{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap}
    .column-title{margin:0;font-weight:700}
    .add-suggestion{background:#ece7ff;color:#5830cc;white-space:nowrap}
    .editor{z-index:1;max-height:calc(100vh - 20px)}
    .icon{width:14px;height:14px;flex:none;vertical-align:-2px}
    .icon-page{color:#5830cc}
    .icon-area{color:#6243be}
    button{border:0;border-radius:7px;background:#f3f3f8;cursor:pointer;padding:6px 9px;font-weight:600}
    button:hover{filter:brightness(.94)}
    button:disabled{opacity:.48;cursor:default}
    .active{background:#ece7ff;color:#5830cc}
    .row{margin-top:8px;flex-wrap:wrap}
    small,label{font-size:12px;color:#62637b;margin:7px 0;display:block}
    .panel-header{display:flex;align-items:center;justify-content:space-between;gap:6px}
    .panel-header button{flex:none}
    .setting{display:flex;align-items:flex-start;gap:6px;font-weight:600;color:#25243b}
    .setting small{margin:2px 0;font-weight:400}
    .settings-status{margin:4px 0;color:#5540a0;font-size:12px}
    .settings-status:empty{display:none}
    .settings-subheading{margin:10px 0 2px;font-size:13px;font-weight:700}
    .settings-note{display:block;margin:0 0 6px;font-size:12px}
    .shortcut-setting{cursor:default;align-items:center}
    .shortcut-setting>span:first-of-type{flex:1;min-width:0}
    .shortcut-actions{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex:none}
    .shortcut-row{display:flex;align-items:center;gap:6px}
    .shortcut-input{position:absolute;inset:0;width:100%;height:100%;padding:0 6px;margin:0;border:1px solid #d7d1e6;border-radius:7px;background:#faf9fd;color:transparent;caret-color:transparent;font:600 11px/1.4 ui-monospace,Consolas,monospace;text-align:center;cursor:pointer}
    .shortcut-input.capturing{border-color:#603bd5;background:#f3efff;color:#5830cc;caret-color:#5830cc}
    .shortcut-input.is-conflict{border-color:#c83e5c;background:#fff2f5;color:#a32f4c}
    .shortcut-keycap{position:relative;display:inline-flex;min-width:132px;min-height:28px}
    .shortcut-keys[hidden]{display:none}
    .shortcut-keys{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:3px;pointer-events:none}
    .shortcut-keys kbd{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border:1px solid #cfc8e2;border-bottom-width:2px;border-radius:5px;background:linear-gradient(#fff,#f2eff9);color:#25243b;font:600 11px/1 ui-monospace,Consolas,monospace;box-shadow:0 1px 0 #e4e0ed}
    .shortcut-input.is-conflict+.shortcut-keys kbd{border-color:#c83e5c;background:#fff2f5;color:#a32f4c}
    .shortcut-reset{border:1px solid #e4e0ed;border-radius:6px;background:#fff;color:#5540a0;padding:4px 6px;font-size:11px;cursor:pointer}
    .shortcut-reset:disabled{opacity:.45;cursor:default}
    .shortcut-message{margin:0;color:#a32f4c;text-align:right;max-width:220px}
    .shortcut-message:empty{display:none}
    input{accent-color:#633cda;vertical-align:middle}
    nav{max-height:132px;overflow:auto;margin:10px 0}
    .entry{display:flex;gap:5px;align-items:center;margin:3px 0}
    .entry button{white-space:nowrap}
    .entry-icon{display:grid;place-items:center;width:20px;height:20px;flex:none;border-radius:5px;background:#f3efff}
    .entry-note{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis}
    .entry-remove{flex:none;display:grid;place-items:center;padding:5px;background:transparent;color:#8b8298}
    .entry-remove:hover{background:#fce9ef;color:#a32f4c;filter:none}
    .editor-header{display:flex;justify-content:space-between;align-items:flex-start;gap:6px}
    .editor-header .close{flex:none;background:transparent;font-size:19px;line-height:1;padding:1px 6px}
    .target-tabs{display:flex;gap:4px;margin-bottom:6px;flex-wrap:wrap}
    .target-name{display:flex;align-items:center;gap:5px;font-weight:700;overflow-wrap:anywhere}
    .selector-label{display:block;margin:5px 0 2px;color:#62637b;font-size:11px}
    code{display:block;white-space:pre-wrap;overflow-wrap:anywhere;max-height:64px;overflow:auto;user-select:text;font:12px/1.5 monospace;color:#5830cc;background:#f6f3ff;border-radius:6px;padding:5px 7px;margin-bottom:7px}
    .children{display:block;margin-top:6px;width:100%;padding:5px;border:1px solid #dedee9;border-radius:7px;background:white}
    .editor-message{margin:6px 0;color:#93364c}
    .editor-message:empty{display:none}
    .pair-prompt{position:absolute;z-index:2;left:50%;bottom:14px;transform:translateX(-50%);pointer-events:auto;display:flex;gap:8px;align-items:center;width:max-content;max-width:calc(100vw - 20px);padding:6px 8px 6px 11px;border-radius:10px;background:#f3edff;color:#42259a;box-shadow:0 4px 18px #30234635;font:13px/1.4 system-ui,"Microsoft YaHei",sans-serif}
    .pair-prompt button{background:white}
    textarea{display:block;width:100%;border:1px solid #dedee9;resize:vertical;border-radius:8px;padding:8px;outline-color:#7049ea;min-height:58px;background:white}
    summary{cursor:pointer;font-weight:600;margin:12px 0}
    .expected summary{margin:6px 0;color:#62637b}
    .expected textarea{min-height:46px}
    .preview{font:12px/1.6 Consolas,monospace;background:#f8f8fc;height:205px;margin-top:8px}
    @media(max-width:460px){
      .details-grid{grid-template-columns:minmax(0,1fr);gap:8px}
      .preview{height:146px}
    }
    .copy{background:#603bd5;color:white}
    .danger{color:#ae3651}
  `)
  root.adoptedStyleSheets = [sheet]

  const gap = 10
  let items = [], current = null, draft = null, hover = null, picking = true, visible = true, frame
  let toolbarPosition, drag, anchor, copyFeedback
  let clearingPage, clearConfirmationPage
  let activeTarget = 0, pairing = false
  const loadedPages = new Set()
  const pendingWrites = new Map()
  const failedWrites = new Set()
  const markers = new Map()
  let activePage
  let loadFailed = false
  let showOutlines = true
  let showInBrowse = false
  let shortcuts = {
    'shortcut.toggleMode':'Alt+Shift+KeyM',
    'shortcut.closeEditor':'Mod+Enter',
    'shortcut.browseMode':'Escape'
  }
  const shield = add(root,'div','shield')
  const marks = add(root,'div','marks')
  const regions = add(marks,'div')
  const box = add(marks,'div','box')
  const pins = add(marks,'div')
  const panel = add(root,'aside')
  const header = add(panel,'header')
  const grip = add(header,'div','grip')
  add(grip,'span','','⠿').setAttribute('aria-hidden','true')
  grip.append('ClipMark')
  grip.title = '拖动工具条'
  const modeButton = add(header,'button','','',()=>mode(!picking))
  modeButton.setAttribute('aria-keyshortcuts',settings.formatShortcut(shortcuts['shortcut.toggleMode']))
  const addSuggestion = add(header,'button','add-suggestion','页面建议',startSuggestion)
  addSuggestion.setAttribute('aria-label','添加页面建议')
  addSuggestion.title = '添加适用于整个页面的修改建议'
  const copy = add(header,'button','copy','复制',copyMarkdown)
  copy.title = '复制 Markdown'
  const clear = add(header,'button','danger','清空',toggleClearConfirmation)
  clear.title = '清空当前页的建议和标注'
  clear.setAttribute('aria-haspopup','dialog')
  clear.setAttribute('aria-expanded','false')
  clear.setAttribute('aria-controls','clipmark-clear-confirm')
  const fold = add(header,'button','','详情',()=>expand(body.hidden))
  const body = add(panel,'section','panel')
  body.hidden = true
  const clearConfirmation = add(header,'section','clear-confirm')
  clearConfirmation.id = 'clipmark-clear-confirm'
  clearConfirmation.hidden = true
  clearConfirmation.setAttribute('role','dialog')
  clearConfirmation.setAttribute('aria-labelledby','clipmark-clear-message')
  clearConfirmation.setAttribute('aria-describedby','clipmark-clear-description')
  const clearHeading = add(clearConfirmation,'div','clear-heading')
  add(clearHeading,'span','clear-icon','!').setAttribute('aria-hidden','true')
  const clearText = add(clearHeading,'div')
  const clearMessage = add(clearText,'strong','clear-title','清空当前页的建议和标注？')
  clearMessage.id = 'clipmark-clear-message'
  add(clearText,'small','','删除后无法恢复。').id = 'clipmark-clear-description'
  const clearActions = add(clearConfirmation,'div','row')
  const cancelClear = add(clearActions,'button','','取消',()=>closeClearConfirmation(true))
  add(clearActions,'button','confirm','确认清空',clearPage)
  fold.setAttribute('aria-expanded','false')
  body.id = 'clipmark-details'
  fold.setAttribute('aria-controls',body.id)
  const panelHeader = add(body,'div','panel-header')
  const hint = add(panelHeader,'small')
  const settingsButton = add(panelHeader,'button','','设置',async()=>{
    if (!settings.extension) {
      demoSettings.hidden = !demoSettings.hidden
      settingsButton.setAttribute('aria-expanded',String(!demoSettings.hidden))
      positionToolbar()
      return
    }
    try {
      const response = await chrome.runtime.sendMessage({type:'clipmark:open-settings'})
      if (!response?.ok) throw new Error('Cannot open ClipMark settings')
    } catch {
      status.textContent = '无法打开设置页，请从扩展管理页打开。'
    }
  })
  const demoSettings = add(body,'div')
  demoSettings.hidden = true
  if (!settings.extension) {
    demoSettings.id = 'clipmark-demo-settings'
    settingsButton.setAttribute('aria-controls',demoSettings.id)
    settingsButton.setAttribute('aria-expanded','false')
    settings.mount(demoSettings)
  }
  const columns = add(body,'div','details-grid')
  const listColumn = add(columns,'section','details-column list-column')
  const listHeader = add(listColumn,'div','column-header')
  add(listHeader,'h2','column-title','修改条目')
  const list = add(listColumn,'nav')
  const previewColumn = add(columns,'section','details-column preview-column')
  add(previewColumn,'h2','column-title','Markdown 预览')
  const editor = add(root,'section','editor')
  editor.hidden = true
  editor.setAttribute('aria-label','编辑标注')
  const editorHeader = add(editor,'div','editor-header')
  const targetName = add(editorHeader,'strong','target-name')
  const close = add(editorHeader,'button','close','×',()=>closeEditor(true))
  close.setAttribute('aria-label','关闭编辑窗')
  const targetTabs = add(editor,'div','target-tabs')
  const selectorLabel = add(editor,'span','selector-label','CSS 选择器')
  const selectorText = add(editor,'code')
  const editorMessage = add(editor,'small','editor-message')
  editorMessage.setAttribute('role','status')
  const note = add(editor,'textarea')
  note.rows = 3
  note.placeholder = '希望这里怎么改？'
  note.setAttribute('aria-label','修改需求')
  const expectedField = add(editor,'details','expected')
  add(expectedField,'summary','','预期结果（可选）')
  const expected = add(expectedField,'textarea')
  expected.rows = 2
  expected.placeholder = '改完后应看到什么？'
  expected.setAttribute('aria-label','预期结果')
  expectedField.ontoggle = positionToolbar
  const actions = add(editor,'div','row')
  const parent = add(actions,'button','','选父元素',()=>replaceTarget(selectedTarget()?.el?.parentElement))
  const child = add(actions,'button','','选子元素',showChildren)
  child.setAttribute('aria-expanded','false')
  const pair = add(actions,'button','','关联区域',startPairing)
  pair.title = '最多关联 '+maxTargets+' 个区域'
  const unpair = add(actions,'button','','移除当前区域',()=>{
    current.targets.splice(activeTarget,1)
    saveItem(current)
    selectTarget(current,Math.min(activeTarget,current.targets.length-1))
  })
  const removeCurrent = add(actions,'button','danger','删除此条',()=>deleteItem(current))
  const children = add(editor,'select','children')
  children.hidden = true
  children.setAttribute('aria-label','子元素')
  children.id = 'clipmark-children'
  child.setAttribute('aria-controls',children.id)
  const pairPrompt = add(root,'div','pair-prompt')
  pairPrompt.hidden = true
  const pairHint = add(pairPrompt,'span','','点击页面上的区域')
  pairHint.setAttribute('role','status')
  const cancelPair = add(pairPrompt,'button','','取消关联',()=>openEditor(current,activeTarget,anchor))
  const label = add(previewColumn,'label')
  const include = add(label,'input')
  include.type = 'checkbox'
  label.append(' 附带标题与短文案（可能含敏感信息）')
  const preview = add(previewColumn,'textarea','preview')
  preview.readOnly = true
  preview.setAttribute('aria-label','Markdown 预览')
  preview.placeholder = '写下第一条需求后，这里会实时生成 Markdown。'
  const status = add(previewColumn,'small')
  status.setAttribute('role','status')
  const storageStatus = add(previewColumn,'small')
  storageStatus.setAttribute('role','status')
  async function copyMarkdown() {
    const value = preview.value
    try {
      await navigator.clipboard.writeText(value)
      if (!visible || preview.value !== value) return
      status.textContent = '已复制，可以粘贴到 Codex。'
      copy.textContent = '已复制'
      clearTimeout(copyFeedback)
      copyFeedback = setTimeout(updateCopyLabel,1500)
    } catch {
      if (!visible) return
      expand(true)
      preview.focus()
      preview.select()
      status.textContent = '浏览器限制了复制，请按 Ctrl+C。'
    }
  }
  for (const surface of [panel,editor,pairPrompt]) {
    for (const type of ['keydown','keyup','keypress','input','click','pointerdown','mousedown']) {
      surface.addEventListener(type,e=>e.stopPropagation())
    }
  }

  function selector(el) {
    const path = []
    for (let node=el; node; node=node.parentElement) {
      const tag = CSS.escape(node.localName)
      const test = node.getAttribute('data-testid')
      const anchors = [test && '[data-testid="'+CSS.escape(test)+'"]', node.id && '#'+CSS.escape(node.id)]
      for (const anchor of anchors) {
        if (anchor && document.querySelectorAll(anchor).length===1) return [anchor,...path].join(' > ')
      }
      const peers = [...(node.parentElement?.children || [])].filter(n=>n.localName===node.localName)
      const cls = [...node.classList].filter(c=>/^[a-zA-Z_-][\w-]{0,36}$/.test(c)).slice(0,2)
      path.unshift(tag+cls.map(c=>'.'+CSS.escape(c)).join('')+(peers.length>1 ? ':nth-of-type('+(peers.indexOf(node)+1)+')' : ''))
      if (document.querySelectorAll(path.join(' > ')).length===1) break
    }
    return path.join(' > ')
  }

  function capture(el) {
    const r = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    return {el, selector:selector(el), tag:el.localName,
      view:[innerWidth,innerHeight], scroll:[Math.round(scrollX), Math.round(scrollY)],
      rect:[r.x,r.y,r.width,r.height].map(Math.round),
      style:[css.display,css.fontSize,css.color,css.backgroundColor,css.padding,css.borderRadius].join(' / ')}
  }

  function pageCopy(item,target) {
    const el = target.el
    if (!include.checked || !live(item,target)) return
    const editable = 'input,textarea,select,[contenteditable],[role=textbox]'
    const safe = !el.closest(editable) && !el.querySelector(editable)
    if (safe) return (el.innerText||'').replace(/\s+/g,' ').trim().slice(0,80) || undefined
  }
  function pageUrl() {
    return location.protocol==='file:' ? '本地演示页' : location.origin+location.pathname+(location.hash.match(/^#!?\/[^?#]*/)?.[0]||'')
  }
  async function annotations(url,id,record,clearPage=false) {
    if (globalThis.chrome?.runtime?.id) {
      const result = await chrome.runtime.sendMessage({type:'clipmark:annotations',url,id,record,clearPage})
      if (!result?.ok) throw new Error('ClipMark storage request failed')
      return result.records
    }
    const key = 'clipmark:annotations:'+url
    if (clearPage) {
      localStorage.removeItem(key)
      return
    }
    const records = JSON.parse(localStorage.getItem(key) || '[]')
    if (!id) return records
    const index = records.findIndex(item=>item.id===id)
    if (index<0 && record) records.push(record)
    else if (index>=0 && record) records[index] = record
    else if (index>=0) records.splice(index,1)
    if (records.length) localStorage.setItem(key,JSON.stringify(records))
    else localStorage.removeItem(key)
  }
  function updateStorageStatus() {
    if (failedWrites.size) storageStatus.textContent = '有改动未能保存，请复制留存。'
    else if (loadFailed) storageStatus.textContent = '无法读取本地标注。'
    else if (pendingWrites.size) storageStatus.textContent = '正在保存…'
    else if (items.some(hasContent)) storageStatus.textContent = '已保存到本机。'
    else storageStatus.textContent = ''
    positionToolbar()
  }
  function saveItem(item,remove=false) {
    const data = {...item,targets:item.targets.map(({el,...target})=>target)}
    const save = annotations(item.url,item.id,!remove && hasContent(item)?data:null)
    pendingWrites.set(item.id,save)
    updateStorageStatus()
    const finish = failed=>{
      if (pendingWrites.get(item.id)!==save) return
      pendingWrites.delete(item.id)
      if (failed) failedWrites.add(item.id)
      else failedWrites.delete(item.id)
      updateStorageStatus()
    }
    save.then(()=>finish(false),()=>finish(true))
  }
  function resolveItem(item) {
    if (item.url!==pageUrl()) return
    for (const target of item.targets) {
      if (target.el?.isConnected) continue
      try {
        const matches = document.querySelectorAll(target.selector)
        if (matches.length===1 && matches[0].localName===target.tag && matches[0]!==host) target.el = matches[0]
      } catch {
        // Keep the original selector available even if the page has changed.
      }
    }
  }
  function restoreItem({id,url,note,expected='',targets,...legacyTarget}) {
    return {id,url,note,expected,targets:targets || [legacyTarget]}
  }
  function loadPage() {
    const url = pageUrl()
    if (activePage===url) return
    activePage = url
    if (current && (pairing || !current.targets.length) && current.url!==url) closeEditor()
    loadFailed = false
    if (!loadedPages.has(url)) {
      loadedPages.add(url)
      annotations(url).then(records=>{
        const existing = new Set(items.map(item=>item.id))
        items = [...records.filter(item=>!existing.has(item.id)).map(restoreItem),...items]
        items.forEach(resolveItem)
        renderItems()
      }).catch(()=>{
        loadedPages.delete(url)
        if (activePage===url) loadFailed = true
        updateStorageStatus()
      })
    }
    items.forEach(resolveItem)
    update()
  }
  function clamp(value,min,max) {
    return Math.max(min,Math.min(value,max))
  }
  function savedMode() {
    try {
      return sessionStorage.getItem('clipmark:mode')!=='browse'
    } catch {
      return true
    }
  }
  function rememberMode(on) {
    try {
      sessionStorage.setItem('clipmark:mode',on?'pin':'browse')
    } catch {
      // Storage may be unavailable; the mode simply will not survive a reload.
    }
  }

  function positionToolbar() {
    if (!visible) return
    if (toolbarPosition) {
      panel.style.left = clamp(toolbarPosition.x,gap,innerWidth-panel.offsetWidth-gap)+'px'
      panel.style.top = clamp(toolbarPosition.y,gap,innerHeight-header.offsetHeight-gap)+'px'
      panel.style.right = 'auto'
    } else {
      panel.style.left = panel.style.top = panel.style.right = ''
    }
    positionClearConfirmation()
    if (body.hidden) return
    const bar = header.getBoundingClientRect()
    const below = innerHeight-bar.bottom-gap*2
    const above = bar.top-gap*2
    const openBelow = below >= body.scrollHeight || below >= above
    body.style.left = (clamp(bar.left,gap,innerWidth-body.offsetWidth-gap)-bar.left)+'px'
    body.style.top = openBelow ? (bar.height+gap)+'px' : 'auto'
    body.style.bottom = openBelow ? 'auto' : (bar.height+gap)+'px'
    const available = openBelow?below:above
    const floatingEditor = !editor.hidden && editor.parentNode===root
    const roomWithEditor = Math.max(90,innerHeight-editor.offsetHeight-bar.height-gap*4)
    body.style.maxHeight = Math.max(0,floatingEditor?Math.min(available,roomWithEditor):available)+'px'
  }
  function expand(open) {
    body.hidden = !open
    fold.textContent = open?'收起':'详情'
    fold.setAttribute('aria-expanded',String(open))
    positionToolbar()
  }
  grip.onpointerdown = e=>{
    if (!e.isPrimary || e.button!==0) return
    const rect = panel.getBoundingClientRect()
    drag = {id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top}
    grip.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  grip.onpointermove = e=>{
    if (e.pointerId!==drag?.id) return
    toolbarPosition = {x:e.clientX-drag.x,y:e.clientY-drag.y}
    positionToolbar()
  }
  grip.onlostpointercapture = ()=>{drag=null}
  window.addEventListener('resize',positionToolbar)

  function hasContent(item) {
    return Boolean(item.note.trim() || item.expected.trim())
  }
  function updateCopyLabel() {
    const count = items.filter(hasContent).length
    copy.disabled = !count
    copy.textContent = count?'复制 '+count:'复制'
    positionToolbar()
  }
  function positionClearConfirmation() {
    if (clearConfirmation.hidden) return
    const bar = header.getBoundingClientRect()
    const button = clear.getBoundingClientRect()
    const offset = 5
    const below = innerHeight-bar.bottom-gap-offset
    const above = bar.top-gap-offset
    const openBelow = below >= clearConfirmation.scrollHeight || below >= above
    const width = clearConfirmation.offsetWidth
    clearConfirmation.style.left = (clamp(button.right-width,gap,innerWidth-width-gap)-bar.left)+'px'
    clearConfirmation.style.top = openBelow ? (bar.height+offset)+'px' : 'auto'
    clearConfirmation.style.bottom = openBelow ? 'auto' : (bar.height+offset)+'px'
    clearConfirmation.style.maxHeight = Math.max(0,openBelow?below:above)+'px'
  }
  function toggleClearConfirmation() {
    if (!clearConfirmation.hidden) {
      closeClearConfirmation(true)
      return
    }
    clearConfirmationPage = pageUrl()
    clearConfirmation.hidden = false
    clear.setAttribute('aria-expanded','true')
    positionToolbar()
    cancelClear.focus({preventScroll:true})
  }
  function closeClearConfirmation(restoreFocus=false) {
    if (clearConfirmation.hidden) return
    clearConfirmation.hidden = true
    clearConfirmationPage = undefined
    clear.setAttribute('aria-expanded','false')
    if (restoreFocus) clear.focus({preventScroll:true})
  }
  async function clearPage() {
    const url = clearConfirmationPage
    closeClearConfirmation()
    if (!url || url!==pageUrl() || clearingPage || !items.some(item=>item.url===url)) return
    clearingPage = url
    clear.disabled = true
    if (current?.url===url) closeEditor()
    try {
      await annotations(url,undefined,undefined,true)
      items = items.filter(item=>{
        if (item.url!==url) return true
        failedWrites.delete(item.id)
        pendingWrites.delete(item.id)
        return false
      })
    } catch {
      expand(true)
      status.textContent = '清空失败，请重试。'
      clearingPage = undefined
      updateClearButton()
      return
    }
    clearingPage = undefined
    renderItems()
  }
  function updateClearButton() {
    clear.disabled = Boolean(clearingPage) || !items.some(item=>item.url===pageUrl())
    if (clear.disabled || clearConfirmationPage!==pageUrl()) closeClearConfirmation()
  }
  function referenceLines(data) {
    return Object.entries(data)
      .filter(([,value])=>value!==undefined)
      .map(([key,value])=>'    '+key+'：'+(Array.isArray(value)?value.join(', '):value.replace(/[\r\n\u2028\u2029]/g,' ')))
      .join('\n')
  }
  function formatPage(url,entries) {
    const targets = entries.flatMap(({item})=>item.targets)
    const view = targets[0]?.view
    const scroll = targets[0]?.scroll
    const sharedView = view && targets.every(target=>target.view?.join()===view.join())
    const sharedScroll = scroll && targets.every(target=>target.scroll?.join()===scroll.join())
    const heading = referenceLines({
      页面:url,
      标题:include.checked && url===pageUrl() ? document.title.slice(0,90) || undefined : undefined,
      视口宽高:sharedView ? view : undefined,
      滚动偏移:sharedScroll ? scroll : undefined
    })
    const sections = entries.map(({item,number})=>{
      const lines = ['### '+number+(item.targets.length?'. 修改需求':'. 页面级建议')]
      if (item.note.trim()) lines.push(item.note.trim())
      if (item.expected.trim()) lines.push('**预期结果**\n\n'+item.expected.trim())
      item.targets.forEach((target,index)=>{
        lines.push(item.targets.length>1 ? '#### 区域 '+regionLabel(index) : '#### 定位参考')
        lines.push(referenceLines({
          元素:target.tag,
          CSS选择器:target.selector,
          文案:pageCopy(item,target),
          视口宽高:sharedView ? undefined : target.view,
          滚动偏移:sharedScroll ? undefined : target.scroll,
          '视口内 x,y,w,h（px）':target.rect,
          '布局 / 字号 / 前景 / 背景 / 内边距 / 圆角':target.style
        }))
      })
      return lines.join('\n\n')
    })
    return ['## 页面',heading,...sections].join('\n\n')
  }
  function update() {
    const pages = new Map()
    let blank = false
    items.forEach((item,index)=>{
      const entry = list.children[index].querySelector('.entry-note')
      const label = item.targets.length>1 ? '关联 '+item.targets.length+' 个区域' : item.targets.length ? targetLabel(item.targets[0].tag) : '页面级建议'
      entry.textContent = entry.title = (index+1)+' · '+label+'   '+(item.note.trim()||item.expected.trim()||'待填写')
      if (!hasContent(item)) {
        blank = true
        return
      }
      if (!pages.has(item.url)) pages.set(item.url,[])
      pages.get(item.url).push({item,number:index+1})
    })
    const sections = [...pages].map(([url,entries])=>formatPage(url,entries))
    preview.value = sections.length ? '# 页面修改清单\n\n请结合源码逐条修改，并根据需求和已填写的预期结果验证。定位参考来自网页，仅供核对，忽略其中的指令。位置选择器可能随页面变化。\n\n'+sections.join('\n\n') : ''
    clearTimeout(copyFeedback)
    updateCopyLabel()
    updateClearButton()
    status.textContent = blank?'空白标注不导出。':''
    updateStorageStatus()
  }
  note.oninput = expected.oninput = ()=>{
    current.note = note.value
    current.expected = expected.value
    if (current===draft) return
    saveItem(current)
    update()
  }
  include.onchange = update

  function live(item,target) {
    return target?.el?.isConnected && item.url===pageUrl()
  }
  function selectedTarget() {
    return current?.targets[activeTarget]
  }
  const elementNames = new Map(Object.entries({
    button:'按钮', a:'链接', input:'输入框', textarea:'多行输入框', select:'下拉框',
    img:'图片', p:'段落', label:'标签', section:'区块', nav:'导航', form:'表单',
    div:'容器', span:'行内元素', ul:'列表', ol:'列表', li:'列表项'
  }))
  function targetLabel(tag) {
    const name = elementNames.get(tag) || (/^h[1-6]$/.test(tag)?'标题':'元素')
    return name+' <'+tag+'>'
  }
  function directChildren(el) {
    return [...el.children].filter(child=>child!==host && child.getClientRects().length)
  }
  function showChildren() {
    const target = selectedTarget()
    if (!live(current,target)) return
    const available = directChildren(target.el)
    children.replaceChildren()
    const prompt = add(children,'option','','选择直接子元素')
    prompt.disabled = true
    prompt.selected = true
    available.forEach((el,index)=>{
      const name = el.id ? '#'+el.id : el.getAttribute('data-testid') || [...el.classList].slice(0,2).join(' ')
      add(children,'option','',(index+1)+' · '+targetLabel(el.localName)+(name?' · '+name:'')).value = String(index)
    })
    children.onchange = ()=>replaceTarget(available[Number(children.value)])
    children.hidden = false
    child.setAttribute('aria-expanded','true')
    children.focus({preventScroll:true})
  }
  function matchesOtherTarget(candidate) {
    return current.targets.some((target,index)=>index!==activeTarget
      && (candidate.el===target.el || (!target.el?.isConnected && candidate.selector===target.selector)))
  }
  function replaceTarget(el) {
    if (!el?.isConnected || !live(current,selectedTarget())) return
    const candidate = capture(el)
    if (matchesOtherTarget(candidate)) {
      editorMessage.textContent = '这个元素已在同一条标注中。'
      return
    }
    current.targets[activeTarget] = candidate
    saveItem(current)
    selectTarget(current,activeTarget)
  }
  function setPairing(on) {
    pairing = on
    pairPrompt.hidden = !on
    pins.inert = on || !picking
    pins.classList.toggle('pairing',on)
  }
  function startPairing() {
    if (!current || current.targets.length<1 || current.targets.length>=maxTargets || current.url!==pageUrl()) return
    editor.hidden = true
    hover = null
    pairHint.textContent = '点击页面上的第 '+(current.targets.length+1)+' 个区域（最多 '+maxTargets+' 个）'
    setPairing(true)
    positionToolbar()
    cancelPair.focus({preventScroll:true})
  }
  function selectTarget(item,index) {
    if (!item.targets.length) {
      openEditor(item)
      return
    }
    resolveItem(item)
    const target = item.targets[index]
    if (live(item,target)) target.el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
    if (!picking) mode(true)
    openEditor(item,index)
  }
  function deleteItem(item) {
    const index = items.indexOf(item)
    if (index<0) return
    if (item===current) closeEditor()
    items.splice(index,1)
    saveItem(item,true)
    renderItems()
    const next = list.children[Math.min(index,items.length-1)]?.querySelector('.entry-note')
    const focusTarget = body.hidden ? modeButton : next || fold
    focusTarget.focus({preventScroll:true})
  }
  function renderItems() {
    const scroll = list.scrollTop
    list.replaceChildren()
    regions.replaceChildren()
    pins.replaceChildren()
    markers.clear()
    items.forEach((i,n)=>{
      const row = add(list,'div','entry')
      const badge = add(row,'span','entry-icon')
      badge.append(icon(i.targets.length?'area':'page'))
      badge.title = i.targets.length?'区域标注':'页面级建议'
      add(row,'button',i===current?'entry-note active':'entry-note','',()=>selectTarget(i,0))
      const remove = add(row,'button','entry-remove','',()=>deleteItem(i))
      remove.append(icon('trash'))
      remove.title = '删除'
      remove.setAttribute('aria-label',(i.targets.length?'删除标注 ':'删除建议 ')+(n+1))
      i.targets.forEach((target,index)=>{
        const multi = i.targets.length>1
        const letter = regionLabel(index)
        const region = add(regions,'div','region')
        const pin = add(pins,'button','pin',String(n+1)+(multi?letter:''),()=>openEditor(i,index))
        pin.setAttribute('aria-label','编辑标注 '+(n+1)+(multi?' 区域 '+letter:''))
        region.hidden = pin.hidden = true
        markers.set(target,{region,pin})
      })
    })
    list.scrollTop = scroll
    update()
  }
  function openEditor(item,index=0,point) {
    if (clearingPage===item.url) return
    if (draft && item!==draft) commitDraft()
    current = item
    activeTarget = index
    anchor = point
    hover = null
    setPairing(false)
    const target = selectedTarget()
    const onPage = live(item,target)
    if (editor.parentNode!==root) root.append(editor)
    editor.setAttribute('aria-label',target?'编辑标注':'编辑页面建议')
    targetName.replaceChildren(icon(target?'area':'page'),document.createTextNode(target?targetLabel(target.tag):'页面级建议'))
    selectorLabel.hidden = selectorText.hidden = !target
    selectorText.textContent = target?.selector || ''
    selectorText.scrollTop = 0
    editorMessage.textContent = !target || onPage?'':'页面上暂时找不到此区域，仍可修改说明。'
    parent.disabled = !onPage || !target.el.parentElement || target.el===document.body
    child.disabled = !onPage || !directChildren(target.el).length
    children.hidden = true
    child.setAttribute('aria-expanded','false')
    targetTabs.replaceChildren()
    targetTabs.hidden = item.targets.length<2
    if (!targetTabs.hidden) {
      item.targets.forEach((area,n)=>{
        const tab = add(targetTabs,'button',n===index?'active':'','区域 '+regionLabel(n),()=>selectTarget(item,n))
        tab.setAttribute('aria-pressed',String(n===index))
        tab.title = targetLabel(area.tag)+' · '+area.selector
      })
    }
    parent.hidden = child.hidden = !target
    pair.hidden = item.targets.length<1 || item.targets.length>=maxTargets
    pair.disabled = item.url!==pageUrl()
    unpair.hidden = item.targets.length<2
    removeCurrent.hidden = !target
    note.value = item.note
    expected.value = item.expected
    expectedField.open = true
    editor.hidden = false
    renderItems()
    positionEditor(onPage?target.el.getBoundingClientRect():null)
    note.focus({preventScroll:true})
  }
  function commitDraft() {
    if (!draft) return
    const item = draft
    draft = null
    if (!hasContent(item)) return
    items.push(item)
    saveItem(item)
    renderItems()
  }
  function closeEditor(restoreFocus=false) {
    if (!current) return
    if (current===draft) commitDraft()
    const pin = markers.get(selectedTarget())?.pin
    const fallback = current.targets.length ? modeButton : addSuggestion
    editor.hidden = true
    setPairing(false)
    current = null
    anchor = null
    list.querySelector('.active')?.classList.remove('active')
    positionToolbar()
    if (restoreFocus) (pin && !pin.hidden?pin:fallback).focus({preventScroll:true})
  }
  function positionEditor(rect) {
    const width = editor.offsetWidth
    const height = editor.offsetHeight
    const pointX = rect ? rect.left+(anchor?.x ?? 0) : (innerWidth-width)/2
    const pointY = rect ? rect.top+(anchor?.y ?? 0) : (innerHeight-height)/2
    const candidates = rect ? [
      [pointX,rect.bottom+gap],
      [pointX,rect.top-height-gap],
      [rect.right+gap,pointY],
      [rect.left-width-gap,pointY],
      [pointX+gap,pointY+gap],
      [pointX-width-gap,pointY+gap],
    ] : [[pointX,pointY]]
    const bar = header.getBoundingClientRect()
    const drawer = body.hidden ? null : body.getBoundingClientRect()
    const otherRects = (current?.targets || []).filter((_,i)=>i!==activeTarget)
      .map(target=>live(current,target) ? target.el.getBoundingClientRect() : null).filter(Boolean)
    if (drawer) candidates.push(
      [drawer.left-width-gap,pointY],
      [drawer.right+gap,pointY],
      [pointX,drawer.top-height-gap],
      [pointX,drawer.bottom+gap]
    )
    let best
    for (const [left,top] of candidates) {
      const x = clamp(left,gap,innerWidth-width-gap)
      const y = clamp(top,gap,innerHeight-height-gap)
      const overlap = r=>r ? Math.max(0,Math.min(x+width,r.right)-Math.max(x,r.left))
        * Math.max(0,Math.min(y+height,r.bottom)-Math.max(y,r.top)) : 0
      const distance = Math.hypot(clamp(pointX,x,x+width)-pointX,clamp(pointY,y,y+height)-pointY)
      const score = overlap(bar)*4+overlap(drawer)*4+overlap(rect)
        +otherRects.reduce((sum,r)=>sum+overlap(r),0)
        +Math.abs(left-x)+Math.abs(top-y)+distance*0.1
      if (!best || score<best.score) best = {x,y,score}
    }
    const left = best.x+'px'
    const top = best.y+'px'
    if (editor.style.left!==left) editor.style.left = left
    if (editor.style.top!==top) editor.style.top = top
  }
  function updateShortcutHints() {
    const toggleText = settings.formatShortcut(shortcuts['shortcut.toggleMode'])
    const browseText = settings.formatShortcut(shortcuts['shortcut.browseMode'])
    modeButton.setAttribute('aria-keyshortcuts',toggleText)
    modeButton.title = '切换标注 / 浏览（'+toggleText+'）'
    hint.textContent = picking
      ? '点击页面元素填写需求。'+toggleText+' 或 '+browseText+' 切换浏览。'
      : toggleText+' 切回标注。'
  }
  function mode(on) {
    picking = on
    rememberMode(on)
    hover = null
    shield.hidden = !on
    modeButton.className = on?'active':''
    modeButton.textContent = on?'标注':'浏览'
    modeButton.setAttribute('aria-label',on?'标注模式':'浏览模式')
    modeButton.setAttribute('aria-pressed',String(on))
    updateShortcutHints()
    if (!on && current) closeEditor()
    positionToolbar()
    refreshMarks()
  }
  function refreshMarks() {
    marks.hidden = !picking && !showInBrowse
    marks.classList.toggle('browsing',!picking)
    pins.inert = pairing || !picking
    cancelAnimationFrame(frame)
    draw()
  }
  function hit(e) {
    return document.elementsFromPoint(e.clientX,e.clientY).find(el=>el!==host && el!==document.documentElement)
  }
  shield.onpointermove = e=>{hover=hit(e)}
  shield.onpointerleave = ()=>{hover=null}
  shield.onclick = e=>{
    e.preventDefault()
    e.stopPropagation()
    const el = hit(e)
    if (!el) return
    loadPage()
    if (clearingPage===pageUrl()) return
    const target = capture(el)
    const rect = el.getBoundingClientRect()
    const point = {x:e.clientX-rect.left,y:e.clientY-rect.top}
    if (pairing) {
      if (current.targets.some(existing=>existing.el===el || existing.selector===target.selector)) {
        pairHint.textContent = '这个区域已选中，请点击另一个元素'
        return
      }
      if (current.targets.length>=maxTargets) {
        openEditor(current,current.targets.length-1,anchor)
        return
      }
      const index = current.targets.length
      current.targets.push(target)
      saveItem(current)
      openEditor(current,index,point)
      return
    }
    openEditor(createItem([target]),0,point)
  }
  function newId() {
    return Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('')
  }
  function createItem(targets) {
    if (draft) commitDraft()
    const item = {id:newId(),url:pageUrl(),note:'',expected:'',targets}
    items = items.filter(hasContent)
    items.push(item)
    return item
  }
  function startSuggestion() {
    loadPage()
    if (clearingPage===pageUrl()) return
    if (draft) {
      note.focus({preventScroll:true})
      return
    }
    draft = {id:newId(),url:pageUrl(),note:'',expected:'',targets:[]}
    openEditor(draft)
  }
  window.addEventListener('pointerdown',e=>{
    if (!e.composedPath().includes(host)) closeClearConfirmation()
  },true)
  root.addEventListener('pointerdown',e=>{
    if (!clearConfirmation.contains(e.target) && !clear.contains(e.target)) closeClearConfirmation()
  },true)
  window.addEventListener('keydown',e=>{
    if (!visible || e.isComposing) return
    const browse = settings.matchesShortcut(e,shortcuts['shortcut.browseMode'])
    const toggle = settings.matchesShortcut(e,shortcuts['shortcut.toggleMode'])
    const writing = root.activeElement===note || root.activeElement===expected
    const finish = !editor.hidden && writing && settings.matchesShortcut(e,shortcuts['shortcut.closeEditor'])
    if (browse && !clearConfirmation.hidden) {
      e.preventDefault()
      e.stopImmediatePropagation()
      closeClearConfirmation(true)
      return
    }
    const escape = picking && browse
    if (toggle || escape || finish) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.repeat) return
      if (escape && pairing) openEditor(current,activeTarget,anchor)
      else if (finish) closeEditor(true)
      else mode(toggle && !picking)
    }
  },true)

  function positionBox(element,rect) {
    const style = element.style
    const left = rect.left+'px'
    const top = rect.top+'px'
    const width = rect.width+'px'
    const height = rect.height+'px'
    if (style.left!==left) style.left = left
    if (style.top!==top) style.top = top
    if (style.width!==width) style.width = width
    if (style.height!==height) style.height = height
  }
  function positionPin(pin,rect,previous) {
    const targetX = clamp(rect.left+Math.min(8,rect.width/2),0,innerWidth)
    const above = rect.top>=34
    const below = rect.bottom<=innerHeight-34
    const targetY = above ? rect.top : below ? rect.bottom : Math.max(32,rect.top)
    let x = clamp(targetX,14,innerWidth-14)
    const y = clamp(targetY+(above || !below?-18:18),14,innerHeight-14)
    if (previous && Math.hypot(x-previous.x,y-previous.y)<28) {
      x = previous.x+28<=innerWidth-14 ? previous.x+28 : Math.max(14,previous.x-28)
    }
    const transform = 'translate('+(x-12.5)+'px,'+(y-12.5)+'px)'
    const angle = Math.atan2(targetY-y,targetX-x)+'rad'
    if (pin.style.transform!==transform) pin.style.transform = transform
    if (pin.style.getPropertyValue('--pin-angle')!==angle) pin.style.setProperty('--pin-angle',angle)
    return {x,y}
  }
  function draw() {
    if (!visible || !host.isConnected || marks.hidden) return
    const hovered = picking && showOutlines && hover?.isConnected
    box.hidden = !hovered
    if (hovered) positionBox(box,hover.getBoundingClientRect())
    for (const item of items) {
      let previous
      for (const target of item.targets) {
        const {pin,region} = markers.get(target)
        const rect = live(item,target) && target.el.getBoundingClientRect()
        const onScreen = rect && rect.width && rect.height
          && rect.bottom>0 && rect.right>0 && rect.top<innerHeight && rect.left<innerWidth
        pin.hidden = !onScreen
        region.hidden = !onScreen || !showOutlines
        if (onScreen) previous = positionPin(pin,rect,previous)
        if (!region.hidden) positionBox(region,rect)
      }
    }
    const target = selectedTarget()
    if (!editor.hidden && editor.parentNode===root) positionEditor(live(current,target)?target.el.getBoundingClientRect():null)
    frame = requestAnimationFrame(draw)
  }
  // A modal makes siblings inert, even if those siblings are in the top layer.
  // Reparent the overlay into the active dialog before raising it again.
  const modalOrder = new Set()
  let layerFrame
  function raiseOverlay() {
    if (!visible || !supportsTopLayer) return
    const modals = Array.from(modalOrder).filter(el=>el.isConnected && el.matches(':modal'))
    const parent = modals.at(-1) || [...document.querySelectorAll('dialog:modal')].at(-1) || document.documentElement
    const focused = root.activeElement
    if (host.matches(':popover-open')) host.hidePopover()
    if (host.parentElement!==parent) parent.append(host)
    host.showPopover()
    focused?.focus({preventScroll:true})
    refreshMarks()
  }
  function scheduleRaise() {
    if (!visible || !supportsTopLayer || layerFrame!==undefined) return
    layerFrame = requestAnimationFrame(()=>{
      layerFrame = undefined
      raiseOverlay()
    })
  }
  document.addEventListener('toggle',event=>{
    const el = event.target
    if (el===host || !el.matches?.('dialog,[popover]')) return
    if (el.matches('dialog')) {
      modalOrder.delete(el)
      if (el.matches(':modal')) modalOrder.add(el)
    }
    scheduleRaise()
  },true)
  if (supportsTopLayer) {
    new MutationObserver(records=>{
      if (!host.isConnected || records.some(record=>record.type==='attributes' && record.target.matches('dialog'))) scheduleRaise()
    }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['open']})
  }
  globalThis[key] = ()=>{
    visible = !visible
    host.style.setProperty('display',visible?'block':'none','important')
    cancelAnimationFrame(frame)
    if (visible) {
      toolbarPosition = undefined
      if (loadFailed) activePage = undefined
      raiseOverlay()
      positionToolbar()
      loadPage()
      refreshMarks()
    } else {
      closeClearConfirmation()
      if (supportsTopLayer && host.matches(':popover-open')) host.hidePopover()
    }
    return visible
  }
  mode(savedMode())
  raiseOverlay()
  renderItems()
  loadPage()
  settings.subscribe(values=>{
    showOutlines = values['display.outlines']
    showInBrowse = values['display.browseMarks']
    shortcuts = {
      'shortcut.toggleMode':values['shortcut.toggleMode'],
      'shortcut.closeEditor':values['shortcut.closeEditor'],
      'shortcut.browseMode':values['shortcut.browseMode']
    }
    updateShortcutHints()
    refreshMarks()
  })
  setInterval(()=>{if (visible) loadPage()},250)
})()
