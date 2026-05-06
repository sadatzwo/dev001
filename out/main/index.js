"use strict";
const require$$0 = require("electron");
const path = require("path");
const axios = require("axios");
const fs = require("fs");
const xlsx = require("xlsx");
var dist = {};
Object.defineProperty(dist, "__esModule", { value: true });
var electron = require$$0;
const is = {
  dev: !electron.app.isPackaged
};
const platform = {
  isWindows: process.platform === "win32",
  isMacOS: process.platform === "darwin",
  isLinux: process.platform === "linux"
};
const electronApp = {
  setAppUserModelId(id) {
    if (platform.isWindows)
      electron.app.setAppUserModelId(is.dev ? process.execPath : id);
  },
  setAutoLaunch(auto) {
    if (platform.isLinux)
      return false;
    const isOpenAtLogin = () => {
      return electron.app.getLoginItemSettings().openAtLogin;
    };
    if (isOpenAtLogin() !== auto) {
      electron.app.setLoginItemSettings({
        openAtLogin: auto,
        path: process.execPath
      });
      return isOpenAtLogin() === auto;
    } else {
      return true;
    }
  },
  skipProxy() {
    return electron.session.defaultSession.setProxy({ mode: "direct" });
  }
};
let listeners = [];
let handlers = [];
const ipcHelper = {
  handle(channel, listener) {
    handlers.push(channel);
    electron.ipcMain.handle(channel, listener);
  },
  on(channel, listener) {
    listeners.push(channel);
    electron.ipcMain.on(channel, listener);
    return this;
  },
  removeAllListeners() {
    listeners.forEach((c) => electron.ipcMain.removeAllListeners(c));
    listeners = [];
    return this;
  },
  removeAllHandlers() {
    handlers.forEach((c) => electron.ipcMain.removeHandler(c));
    handlers = [];
  },
  removeListeners(channels) {
    channels.forEach((c) => electron.ipcMain.removeAllListeners(c));
    return this;
  },
  removeHandlers(channels) {
    channels.forEach((c) => electron.ipcMain.removeHandler(c));
  }
};
const optimizer = {
  watchWindowShortcuts(window, shortcutOptions) {
    if (!window)
      return;
    const { webContents } = window;
    const { escToCloseWindow = false, zoom = false } = shortcutOptions || {};
    webContents.on("before-input-event", (event, input) => {
      if (input.type === "keyDown") {
        if (!is.dev) {
          if (input.key === "r" && (input.control || input.meta))
            event.preventDefault();
        } else {
          if (input.code === "F12") {
            if (webContents.isDevToolsOpened()) {
              webContents.closeDevTools();
            } else {
              webContents.openDevTools({ mode: "undocked" });
              console.log("Open dev tool...");
            }
          }
        }
        if (escToCloseWindow) {
          if (input.code === "Escape" && input.key !== "Process") {
            window.close();
            event.preventDefault();
          }
        }
        if (!zoom) {
          if (input.code === "Minus" && (input.control || input.meta))
            event.preventDefault();
          if (input.code === "Equal" && input.shift && (input.control || input.meta))
            event.preventDefault();
        }
      }
    });
  },
  registerFramelessWindowIpc() {
    electron.ipcMain.on("win:invoke", (event, action) => {
      const win = electron.BrowserWindow.fromWebContents(event.sender);
      if (win) {
        if (action === "show") {
          win.show();
        } else if (action === "showInactive") {
          win.showInactive();
        } else if (action === "min") {
          win.minimize();
        } else if (action === "max") {
          const isMaximized = win.isMaximized();
          if (isMaximized) {
            win.unmaximize();
          } else {
            win.maximize();
          }
        } else if (action === "close") {
          win.close();
        }
      }
    });
  }
};
var electronApp_1 = dist.electronApp = electronApp;
dist.ipcHelper = ipcHelper;
var is_1 = dist.is = is;
var optimizer_1 = dist.optimizer = optimizer;
dist.platform = platform;
const STOCKS_FILE = path.join(require$$0.app.getPath("userData"), "stocks.json");
const CONFIG_FILE = path.join(require$$0.app.getPath("userData"), "config.json");
const JPX_DATA_FILE = path.join(require$$0.app.getPath("userData"), "jpx_earnings.json");
function createWindow() {
  const mainWindow = new require$$0.BrowserWindow({
    width: 1e3,
    height: 700,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: "hiddenInset",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: false
    }
  });
  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });
  mainWindow.webContents.setWindowOpenHandler((details) => {
    require$$0.shell.openExternal(details.url);
    return { action: "deny" };
  });
  if (is_1.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}
