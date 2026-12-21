const { contextBridge, ipcRenderer } = require("electron");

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
