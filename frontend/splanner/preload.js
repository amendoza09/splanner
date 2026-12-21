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
