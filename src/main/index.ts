import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import axios from 'axios'
import fs from 'fs'
import xlsx from 'xlsx'

const STOCKS_FILE = join(app.getPath('userData'), 'stocks.json')
const CONFIG_FILE = join(app.getPath('userData'), 'config.json')
const JPX_DATA_FILE = join(app.getPath('userData'), 'jpx_earnings.json')

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Convert Excel serial date to YYYY-MM-DD
function formatExcelDate(serial: any): string {
  if (typeof serial !== 'number') return String(serial || '未定')
  // Excel base date is Jan 1 1900, with a bug for leap year 1900
  const utc_days  = Math.floor(serial - 25569)
  const utc_value = utc_days * 86400
  const date_info = new Date(utc_value * 1000)
  const fractional_day = serial - Math.floor(serial) + 0.0000001
  let total_seconds = Math.floor(86400 * fractional_day)
  const seconds = total_seconds % 60
  total_seconds -= seconds
  const hours = Math.floor(total_seconds / (60 * 60))
  const minutes = Math.floor(total_seconds / 60) % 60
  const d = new Date(date_info.getFullYear(), date_info.getMonth(), date_info.getDate(), hours, minutes, seconds)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.electron')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC handlers
  ipcMain.handle('get-stocks', async () => {
    if (fs.existsSync(STOCKS_FILE)) {
      const data = fs.readFileSync(STOCKS_FILE, 'utf-8')
      return JSON.parse(data)
    }
    return []
  })

  ipcMain.handle('save-stocks', async (_, stocks) => {
    fs.writeFileSync(STOCKS_FILE, JSON.stringify(stocks, null, 2))
    return true
  })

  ipcMain.handle('save-config', async (_, config) => {
    try {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2))
      return true
    } catch (e) {
      console.error('Failed to save config:', e)
      return false
    }
  })

  ipcMain.handle('get-config', async () => {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const data = fs.readFileSync(CONFIG_FILE, 'utf-8')
        return JSON.parse(data)
      }
    } catch (e) {
      console.error('Failed to read config:', e)
    }
    return null
  })

  // Fetch JPX Master List and Earnings Schedule and save to local JSON
  ipcMain.handle('update-jpx-data', async () => {
    try {
      console.log('Fetching JPX Data...')
      const jpxData: Record<string, { name: string, date: string }> = {}

      // 1. Fetch Master List for Names
      console.log('Fetching Master List...')
      const masterPageRes = await axios.get('https://www.jpx.co.jp/markets/statistics-equities/misc/01.html')
      const htmlMaster = masterPageRes.data
      let masterLink = ''
      
      const linkRegex = /href="([^"]+\.xlsx?)"/g
      let match
      while ((match = linkRegex.exec(htmlMaster)) !== null) {
        masterLink = match[1]
      }

      if (masterLink) {
        if (!masterLink.startsWith('http')) masterLink = 'https://www.jpx.co.jp' + masterLink
        const masterRes = await axios.get(masterLink, { responseType: 'arraybuffer' })
        const wb = xlsx.read(masterRes.data, { type: 'buffer' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const data: any[] = xlsx.utils.sheet_to_json(ws)
        for (const row of data) {
          // Columns in master are often: "日付", "コード", "銘柄名", ...
          let code = row['コード'] || row['Code'] || Object.values(row)[1]
          let name = row['銘柄名'] || row['Name'] || Object.values(row)[2]
          if (code && name) {
            code = String(code).trim()
            if (code.length === 5) {
              const shortCode = code.slice(0, 4)
              // Only register if the 4-digit code doesn't already exist (avoid overwriting with bonds/preferred stock)
              if (!jpxData[shortCode]) {
                jpxData[shortCode] = { name: String(name).trim(), date: '未定' }
              }
            } else {
              jpxData[code] = { name: String(name).trim(), date: '未定' }
            }
          }
        }
      }

      // 2. Fetch Earnings Schedules
      console.log('Fetching Earnings Schedule...')
      const schedulePageRes = await axios.get('https://www.jpx.co.jp/listing/event-schedules/financial-announcement/index.html')
      const htmlSched = schedulePageRes.data
      const scheduleLinks: string[] = []
      
      // Reset regex index
      linkRegex.lastIndex = 0
      while ((match = linkRegex.exec(htmlSched)) !== null) {
        const href = match[1]
        if (!href.startsWith('http')) {
          scheduleLinks.push('https://www.jpx.co.jp' + href)
        } else {
          scheduleLinks.push(href)
        }
      }

      for (const link of scheduleLinks) {
        try {
          const schedRes = await axios.get(link, { responseType: 'arraybuffer' })
          const wb = xlsx.read(schedRes.data, { type: 'buffer' })
          const ws = wb.Sheets[wb.SheetNames[0]]
          const data: any[] = xlsx.utils.sheet_to_json(ws)
          
          for (const row of data) {
            // Find code and date
            // Values are often under keys like '__EMPTY', '__EMPTY_1' if headers are in row 2
            let code = row['コード'] || row['__EMPTY']
            let date = row['決算発表予定日'] || row['３月に四半期末又は期末を迎えた決算発表予定会社の一覧'] || Object.values(row)[0]
            
            if (code && date && !isNaN(Number(code))) {
              code = String(code).trim()
              if (code.length === 5) code = code.slice(0, 4)
              
              if (jpxData[code]) {
                jpxData[code].date = formatExcelDate(date)
              } else {
                jpxData[code] = { name: row['会社名'] || row['__EMPTY_1'] || 'Unknown', date: formatExcelDate(date) }
              }
            }
          }
        } catch (e) {
          console.error('Failed to parse schedule file:', link, e)
        }
      }

      fs.writeFileSync(JPX_DATA_FILE, JSON.stringify(jpxData, null, 2))
      console.log('JPX Data updated successfully.')
      return true
    } catch (e) {
      console.error('Failed to update JPX data:', e)
      return false
    }
  })

  ipcMain.handle('get-all-jpx-data', async () => {
    try {
      if (fs.existsSync(JPX_DATA_FILE)) {
        return JSON.parse(fs.readFileSync(JPX_DATA_FILE, 'utf-8'))
      }
    } catch (e) {
      console.error('Failed to read all JPX data:', e)
    }
    return {}
  })

  ipcMain.handle('fetch-earnings-date', async (_, code: string) => {
    try {
      if (!fs.existsSync(JPX_DATA_FILE)) {
        return { code, name: 'データ未取得', earningsDate: '更新ボタンを押してください' }
      }
      
      const jpxData = JSON.parse(fs.readFileSync(JPX_DATA_FILE, 'utf-8'))
      const shortCode = code.length === 5 ? code.slice(0, 4) : code
      
      const info = jpxData[shortCode]
      if (info) {
        return { code: shortCode, name: info.name, earningsDate: info.date }
      } else {
        return { code: shortCode, name: '名称不明', earningsDate: '未定' }
      }
    } catch (error: any) {
      console.error(`Error reading JPX data for ${code}:`, error)
      return { code, name: 'Error', earningsDate: '取得失敗' }
    }
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
