import React, { useState, useEffect } from 'react'
import { Plus, Trash2, Calendar, RefreshCcw, Search, EyeOff, Eye } from 'lucide-react'

interface Stock {
  code: string
  name: string
  earningsDate: string
}

declare global {
  interface Window {
    api: {
      getStocks: () => Promise<Stock[]>
      saveStocks: (stocks: Stock[]) => Promise<boolean>
      fetchEarningsDate: (code: string) => Promise<Stock>
      updateJpxData: () => Promise<boolean>
      getAllJpxData: () => Promise<Record<string, { name: string; date: string }>>
      saveConfig: (config: any) => Promise<boolean>
      getConfig: () => Promise<any>
    }
  }
}

function App() {
  const [stocks, setStocks] = useState<Stock[]>([])
  const [newCode, setNewCode] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isUpdatingJPX, setIsUpdatingJPX] = useState(false)
  const [filter, setFilter] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [hidePast, setHidePast] = useState(false)
  const [hideUndetermined, setHideUndetermined] = useState(false)
  
  const [jpxDataCache, setJpxDataCache] = useState<Record<string, { name: string; date: string }>>({})
  const [suggestions, setSuggestions] = useState<{code: string, name: string}[]>([])
  const [isFocused, setIsFocused] = useState(false)

  useEffect(() => {
    loadStocks()
    loadJpxData()
    loadFilterConfig()
  }, [])

  const loadFilterConfig = async () => {
    const config = await window.api.getConfig()
    if (config) {
      if (config.hidePast !== undefined) setHidePast(config.hidePast)
      if (config.hideUndetermined !== undefined) setHideUndetermined(config.hideUndetermined)
    }
  }

  const toggleHidePast = async () => {
    const next = !hidePast
    setHidePast(next)
    const config = await window.api.getConfig() || {}
    await window.api.saveConfig({ ...config, hidePast: next })
  }

  const toggleHideUndetermined = async () => {
    const next = !hideUndetermined
    setHideUndetermined(next)
    const config = await window.api.getConfig() || {}
    await window.api.saveConfig({ ...config, hideUndetermined: next })
  }

  const loadJpxData = async () => {
    const data = await window.api.getAllJpxData()
    setJpxDataCache(data)
  }

  const showStatus = (msg: string) => {
    setStatusMessage(msg)
    setTimeout(() => setStatusMessage(''), 3000)
  }

  const loadStocks = async () => {
    const savedStocks = await window.api.getStocks()
    setStocks(savedStocks)
  }



  const normalizeSearch = (str: string) => {
    return str.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xFEE0)).toLowerCase()
  }

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setNewCode(val)
    if (val.trim().length > 0) {
      const searchVal = normalizeSearch(val)
      const matches = Object.entries(jpxDataCache)
        .filter(([code, info]) => code.includes(searchVal) || normalizeSearch(info.name).includes(searchVal))
        .slice(0, 8)
        .map(([code, info]) => ({ code, name: info.name }))
      setSuggestions(matches)
    } else {
      setSuggestions([])
    }
  }

  const addStockByCode = async (codeToFetch: string) => {
    console.log('Adding stock:', codeToFetch)
    setIsLoading(true)
    try {
      const data = await window.api.fetchEarningsDate(codeToFetch)
      if (data.name === 'Error') {
        showStatus('銘柄情報の取得に失敗しました。設定を確認してください。')
      } else {
        const updatedStocks = [...stocks.filter(s => s.code !== codeToFetch), data]
        setStocks(updatedStocks)
        await window.api.saveStocks(updatedStocks)
        setNewCode('')
        setSuggestions([])
        showStatus('銘柄を追加しました')
      }
    } catch (error) {
      console.error('Add stock error:', error)
      showStatus('エラーが発生しました')
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCode.trim()) return
    
    if (Object.keys(jpxDataCache).length === 0) {
      showStatus('先に「JPXデータ更新」を実行してください。')
      return
    }

    const searchVal = normalizeSearch(newCode.trim())

    // 1. Exact match by code
    if (jpxDataCache[searchVal]) {
      return addStockByCode(searchVal)
    }

    // 2. Exact match by name
    const match = Object.entries(jpxDataCache).find(([_, info]) => normalizeSearch(info.name) === searchVal)
    if (match) {
      return addStockByCode(match[0])
    }

    // 3. Not found locally
    showStatus('該当する銘柄が見つかりません。正しいコードまたは銘柄名を入力してください。')
  }

  const handleDelete = async (code: string) => {
    const updatedStocks = stocks.filter(s => s.code !== code)
    setStocks(updatedStocks)
    await window.api.saveStocks(updatedStocks)
  }

  const handleUpdateJPX = async () => {
    setIsUpdatingJPX(true)
    showStatus('JPXデータを取得・更新中...')
    try {
      const success = await window.api.updateJpxData()
      if (success) {
        showStatus('JPXデータを更新しました')
        await loadJpxData() // Reload the cache!
        // Update current stock list with new JPX data
        await handleRefreshAll(true)
      } else {
        showStatus('JPXデータの取得に失敗しました')
      }
    } catch (err) {
      showStatus('エラーが発生しました')
    } finally {
      setIsUpdatingJPX(false)
    }
  }

  const handleRefreshAll = async (skipStatus = false) => {
    setIsLoading(true)
    if (!skipStatus) showStatus('表示中の銘柄を更新しています...')
    try {
      const updatedStocks = []
      for (const s of stocks) {
        const data = await window.api.fetchEarningsDate(s.code)
        updatedStocks.push(data)
      }
      setStocks(updatedStocks)
      await window.api.saveStocks(updatedStocks)
      if (!skipStatus) showStatus('更新完了')
    } catch (error) {
      alert('一部の銘柄の更新に失敗しました。')
    } finally {
      setIsLoading(false)
    }
  }

  const today = new Date().toISOString().slice(0, 10) // YYYY-MM-DD

  const filteredStocks = stocks.filter(s => {
    const searchFilter = normalizeSearch(filter)
    if (!(s.code.includes(searchFilter) || normalizeSearch(s.name).includes(searchFilter))) return false
    if (hideUndetermined && (s.earningsDate === '未定' || s.earningsDate === '名称不明')) return false
    if (hidePast && s.earningsDate !== '未定' && s.earningsDate !== '名称不明' && s.earningsDate < today) return false
    return true
  }).sort((a, b) => {
    if (a.earningsDate === '未定') return 1
    if (b.earningsDate === '未定') return -1
    return a.earningsDate.localeCompare(b.earningsDate)
  })

  return (
    <div className="app-container">
      <div className="sidebar">
        <div>
          <h2>銘柄管理</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '1.5rem' }}>
            コードまたは銘柄名を入力してください
          </p>
          
          <form onSubmit={handleAddStock} className="input-group">
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder="例: 7203 または トヨタ"
                value={newCode}
                onChange={handleCodeChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                style={{ width: '100%' }}
              />
              {isFocused && suggestions.length > 0 && (
                <div className="suggestions-dropdown">
                  {suggestions.map(s => (
                    <div 
                      key={s.code} 
                      className="suggestion-item" 
                      onMouseDown={(e) => {
                        e.preventDefault(); // Prevents input blur
                        setNewCode(s.name);
                        addStockByCode(s.code);
                      }}
                    >
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', width: '40px', display: 'inline-block' }}>{s.code}</span>
                      <span>{s.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button type="submit" disabled={isLoading}>
              {isLoading ? <RefreshCcw className="spin" size={18} /> : <Plus size={18} />}
              銘柄を追加
            </button>
          </form>
        </div>

        {statusMessage && (
          <div className="toast">
            {statusMessage}
          </div>
        )}

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <button 
            onClick={handleUpdateJPX}
            disabled={isUpdatingJPX}
            style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-color)' }}
          >
            <RefreshCcw size={18} className={isUpdatingJPX ? 'spin' : ''} />
            JPXデータ更新
          </button>
          <button 
            onClick={() => handleRefreshAll(false)} 
            disabled={isLoading}
            style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-color)' }}
          >
            <RefreshCcw size={18} className={isLoading ? 'spin' : ''} />
            全銘柄を更新
          </button>
        </div>
      </div>

      <div className="main-content">
        <>
            <div className="header">
              <h1>決算発表カレンダー</h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  className={`filter-toggle-btn ${hidePast ? 'active' : ''}`}
                  onClick={toggleHidePast}
                  title="決算発表日を過ぎた銘柄を隠す"
                >
                  {hidePast ? <EyeOff size={15} /> : <Eye size={15} />}
                  発表済みを隠す
                </button>
                <button
                  className={`filter-toggle-btn ${hideUndetermined ? 'active' : ''}`}
                  onClick={toggleHideUndetermined}
                  title="未定の銘柄を隠す"
                >
                  {hideUndetermined ? <EyeOff size={15} /> : <Eye size={15} />}
                  未定を隠す
                </button>
                <div style={{ position: 'relative' }}>
                  <Search 
                    size={18} 
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} 
                  />
                  <input 
                    type="text" 
                    placeholder="検索..." 
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    style={{ paddingLeft: '2.5rem', width: '200px' }}
                  />
                </div>
              </div>
            </div>

            <div className="stocks-grid">
              {filteredStocks.map((stock) => (
                <div key={stock.code} className="stock-card">
                  <button className="delete-btn" onClick={() => handleDelete(stock.code)}>
                    <Trash2 size={16} />
                  </button>
                  <div className="stock-header">
                    <div>
                      <div className="stock-code">{stock.code}</div>
                      <div className="stock-name">{stock.name}</div>
                    </div>
                    <Calendar size={20} color="var(--accent-color)" opacity={0.5} />
                  </div>
                  <div className="earnings-info">
                    <div className="label">次回決算発表予定日</div>
                    <div className="date">{stock.earningsDate}</div>
                  </div>
                </div>
              ))}
              {filteredStocks.length === 0 && !isLoading && (
                <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '4rem', color: 'var(--text-secondary)' }}>
                  登録されている銘柄はありません
                </div>
              )}
            </div>
          </>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  )
}

export default App
