const { contextBridge, ipcRenderer } = require("electron");

const SEND_CHANNELS = new Set([
  "delete-confirm-result",
  "config-selected",
  "folder-selected",
  "file-selected",
  "cancel-selection",
  "rename-result"
]);

const INVOKE_CHANNELS = new Set(["show-delete-confirm", "delete-config"]);

contextBridge.exposeInMainWorld("ipcRenderer", {
  send: (channel, ...args) => {
    if (!SEND_CHANNELS.has(channel)) throw new Error("Canal non autorisé.");
    ipcRenderer.send(channel, ...args);
  },
  invoke: (channel, ...args) => {
    if (!INVOKE_CHANNELS.has(channel)) throw new Error("Canal non autorisé.");
    return ipcRenderer.invoke(channel, ...args);
  }
});
