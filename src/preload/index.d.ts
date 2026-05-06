import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      getStocks: () => Promise<any[]>
      saveStocks: (stocks: any[]) => Promise<boolean>
      fetchEarningsDate: (code: string) => Promise<{ code: string; name: string; earningsDate: string }>
      saveConfig: (config: any) => Promise<boolean>
      getConfig: () => Promise<any>
      updateJpxData: () => Promise<boolean>
    }
  }
}
