const tabOperations = new Map()
const pageWrites = new Map()

function enqueue(operations,key,operation) {
  const previous = operations.get(key) || Promise.resolve()
  const next = previous.catch(()=>{}).then(operation)
  operations.set(key,next)
  const release = ()=>{
    if (operations.get(key)===next) operations.delete(key)
  }
  next.then(release,release)
  return next
}

function inject(tabId) {
  return chrome.scripting.executeScript({target:{tabId},files:['settings.js','pins.js']})
}

function toggle(tab) {
  const tabId = tab.id
  return enqueue(tabOperations,tabId,async()=>{
    const key = 'enabled:'+tabId
    try {
      const [{result}] = await chrome.scripting.executeScript({
        target:{tabId},func:()=>globalThis.__clipMarkToggleV1?.() ?? null
      })
      if (result===null) await inject(tabId)
      if (result===false || !tab.url) await chrome.storage.session.remove(key)
      else await chrome.storage.session.set({[key]:new URL(tab.url).origin})
      await chrome.action.setBadgeText({tabId, text: ''})
      await chrome.action.setTitle({tabId, title: '显示或隐藏 ClipMark'})
    } catch {
      await chrome.action.setBadgeText({tabId, text: '!'})
      await chrome.action.setTitle({tabId, title: '无法标注，请在允许扩展运行的普通网页重试'})
    }
  })
}
chrome.action.onClicked.addListener(toggle)

chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{
  if (change.status!=='complete') return
  enqueue(tabOperations,tabId,async()=>{
    const key = 'enabled:'+tabId
    const enabledOrigin = (await chrome.storage.session.get(key))[key]
    if (!enabledOrigin) return
    if (!tab.url || new URL(tab.url).origin!==enabledOrigin) {
      await chrome.storage.session.remove(key)
      return
    }
    await inject(tabId)
  }).catch(()=>{})
})

chrome.tabs.onRemoved.addListener(tabId=>{
  enqueue(tabOperations,tabId,()=>chrome.storage.session.remove('enabled:'+tabId)).catch(()=>{})
})

chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if (!sender.tab) return
  if (message?.type==='clipmark:open-settings') {
    chrome.runtime.openOptionsPage().then(()=>respond({ok:true}),()=>respond({ok:false}))
    return true
  }
  if (message?.type!=='clipmark:annotations') return
  const {url,id,record,clearPage} = message
  const key = 'annotations:'+url
  enqueue(pageWrites,key,async()=>{
    if (clearPage) {
      await chrome.storage.local.remove(key)
      return
    }
    const records = (await chrome.storage.local.get(key))[key] || []
    if (!id) return records
    const index = records.findIndex(item=>item.id===id)
    if (index<0 && record) records.push(record)
    else if (index>=0 && record) records[index] = record
    else if (index>=0) records.splice(index,1)
    if (records.length) await chrome.storage.local.set({[key]:records})
    else await chrome.storage.local.remove(key)
  }).then(records=>respond({ok:true,records}),()=>respond({ok:false}))
  return true
})
