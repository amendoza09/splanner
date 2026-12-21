const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopUpdates", {
  // Resolves to null when this build doesn't update itself.
  getState: () => ipcRenderer.invoke("updates:get-state"),
  check: () => ipcRenderer.send("updates:check"),
  install: () => ipcRenderer.send("updates:install"),
  onState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("updates:state", listener);
    return () => ipcRenderer.removeListener("updates:state", listener);
  },
});

contextBridge.exposeInMainWorld("splannerDisplay", {
  // Synchronous so a page that reloads while asleep is black from its first frame.
  getState: () => ipcRenderer.sendSync("display:get"),
  setBrightness: (percent) => ipcRenderer.send("display:set-brightness", percent),
  setSleepMinutes: (minutes) => ipcRenderer.send("display:set-sleep-minutes", minutes),
  setAsleep: (asleep) => ipcRenderer.send("display:set-asleep", asleep),
  onChange: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("display:changed", listener);
    return () => ipcRenderer.removeListener("display:changed", listener);
  },
});
