(() => {
  if (globalThis.__clipMarkSettings) return

  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  const mod = mac ? 'Meta' : 'Ctrl'
  const modifierNames = ['Ctrl','Alt','Shift','Meta']
  const modifierOrder = ['Ctrl','Alt','Shift','Meta','Mod']
  const modifierCodes = new Set([
    'ControlLeft','ControlRight','AltLeft','AltRight',
    'ShiftLeft','ShiftRight','MetaLeft','MetaRight'
  ])
  const singleKeyAllowed = new Set(['Escape',...Array.from({length:12},(_,i)=>'F'+(i+1))])

  const options = [
    {
      key:'display.outlines',
      label:'显示标注区域边框',
      description:'沿着目标元素的边缘画出边框，方便确认标注范围。',
      type:'boolean',
      defaultValue:true
    },
    {
      key:'display.browseMarks',
      label:'浏览模式显示标注',
      description:'用浅色显示已有标注，网页仍可正常点击和滚动。',
      type:'boolean',
      defaultValue:false
    },
    {
      key:'capture.screenshots',
      label:'标注附带截图',
      description:'生成标注时截取目标区域并画出编号圆点，仅保存在本机。画面可能含敏感信息，导出时需另行勾选才会附带。',
      type:'boolean',
      defaultValue:false,
      extensionOnly:true
    },
    {
      key:'shortcut.toggleMode',
      label:'切换标注 / 浏览模式',
      description:'在标注模式与浏览模式之间切换。',
      type:'shortcut',
      defaultValue:'Alt+Shift+KeyM'
    },
    {
      key:'shortcut.closeEditor',
      label:'关闭编辑窗',
      description:'填写需求时关闭当前编辑小窗。',
      type:'shortcut',
      defaultValue:'Mod+Enter'
    },
    {
      key:'shortcut.browseMode',
      label:'返回浏览模式',
      description:'标注模式下退出点选，或取消关联第二区域、关闭确认框。',
      type:'shortcut',
      defaultValue:'Escape'
    }
  ]
  const optionByKey = new Map(options.map(option=>[option.key,option]))
  const shortcutOptions = options.filter(option=>option.type==='shortcut')
  const extension = Boolean(globalThis.chrome?.runtime?.id)
  const storage = extension ? chrome.storage.local : null
  const defaults = Object.fromEntries(options.map(option=>[option.key,option.defaultValue]))
  const keys = Object.keys(defaults)
  const values = {...defaults}
  const listeners = new Set()
  const observed = new Set()

  function parseShortcut(value) {
    if (typeof value!=='string') return null
    const mods = new Set()
    let code
    for (const part of value.split('+')) {
      if (part==='Mod' || modifierNames.includes(part)) mods.add(part)
      else if (part && !code) code = part
      else return null
    }
    if (!code) return null
    return {
      mods,
      code,
      canonical:modifierOrder.filter(name=>mods.has(name)).concat(code).join('+')
    }
  }

  function resolveShortcut(value) {
    const parsed = parseShortcut(value)
    if (!parsed) return null
    const resolved = new Set()
    for (const name of parsed.mods) resolved.add(name==='Mod' ? mod : name)
    return [...resolved].sort().join('+')+'+'+parsed.code
  }

  function formatKey(code) {
    if (code==='Escape') return 'Esc'
    if (code==='ArrowUp') return '↑'
    if (code==='ArrowDown') return '↓'
    if (code==='ArrowLeft') return '←'
    if (code==='ArrowRight') return '→'
    if (code==='Space') return 'Space'
    if (code.startsWith('Key')) return code.slice(3)
    if (code.startsWith('Digit')) return code.slice(5)
    return code
  }

  function shortcutKeys(value) {
    const parsed = parseShortcut(value)
    if (!parsed) return []
    return modifierOrder.filter(name=>parsed.mods.has(name)).map(name=>{
      if (name==='Mod') return mac ? '⌘' : 'Ctrl'
      if (name==='Meta') return mac ? '⌘' : 'Win'
      return name
    }).concat(formatKey(parsed.code))
  }

  function formatShortcut(value) {
    return shortcutKeys(value).join('+')
  }

  function eventShortcut(e) {
    const mods = []
    if (e.ctrlKey) mods.push('Ctrl')
    if (e.altKey) mods.push('Alt')
    if (e.shiftKey) mods.push('Shift')
    if (e.metaKey) mods.push('Meta')
    return mods.concat(e.code || '').join('+')
  }

  function matchesShortcut(e, combo) {
    const parsed = parseShortcut(combo)
    if (!parsed) return false
    if (e.code ? e.code!==parsed.code : !e.key || e.key!==formatKey(parsed.code)) return false
    const state = {Ctrl:e.ctrlKey,Alt:e.altKey,Shift:e.shiftKey,Meta:e.metaKey}
    const want = new Set(parsed.mods)
    const flexible = want.has('Mod')
    if (flexible) want.delete('Mod')
    const aliases = flexible ? [mod,mod==='Meta'?'Ctrl':'Meta'] : []
    for (const name of modifierNames) {
      const required = want.has(name)
      const allowed = required || aliases.includes(name)
      if (required && !state[name]) return false
      if (!allowed && state[name]) return false
    }
    return !flexible || aliases.some(name=>state[name])
  }

  // Browser- and OS-level shortcuts that cannot be reliably intercepted by a page.
  const reservedMap = new Map([
    ['Mod+KeyW','关闭标签页'],
    ['Mod+KeyT','新建标签页'],
    ['Mod+KeyN','新建窗口'],
    ['Mod+Shift+KeyN','新建无痕窗口'],
    ['Mod+Shift+KeyT','重新打开关闭的标签页'],
    ['Mod+KeyR','重新加载页面'],
    ['Mod+Shift+KeyR','强制重新加载'],
    ['Mod+KeyL','定位到地址栏'],
    ['Mod+KeyD','收藏当前标签页'],
    ['Mod+KeyP','打印'],
    ['Mod+KeyS','另存为'],
    ['Mod+KeyF','查找'],
    ['Mod+KeyA','全选'],
    ['Mod+KeyC','复制'],
    ['Mod+KeyV','粘贴'],
    ['Mod+KeyX','剪切'],
    ['Mod+KeyZ','撤销'],
    ['Mod+Shift+KeyZ','重做'],
    ['Mod+Tab','切换下一个标签页'],
    ['Mod+Shift+Tab','切换上一个标签页'],
    ['Mod+Shift+KeyI','打开开发者工具'],
    ['Mod+Shift+KeyJ','打开控制台'],
    ['Mod+Shift+KeyC','打开审查元素'],
    ['Mod+Shift+Delete','清除浏览数据'],
    ['Mod+KeyO','打开文件'],
    ['Mod+KeyU','查看网页源代码'],
    ['Mod+Equal','放大页面'],
    ['Mod+Minus','缩小页面'],
    ['Mod+Digit0','重置缩放'],
    ['Mod+Space','切换输入法'],
    ['Alt+ArrowLeft','后退'],
    ['Alt+ArrowRight','前进'],
    ['Alt+Home','打开主页'],
    ['Alt+F4','关闭窗口'],
    ['Alt+Tab','切换窗口'],
    ['F5','重新加载页面'],
    ['F11','切换全屏'],
    ['F12','打开开发者工具'],
    ['Meta+KeyQ','退出浏览器'],
    ['Meta+Shift+Key3','截屏'],
    ['Meta+Shift+Key4','区域截屏']
  ].map(([combo,label])=>[resolveShortcut(combo),label]))

  function detectConflict(key,combo) {
    const parsed = parseShortcut(combo)
    if (!parsed) return '快捷键格式无效，请重新按键。'
    if (!parsed.mods.size && !singleKeyAllowed.has(parsed.code)) {
      return '请至少搭配 Ctrl、Alt、Shift 或 ⌘ 修饰键，避免与正常输入冲突。'
    }
    const resolved = resolveShortcut(combo)
    const reserved = reservedMap.get(resolved)
    if (reserved) return '与浏览器功能「'+reserved+'」冲突，浏览器会优先拦截。'
    for (const option of shortcutOptions) {
      if (option.key===key) continue
      if (resolveShortcut(values[option.key])===resolved) {
        return '与「'+option.label+'」冲突，请更换组合。'
      }
    }
    return ''
  }

  function receive(key,value) {
    observed.add(key)
    const option = optionByKey.get(key)
    if (!option) return
    if (option.type==='shortcut') {
      const parsed = parseShortcut(value)
      values[key] = parsed ? parsed.canonical : option.defaultValue
    } else {
      values[key] = typeof value==='boolean' ? value : option.defaultValue
    }
    listeners.forEach(listener=>listener(values))
  }

  const ready = Promise.resolve().then(async()=>{
    const stored = storage ? await storage.get(keys) : Object.fromEntries(keys.map(key=>{
      const raw = localStorage.getItem('clipmark:'+key)
      return [key,raw===null ? undefined : optionByKey.get(key).type==='shortcut' ? raw : raw==='true']
    }))
    keys.forEach(key=>{
      if (!observed.has(key)) receive(key,stored[key])
    })
    let resolvedConflicts = false
    for (const option of shortcutOptions) {
      if (detectConflict(option.key,values[option.key])) {
        receive(option.key,option.defaultValue)
        resolvedConflicts = true
        if (storage) await storage.set({[option.key]:option.defaultValue})
        else localStorage.setItem('clipmark:'+option.key,option.defaultValue)
      }
    }
    return resolvedConflicts
  }).then(conflicts=>({loaded:true,conflicts}),()=>({loaded:false,conflicts:false}))

  if (storage) {
    chrome.storage.onChanged.addListener((changes,area)=>{
      if (area!=='local') return
      keys.forEach(key=>{
        if (Object.hasOwn(changes,key)) receive(key,changes[key].newValue)
      })
    })
  } else {
    window.addEventListener('storage',event=>{
      for (const key of keys) {
        if (event.key==='clipmark:'+key) {
          receive(key,event.newValue===null ? undefined : optionByKey.get(key).type==='shortcut'
            ? event.newValue : event.newValue==='true')
        }
      }
    })
  }

  function subscribe(listener) {
    listeners.add(listener)
    listener(values)
  }

  function mount(container,shortcutsContainer) {
    const status = document.createElement('p')
    status.className = 'settings-status'
    status.setAttribute('role','status')
    let displayContainer = container
    if (!shortcutsContainer) {
      displayContainer = document.createElement('div')
      const heading = document.createElement('h3')
      heading.className = 'settings-subheading'
      heading.textContent = '快捷键'
      const note = document.createElement('small')
      note.className = 'settings-note'
      note.textContent = '点击快捷键后按下组合键，自动检测与其他快捷键及浏览器功能的冲突。'
      shortcutsContainer = document.createElement('div')
      container.append(displayContainer,heading,note,shortcutsContainer)
    }
    const shortcutInputs = new Map()
    const keycapEls = new Map()
    const conflictRows = new Set()
    let capture = null

    function drawKeycaps(key) {
      const caps = keycapEls.get(key)
      if (!caps) return
      caps.replaceChildren(...shortcutKeys(values[key]).map(label=>{
        const kbd = document.createElement('kbd')
        kbd.textContent = label
        return kbd
      }))
    }

    function refreshShortcuts() {
      for (const option of shortcutOptions) {
        const input = shortcutInputs.get(option.key)
        if (!input || input===capture?.input) continue
        input.value = formatShortcut(values[option.key])
        drawKeycaps(option.key)
        const reset = input.closest('.shortcut-row')?.querySelector('.shortcut-reset')
        reset.disabled = values[option.key]===option.defaultValue
      }
      for (const key of conflictRows) {
        const input = shortcutInputs.get(key)
        if (input && input!==capture?.input) {
          input.closest('.setting').classList.remove('is-conflict')
          input.removeAttribute('aria-invalid')
          input.closest('.shortcut-actions').querySelector('.shortcut-message').textContent = ''
        }
      }
      conflictRows.clear()
    }

    function stopCapture() {
      if (!capture) return
      const {key,input,message} = capture
      capture = null
      input.classList.remove('capturing')
      keycapEls.get(key).hidden = false
      message.textContent = ''
      input.value = formatShortcut(values[key])
      refreshShortcuts()
    }

    async function save(option,value) {
      try {
        if (storage) await storage.set({[option.key]:value})
        else {
          localStorage.setItem('clipmark:'+option.key,
            option.type==='shortcut' ? value : String(value))
          receive(option.key,value)
        }
        status.textContent = '设置已保存'
        return true
      } catch {
        status.textContent = '无法保存设置，请重试。'
        return false
      }
    }

    for (const option of options) {
      if (option.extensionOnly && !extension) continue
      const target = option.type==='shortcut' ? shortcutsContainer : displayContainer
      const row = document.createElement('label')
      row.className = 'setting'
      const control = document.createElement('input')
      control.type = option.type==='shortcut' ? 'text' : 'checkbox'
      control.disabled = true
      const text = document.createElement('span')
      const title = document.createElement('span')
      title.id = option.key+'-label'
      title.textContent = option.label
      const description = document.createElement('small')
      description.id = option.key
      description.textContent = option.description
      control.setAttribute('aria-labelledby',title.id)
      control.setAttribute('aria-describedby',description.id)
      text.append(title,description)
      row.append(control,text)

      if (option.type==='shortcut') {
        row.classList.add('shortcut-setting')
        control.readOnly = true
        control.dataset.shortcutKey = option.key
        control.classList.add('shortcut-input')
        control.spellcheck = false
        control.autocomplete = 'off'
        const actions = document.createElement('span')
        actions.className = 'shortcut-actions'
        const reset = document.createElement('button')
        reset.type = 'button'
        reset.className = 'shortcut-reset'
        reset.textContent = '恢复默认'
        reset.title = '恢复默认快捷键：'+formatShortcut(option.defaultValue)
        reset.disabled = true
        const message = document.createElement('small')
        message.className = 'shortcut-message'
        message.id = option.key+'-message'
        message.setAttribute('aria-live','polite')
        control.setAttribute('aria-describedby',description.id+' '+message.id)
        const keycaps = document.createElement('span')
        keycaps.className = 'shortcut-keys'
        keycaps.setAttribute('aria-hidden','true')
        const keycapWrap = document.createElement('span')
        keycapWrap.className = 'shortcut-keycap'
        keycapWrap.append(control,keycaps)
        keycapEls.set(option.key,keycaps)
        drawKeycaps(option.key)
        const rowActions = document.createElement('span')
        rowActions.className = 'shortcut-row'
        rowActions.append(keycapWrap,reset)
        actions.append(rowActions,message)
        row.append(actions)
        shortcutInputs.set(option.key,control)
        subscribe(settings=>{
          if (capture?.input===control) return
          control.value = formatShortcut(settings[option.key])
          drawKeycaps(option.key)
          reset.disabled = settings[option.key]===option.defaultValue
        })
        control.onfocus = ()=>{
          stopCapture()
          capture = {key:option.key,input:control,message}
          control.classList.add('capturing')
          keycaps.hidden = true
          message.textContent = '请按下组合键，点击外部取消。'
          control.value = '录制中…'
        }
        control.onblur = ()=>{
          if (capture?.input===control) stopCapture()
        }
        control.onkeydown = async e=>{
          if (capture?.input!==control) return
          e.preventDefault()
          e.stopPropagation()
          if (modifierCodes.has(e.code)) {
            message.textContent = '请继续按下非修饰键…'
            return
          }
          const combo = eventShortcut(e)
          const conflict = detectConflict(option.key,combo)
          if (conflict) {
            message.textContent = conflict
            control.classList.add('is-conflict')
            control.setAttribute('aria-invalid','true')
            const other = shortcutOptions.find(other=>other.key!==option.key
              && resolveShortcut(values[other.key])===resolveShortcut(combo))
            const otherInput = other && shortcutInputs.get(other.key)
            if (otherInput) {
              otherInput.closest('.setting').classList.add('is-conflict')
              otherInput.setAttribute('aria-invalid','true')
              otherInput.closest('.shortcut-actions').querySelector('.shortcut-message').textContent
                = '与「'+option.label+'」冲突。'
              conflictRows.add(other.key)
            }
            conflictRows.add(option.key)
            return
          }
          const ok = await save(option,combo)
          if (ok) stopCapture()
          else message.textContent = '无法保存设置，请重试。'
        }
        reset.onclick = async()=>{
          const ok = await save(option,option.defaultValue)
          if (ok) {
            stopCapture()
            refreshShortcuts()
          }
        }
      } else {
        subscribe(settings=>{control.checked = settings[option.key]})
      }

      target.append(row)
      ready.then(({loaded,conflicts})=>{
        control.disabled = false
        if (!loaded) status.textContent = '无法读取设置，已使用默认值。'
        else if (conflicts) status.textContent = '检测到快捷键冲突，已恢复默认设置。'
        if (option.type==='shortcut') refreshShortcuts()
      })
      if (option.type!=='shortcut') {
        const checkbox = control
        checkbox.onchange = async()=>{
          const value = checkbox.checked
          checkbox.disabled = true
          const ok = await save(option,value)
          if (!ok) checkbox.checked = values[option.key]
          checkbox.disabled = false
        }
      }
    }
    container.append(status)
    subscribe(refreshShortcuts)
    return {detectConflict,formatShortcut}
  }

  globalThis.__clipMarkSettings = {
    extension,subscribe,mount,formatShortcut,matchesShortcut,detectConflict,resolveShortcut
  }
})()
