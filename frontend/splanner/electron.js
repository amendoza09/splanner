const { app, BrowserWindow, ipcMain, session } = require("electron");
const path = require("path");
const { createDisplay } = require("./display");

const NIGHTLY_RELOAD_HOUR = 3;
const CRASH_RELOAD_DELAY_MS = 2000;

app.commandLine.appendSwitch("enable-touch-events");
app.commandLine.appendSwitch("touch-events", "enabled");

const gotTheLock = app.requestSingleInstanceLock();
if(!gotTheLock) {
  app.quit();
}

// The website serves ads from the shared index.html; the desktop app never should.
function blockAds() {
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["*://pagead2.googlesyndication.com/*"] },
    (_details, callback) => callback({ cancel: true })
  );
}

function setupDisplay() {
  const display = createDisplay({
    stateFile: path.join(app.getPath("userData"), "display.json"),
    onChange: (state) => {
      // A crashed page can't receive this; it reads the state when it reloads.
      BrowserWindow.getAllWindows()
        .filter((win) => !win.webContents.isCrashed())
        .forEach((win) => win.webContents.send("display:changed", state));
    },
  });
  ipcMain.on("display:get", (event) => { event.returnValue = display.getState(); });
  ipcMain.on("display:set-brightness", (_event, percent) => display.setBrightness(percent));
  ipcMain.on("display:set-sleep-minutes", (_event, minutes) => display.setSleepMinutes(minutes));
  ipcMain.on("display:set-asleep", (_event, asleep) => display.setAsleep(asleep));
  app.on("will-quit", () => display.shutdown());
  return display;
}

// Only the page can see the tap that wakes the screen, so a page that is gone
// must not leave it dark.
function wakeIfPageFails(win, display) {
  win.webContents.on("render-process-gone", () => display.setAsleep(false));
  win.webContents.on("did-fail-load", () => display.setAsleep(false));
}

function reloadAfterCrash(win) {
  win.webContents.on("render-process-gone", (_event, details) => {
    if (details.reason === "clean-exit") return;
    console.error("Renderer gone, reloading:", details.reason);
    // The delay keeps a page that crashes on load from reloading in a tight loop.
    setTimeout(() => {
      if (!win.isDestroyed()) win.reload();
    }, CRASH_RELOAD_DELAY_MS);
  });
}

// Checks the clock every minute rather than setting one long timer, so a device
// that was asleep at 3 AM doesn't reload later in the day while someone is using it.
function scheduleNightlyReload(win) {
  let lastReloadDay = null;
  const timer = setInterval(() => {
    const now = new Date();
    if (now.getHours() !== NIGHTLY_RELOAD_HOUR) return;
    const today = now.toDateString();
    if (lastReloadDay === today) return;
    lastReloadDay = today;
    win.reload();
  }, 60 * 1000);
  win.on("closed", () => clearInterval(timer));
}

function createWindow(display) {
  const win = new BrowserWindow({
    title: "Splanner",
    fullscreen: true,
    kiosk: true,
    frame: false,
    autoHideMenuBar: true,
    alwaysOnTop: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js"),
      scrollBounce:true
    },
  });

  wakeIfPageFails(win, display);
  reloadAfterCrash(win);
  scheduleNightlyReload(win);

  if (!app.isPackaged) {
    win.loadURL("http://localhost:3000");
  } else {
    win.loadFile(path.join(__dirname, "build", "index.html"));
  }

  if (app.isPackaged) {
    win.webContents.on("devtools-opened", () => {
      win.webContents.closeDevTools();
    });
  }
}

// A duplicate instance is already quitting (see the lock above) and must not
// open a window on its way out.
if (gotTheLock) {
  app.whenReady().then(() => {
    blockAds();
    createWindow(setupDisplay());
  });
}