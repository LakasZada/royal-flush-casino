const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('LAN', {
  host:       ()     => ipcRenderer.invoke('lan-host'),
  join:       (ip)   => ipcRenderer.invoke('lan-join', ip),
  send:       (data) => ipcRenderer.invoke('lan-send', data),
  disconnect: ()     => ipcRenderer.invoke('lan-disconnect'),
  status:     ()     => ipcRenderer.invoke('lan-status'),
  onMessage:  (fn)   => ipcRenderer.on('lan-msg', (_, d) => fn(d)),
  onDisconnect: (fn) => ipcRenderer.on('lan-disconnected', fn),
  onError:    (fn)   => ipcRenderer.on('lan-error', (_, e) => fn(e)),
  removeAllListeners: () => {
    ipcRenderer.removeAllListeners('lan-msg')
    ipcRenderer.removeAllListeners('lan-disconnected')
    ipcRenderer.removeAllListeners('lan-error')
  }
})
