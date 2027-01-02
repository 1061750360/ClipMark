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
  return chrome.scripting.executeScript({target:{tabId},files:['settings.js','core.js','pins.js']})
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
  if (message?.type==='clipmark:screenshot') {
    chrome.tabs.captureVisibleTab(sender.tab.windowId,{format:'jpeg',quality:80})
      .then(dataUrl=>respond({ok:true,dataUrl}),()=>respond({ok:false}))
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

chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if (!sender.tab) return
  if (message?.type!=='clipmark:history') return
  const {url,action,items,batchId,itemId} = message
  const key = 'annotations:'+url
  const historyKey = 'history:'+url
  enqueue(pageWrites,key,async()=>{
    if (action==='get') return (await chrome.storage.local.get(historyKey))[historyKey] || []
    if (action==='archive') {
      const batches = (await chrome.storage.local.get(historyKey))[historyKey] || []
      batches.unshift({id:crypto.randomUUID(),time:new Date().toISOString(),items})
      await chrome.storage.local.set({[historyKey]:batches})
      await chrome.storage.local.remove(key)
      return batches
    }
    const batches = (await chrome.storage.local.get(historyKey))[historyKey] || []
    const batch = batches.find(entry=>entry.id===batchId)
    if (!batch) return batches
    let records = null
    if (action==='remove') {
      batches.splice(batches.indexOf(batch),1)
    } else if (action==='restore') {
      records = (await chrome.storage.local.get(key))[key] || []
      const ids = new Set(records.map(record=>record.id))
      records.push(...batch.items.filter(item=>!ids.has(item.id)))
      batches.splice(batches.indexOf(batch),1)
    } else if (action==='restoreItem') {
      const index = batch.items.findIndex(item=>item.id===itemId)
      if (index>=0) {
        const [item] = batch.items.splice(index,1)
        records = (await chrome.storage.local.get(key))[key] || []
        const existing = records.findIndex(record=>record.id===item.id)
        if (existing<0) records.push(item)
        else records[existing] = item
      }
    }
    if (records) {
      if (records.length) await chrome.storage.local.set({[key]:records})
      else await chrome.storage.local.remove(key)
    }
    if (!batch.items.length && batches.includes(batch)) batches.splice(batches.indexOf(batch),1)
    if (batches.length) await chrome.storage.local.set({[historyKey]:batches})
    else await chrome.storage.local.remove(historyKey)
    return batches
  }).then(batches=>respond({ok:true,batches}),()=>respond({ok:false}))
  return true
})