function formatExcelDate(serial) {
  if (typeof serial !== "number")
    return String(serial || "未定");
  const utc_days = Math.floor(serial - 25569);
  const utc_value = utc_days * 86400;
  const date_info = new Date(utc_value * 1e3);
  const fractional_day = serial - Math.floor(serial) + 1e-7;
  let total_seconds = Math.floor(86400 * fractional_day);
  const seconds = total_seconds % 60;
  total_seconds -= seconds;
  const hours = Math.floor(total_seconds / (60 * 60));
  const minutes = Math.floor(total_seconds / 60) % 60;
  const d = new Date(date_info.getFullYear(), date_info.getMonth(), date_info.getDate(), hours, minutes, seconds);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
require$$0.app.whenReady().then(() => {
  electronApp_1.setAppUserModelId("com.electron");
  require$$0.app.on("browser-window-created", (_, window) => {
    optimizer_1.watchWindowShortcuts(window);
  });
  require$$0.ipcMain.handle("get-stocks", async () => {
    if (fs.existsSync(STOCKS_FILE)) {
      const data = fs.readFileSync(STOCKS_FILE, "utf-8");
      return JSON.parse(data);
    }
    return [];
  });
  require$$0.ipcMain.handle("save-stocks", async (_, stocks) => {
    fs.writeFileSync(STOCKS_FILE, JSON.stringify(stocks, null, 2));
    return true;
  });
  require$$0.ipcMain.handle("save-config", async (_, config) => {
    try {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
      return true;
    } catch (e) {
      console.error("Failed to save config:", e);
      return false;
    }
  });
  require$$0.ipcMain.handle("get-config", async () => {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const data = fs.readFileSync(CONFIG_FILE, "utf-8");
        return JSON.parse(data);
      }
    } catch (e) {
      console.error("Failed to read config:", e);
    }
    return null;
  });
  require$$0.ipcMain.handle("update-jpx-data", async () => {
    try {
      console.log("Fetching JPX Data...");
      const jpxData = {};
      console.log("Fetching Master List...");
      const masterPageRes = await axios.get("https://www.jpx.co.jp/markets/statistics-equities/misc/01.html");
      const htmlMaster = masterPageRes.data;
      let masterLink = "";
      const linkRegex = /href="([^"]+\.xlsx?)"/g;
      let match;
      while ((match = linkRegex.exec(htmlMaster)) !== null) {
        masterLink = match[1];
      }
      if (masterLink) {
        if (!masterLink.startsWith("http"))
          masterLink = "https://www.jpx.co.jp" + masterLink;
        const masterRes = await axios.get(masterLink, { responseType: "arraybuffer" });
        const wb = xlsx.read(masterRes.data, { type: "buffer" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = xlsx.utils.sheet_to_json(ws);
        for (const row of data) {
          let code = row["コード"] || row["Code"] || Object.values(row)[1];
          let name = row["銘柄名"] || row["Name"] || Object.values(row)[2];
          if (code && name) {
            code = String(code).trim();
            if (code.length === 5) {
              const shortCode = code.slice(0, 4);
              if (!jpxData[shortCode]) {
                jpxData[shortCode] = { name: String(name).trim(), date: "未定" };
              }
            } else {
              jpxData[code] = { name: String(name).trim(), date: "未定" };
            }
          }
        }
      }
      console.log("Fetching Earnings Schedule...");
      const schedulePageRes = await axios.get("https://www.jpx.co.jp/listing/event-schedules/financial-announcement/index.html");
      const htmlSched = schedulePageRes.data;
      const scheduleLinks = [];
      linkRegex.lastIndex = 0;
      while ((match = linkRegex.exec(htmlSched)) !== null) {
        const href = match[1];
        if (!href.startsWith("http")) {
          scheduleLinks.push("https://www.jpx.co.jp" + href);
        } else {
          scheduleLinks.push(href);
        }
      }
      for (const link of scheduleLinks) {
        try {
          const schedRes = await axios.get(link, { responseType: "arraybuffer" });
          const wb = xlsx.read(schedRes.data, { type: "buffer" });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const data = xlsx.utils.sheet_to_json(ws);
          for (const row of data) {
            let code = row["コード"] || row["__EMPTY"];
            let date = row["決算発表予定日"] || row["３月に四半期末又は期末を迎えた決算発表予定会社の一覧"] || Object.values(row)[0];
            if (code && date && !isNaN(Number(code))) {
              code = String(code).trim();
              if (code.length === 5)
                code = code.slice(0, 4);
              if (jpxData[code]) {
                jpxData[code].date = formatExcelDate(date);
              } else {
                jpxData[code] = { name: row["会社名"] || row["__EMPTY_1"] || "Unknown", date: formatExcelDate(date) };
              }
            }
          }
        } catch (e) {
          console.error("Failed to parse schedule file:", link, e);
        }
      }
      fs.writeFileSync(JPX_DATA_FILE, JSON.stringify(jpxData, null, 2));
      console.log("JPX Data updated successfully.");
      return true;
    } catch (e) {
      console.error("Failed to update JPX data:", e);
      return false;
    }
  });
  require$$0.ipcMain.handle("get-all-jpx-data", async () => {
    try {
      if (fs.existsSync(JPX_DATA_FILE)) {
        return JSON.parse(fs.readFileSync(JPX_DATA_FILE, "utf-8"));
      }
    } catch (e) {
      console.error("Failed to read all JPX data:", e);
    }
    return {};
  });
  require$$0.ipcMain.handle("fetch-earnings-date", async (_, code) => {
    try {
      if (!fs.existsSync(JPX_DATA_FILE)) {
        return { code, name: "データ未取得", earningsDate: "更新ボタンを押してください" };
      }
      const jpxData = JSON.parse(fs.readFileSync(JPX_DATA_FILE, "utf-8"));
      const shortCode = code.length === 5 ? code.slice(0, 4) : code;
      const info = jpxData[shortCode];
      if (info) {
        return { code: shortCode, name: info.name, earningsDate: info.date };
      } else {
        return { code: shortCode, name: "名称不明", earningsDate: "未定" };
      }
    } catch (error) {
      console.error(`Error reading JPX data for ${code}:`, error);
      return { code, name: "Error", earningsDate: "取得失敗" };
    }
  });
  createWindow();
  require$$0.app.on("activate", function() {
    if (require$$0.BrowserWindow.getAllWindows().length === 0)
      createWindow();
  });
});
require$$0.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    require$$0.app.quit();
  }
});
