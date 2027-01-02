// ClipMark 扩展宿主适配器：通过 service worker 转发存储与历史操作（数据留在浏览器本地），然后启动共享 core。
(() => {
  const annotations = (url,id,record,clearPage) =>
    chrome.runtime.sendMessage({type:'clipmark:annotations',url,id,record,clearPage}).then(result=>{
      if (!result?.ok) throw new Error('ClipMark storage request failed')
      return result.records
    })
  const history = (url,payload) =>
    chrome.runtime.sendMessage({type:'clipmark:history',url,...payload}).then(result=>{
      if (!result?.ok) throw new Error('ClipMark history request failed')
      return result.batches
    })
  const openSettings = () =>
    chrome.runtime.sendMessage({type:'clipmark:open-settings'}).then(response=>{
      if (!response?.ok) throw new Error('Cannot open ClipMark settings')
    })
  const screenshot = rect =>
    chrome.runtime.sendMessage({type:'clipmark:screenshot',rect}).then(result=>{
      if (!result?.ok || !result.dataUrl) throw new Error('ClipMark screenshot failed')
      return result.dataUrl
    })
  globalThis.ClipMarkCore?.({annotations,history,openSettings,screenshot})
})()
