// ClipMark 本地宿主适配器：localStorage 存储，供演示页与未来的 npm 内嵌模式复用。
// 与扩展一样不发任何网络请求；数据按页面 URL 存在宿主页面的 localStorage 中。
(() => {
  function newId() {
    return Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('')
  }
  function annotations(url,id,record,clearPage) {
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
  function history(url,payload) {
    const key = 'clipmark:history:'+url
    const recordsKey = 'clipmark:annotations:'+url
    const write = batches=>{
      if (batches.length) localStorage.setItem(key,JSON.stringify(batches))
      else localStorage.removeItem(key)
    }
    let batches = JSON.parse(localStorage.getItem(key) || '[]')
    const action = payload.action
    if (action==='get') return batches
    let records = null
    if (action==='archive') {
      batches.unshift({id:newId(),time:new Date().toISOString(),items:payload.items})
      localStorage.removeItem(recordsKey)
      write(batches)
      return batches
    }
    const batch = batches.find(entry=>entry.id===payload.batchId)
    if (!batch) return batches
    if (action==='remove') {
      batches.splice(batches.indexOf(batch),1)
    } else if (action==='restore') {
      records = JSON.parse(localStorage.getItem(recordsKey) || '[]')
      const ids = new Set(records.map(record=>record.id))
      records.push(...batch.items.filter(item=>!ids.has(item.id)))
      batches.splice(batches.indexOf(batch),1)
    } else if (action==='restoreItem') {
      const index = batch.items.findIndex(item=>item.id===payload.itemId)
      if (index>=0) {
        const [item] = batch.items.splice(index,1)
        records = JSON.parse(localStorage.getItem(recordsKey) || '[]')
        const existing = records.findIndex(record=>record.id===item.id)
        if (existing<0) records.push(item)
        else records[existing] = item
      }
    }
    if (records) {
      if (records.length) localStorage.setItem(recordsKey,JSON.stringify(records))
      else localStorage.removeItem(recordsKey)
    }
    if (!batch.items.length && batches.includes(batch)) batches.splice(batches.indexOf(batch),1)
    write(batches)
    return batches
  }
  globalThis.ClipMarkCore?.({annotations,history})
})()
