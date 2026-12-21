const { app, BrowserWindow } = require("electron");
const path = require("path");
const { startUpdates } = require("./updater");

const NIGHTLY_RELOAD_HOUR = 3;
const CRASH_RELOAD_DELAY_MS = 2000;

app.commandLine.appendSwitch("enable-touch-events");
app.commandLine.appendSwitch("touch-events", "enabled");

const gotTheLock = app.requestSingleInstanceLock();
if(!gotTheLock) {
  app.quit();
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
// A downloaded update is installed instead, which restarts the app.
function scheduleNightlyReload(win, updates) {
  // An app that starts during that hour, such as after an update, is fresh already.
  const startedAt = new Date();
  let lastReloadDay = startedAt.getHours() === NIGHTLY_RELOAD_HOUR ? startedAt.toDateString() : null;
  const timer = setInterval(async () => {
    const now = new Date();
    if (now.getHours() !== NIGHTLY_RELOAD_HOUR) return;
    const today = now.toDateString();
    if (lastReloadDay === today) return;
    lastReloadDay = today;
    if (await updates.install()) return;
    if (!win.isDestroyed()) win.reload();
  }, 60 * 1000);
  win.on("closed", () => clearInterval(timer));
}

// A Raspberry Pi is usually a wall display, so Linux starts in kiosk mode and
// other systems get a normal window. --kiosk and --windowed override that.
function isKiosk() {
  if (app.commandLine.hasSwitch("windowed")) return false;
  return app.commandLine.hasSwitch("kiosk") || process.platform === "linux";
}

function createWindow() {
  const kiosk = isKiosk();
  const win = new BrowserWindow({
    title: "Splanner",
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    ...(kiosk && { fullscreen: true, kiosk: true, frame: false, alwaysOnTop: true }),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js"),
      scrollBounce:true
    },
  });

  reloadAfterCrash(win);
  scheduleNightlyReload(win, startUpdates(win));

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
    createWindow();
  });
}