const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const os = require('os')
const WebSocket = require('ws')

const isDev = !app.isPackaged
const WS_PORT = 4444

let wss = null      // WebSocket server (when hosting)
let wsClient = null // WebSocket client (when joining)
let mainWin = null

// ── Get local IP ──────────────────────────────────────────────────────────────
function getLocalIP() {
  const nets = os.networkInterfaces()
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) return net.address
    }
  }
  return '127.0.0.1'
}

// ── Broadcast to all connected WS clients ─────────────────────────────────────
function broadcast(data, excludeWs) {
  if (!wss) return
  const msg = JSON.stringify(data)
  wss.clients.forEach(client => {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      client.send(msg)
    }
  })
}

// ── IPC: Start hosting ────────────────────────────────────────────────────────
ipcMain.handle('lan-host', () => {
  // Close any existing server
  if (wss) { wss.close(); wss = null }
  if (wsClient) { wsClient.close(); wsClient = null }

  wss = new WebSocket.Server({ port: WS_PORT, host: '0.0.0.0' })

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw)
        // Relay to renderer
        mainWin?.webContents.send('lan-msg', msg)
        // Broadcast to all other clients
        broadcast(msg, ws)
      } catch {}
    })
    ws.on('error', () => {})
  })

  wss.on('error', (err) => {
    mainWin?.webContents.send('lan-error', err.message)
  })

  return { ip: getLocalIP(), port: WS_PORT }
})

// ── IPC: Join as client ───────────────────────────────────────────────────────
ipcMain.handle('lan-join', (_, hostIP) => {
  if (wsClient) { wsClient.close(); wsClient = null }
  if (wss) { wss.close(); wss = null }

  return new Promise((resolve, reject) => {
    const url = `ws://${hostIP}:${WS_PORT}`
    const ws = new WebSocket(url)
    const timeout = setTimeout(() => {
      ws.close()
      reject(new Error('Connection timed out'))
    }, 5000)

    ws.on('open', () => {
      clearTimeout(timeout)
      wsClient = ws
      resolve({ ok: true })
    })
    ws.on('message', (raw) => {
      try { mainWin?.webContents.send('lan-msg', JSON.parse(raw)) } catch {}
    })
    ws.on('close', () => {
      wsClient = null
      mainWin?.webContents.send('lan-disconnected')
    })
    ws.on('error', (err) => {
      clearTimeout(timeout)
      reject(new Error(err.message))
    })
  })
})

// ── IPC: Send a message (from renderer) ──────────────────────────────────────
ipcMain.handle('lan-send', (_, data) => {
  const msg = JSON.stringify(data)
  if (wsClient?.readyState === WebSocket.OPEN) {
    wsClient.send(msg)
  } else if (wss) {
    broadcast(data)
  }
})

// ── IPC: Disconnect ───────────────────────────────────────────────────────────
ipcMain.handle('lan-disconnect', () => {
  if (wsClient) { wsClient.close(); wsClient = null }
  if (wss) { wss.close(); wss = null }
})

// ── IPC: Get status ───────────────────────────────────────────────────────────
ipcMain.handle('lan-status', () => ({
  hosting: !!wss,
  connected: wsClient?.readyState === WebSocket.OPEN,
  ip: getLocalIP(),
}))

// ── Create window ─────────────────────────────────────────────────────────────
function createWindow() {
  mainWin = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'Royal Flush Casino',
    backgroundColor: '#07050a',
    icon: path.join(__dirname, '../public/icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  })
  mainWin.setMenuBarVisibility(false)
  if (isDev) {
    mainWin.loadURL('http://localhost:5173')
  } else {
    mainWin.loadFile(path.join(__dirname, '../dist/index.html'))
  }
  mainWin.on('closed', () => {
    if (wss) wss.close()
    if (wsClient) wsClient.close()
    app.quit()
  })
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
