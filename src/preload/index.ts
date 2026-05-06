import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  getStocks: () => ipcRenderer.invoke('get-stocks'),
  saveStocks: (stocks: any[]) => ipcRenderer.invoke('save-stocks', stocks),
  fetchEarningsDate: (code: string) => ipcRenderer.invoke('fetch-earnings-date', code),
  saveConfig: (config: any) => ipcRenderer.invoke('save-config', config),
  getConfig: () => ipcRenderer.invoke('get-config'),
  updateJpxData: () => ipcRenderer.invoke('update-jpx-data'),
  getAllJpxData: () => ipcRenderer.invoke('get-all-jpx-data')
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in d.ts)
  window.electron = electronAPI
  // @ts-ignore
  window.api = api
}
