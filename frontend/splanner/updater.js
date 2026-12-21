const { app, ipcMain } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

// Only the AppImage published by the release workflow contains app-update.yml.
// A self-built app never updates, because the published one would replace it
// with a build that points at a different server.
const canUpdate = () =>
  process.platform === "linux" &&
  Boolean(process.env.APPIMAGE) &&
  fs.existsSync(path.join(process.resourcesPath, "app-update.yml"));

// Starts the AppImage again, with the same flags, once this process is gone.
// Starting it any earlier would run into the single-instance lock.
function relaunchAfterExit() {
  const env = { ...process.env };
  // Keep working on systems without FUSE, where the app was started unpacked.
  if (/appimage_extracted/.test(env.APPDIR || "")) env.APPIMAGE_EXTRACT_AND_RUN = "1";
  const script = 'pid=$1; shift; while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done; exec "$@"';
  spawn("/bin/sh", ["-c", script, "sh", String(process.pid), process.env.APPIMAGE, ...process.argv.slice(1)], {
    detached: true,
    stdio: "ignore",
    env,
  }).unref();
}

// Downloads new versions in the background. install() resolves to false when
// there was nothing to install or it failed, and otherwise restarts the app.
function startUpdates(win) {
  if (!canUpdate()) {
    ipcMain.handle("updates:get-state", () => null);
    return { install: async () => false };
  }

  const { autoUpdater } = require("electron-updater");
  autoUpdater.logger = console;
  autoUpdater.autoDownload = true;
  // Its installer deletes the running app before the new one is in place, so a
  // power cut could leave no app at all. install() below swaps it atomically.
  autoUpdater.autoInstallOnAppQuit = false;

  let downloadedFile = null;
  let installing = false;
  let state = { status: "current", version: app.getVersion() };

  const setStatus = (status) => {
    if (installing && status !== "installing") return;
    state = { ...state, status };
    if (!win.isDestroyed()) win.webContents.send("updates:state", state);
  };

  autoUpdater.on("checking-for-update", () => { if (!downloadedFile) setStatus("checking"); });
  autoUpdater.on("update-not-available", () => setStatus(downloadedFile ? "ready" : "current"));
  autoUpdater.on("update-available", () => {
    // Starting a download clears earlier ones from disk.
    downloadedFile = null;
    setStatus("downloading");
  });
  autoUpdater.on("update-downloaded", (event) => {
    downloadedFile = event.downloadedFile;
    setStatus("ready");
  });
  autoUpdater.on("error", () => setStatus(downloadedFile ? "ready" : "error"));

  // Failures arrive through the "error" event; the next check tries again.
  const check = async () => {
    if (installing || state.status === "downloading") return;
    try {
      const result = await autoUpdater.checkForUpdates();
      await result?.downloadPromise;
    } catch { /* see above */ }
  };

  const install = async () => {
    if (!downloadedFile || installing) return false;
    setStatus("installing");
    installing = true;
    const target = process.env.APPIMAGE;
    const staged = `${target}.new`;
    try {
      await fs.promises.copyFile(downloadedFile, staged);
      await fs.promises.chmod(staged, 0o755);
      await fs.promises.rename(staged, target);
    } catch (err) {
      console.error("Could not install the update:", err);
      await fs.promises.rm(staged, { force: true }).catch(() => {});
      installing = false;
      setStatus("error");
      return false;
    }
    relaunchAfterExit();
    app.quit();
    return true;
  };

  ipcMain.handle("updates:get-state", () => state);
  ipcMain.on("updates:check", check);
  ipcMain.on("updates:install", install);

  check();
  const timer = setInterval(check, CHECK_INTERVAL_MS);
  win.on("closed", () => clearInterval(timer));

  return { install };
}

module.exports = { startUpdates };
