const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  if (typeof callback !== "function") {
    throw new TypeError("Un callback est requis.");
  }

  const handler = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, handler);

  // Permet au renderer de se désabonner proprement.
  return () => ipcRenderer.removeListener(channel, handler);
}

function assertString(value, name) {
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${name} doit être une chaîne non vide.`);
  }
}

function assertPositiveNumber(value, name) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} doit être un nombre positif.`);
  }
}

contextBridge.exposeInMainWorld("electronAPI", {
  resizeWindow(width, height) {
    assertPositiveNumber(width, "width");
    assertPositiveNumber(height, "height");
    ipcRenderer.send("resize-window", { width, height });
  },

  chooseAudioFile: () => ipcRenderer.invoke("choose-audio-file"),
  chooseCustomSoundFile: () => ipcRenderer.invoke("choose-customsound-file"),

  renameLabel(label, existingFiles) {
    if (typeof label !== "string") {
      throw new TypeError("label doit être une chaîne.");
    }
    return ipcRenderer.invoke("rename-label", label, existingFiles);
  },

  exportConfig: () => ipcRenderer.invoke("export-config"),
  listConfigs: () => ipcRenderer.invoke("list-configs"),
  exportPortableBackup: snapshot => ipcRenderer.invoke("export-portable-backup", snapshot),
  restorePortableBackup: () => ipcRenderer.invoke("restore-portable-backup"),

  checkMediaFiles(paths) {
    if (!Array.isArray(paths) || !paths.every(p => typeof p === "string")) {
      throw new TypeError("paths doit être un tableau de chaînes.");
    }
    return ipcRenderer.invoke("check-media-files", paths);
  },
  checkPresetMedia: () => ipcRenderer.invoke("check-preset-media"),

  fileExists: filePath =>
    ipcRenderer.invoke("file-exists", filePath),

  // Ne transmettez jamais un chemin arbitraire du renderer au processus principal.
  writeConfig: (fileName, data) =>
    ipcRenderer.invoke("write-config", fileName, data),

  loadConfigFile: fileName =>
    ipcRenderer.invoke("load-config-file", fileName),

  selectConfigFile: files =>
    ipcRenderer.invoke("select-config-file", files),

  deleteConfig: fileName =>
    ipcRenderer.invoke("delete-config", fileName),

  renameConfig: (oldName, newName) =>
    ipcRenderer.invoke("rename-config", oldName, newName),

  getPresetPath: fileName =>
    ipcRenderer.invoke("getPresetPath", fileName),
  getMediaAnalysisInfo(url) {
    assertString(url, "url");
    return ipcRenderer.invoke("media-analysis-info", url);
  },
  readMediaForAnalysis(url) {
    assertString(url, "url");
    return ipcRenderer.invoke("read-media-for-analysis", url);
  },
  getTheme: () => ipcRenderer.invoke("get-theme"),
  getStorageLocation: () => ipcRenderer.invoke("get-storage-location"),
  setTheme: themeName =>
    ipcRenderer.invoke("set-theme", themeName),

  minimizeWindow: () => ipcRenderer.send("window-minimize"),
  maximizeWindow: () => ipcRenderer.send("window-maximize"),
  closeWindow: () => ipcRenderer.send("window-close"),

  newSound: () => ipcRenderer.send("menu-new-sound"),
  deleteLast: () => ipcRenderer.send("menu-delete-last"),
  resetAll: () => ipcRenderer.send("menu-reset"),
  importConfigMenu: () => ipcRenderer.send("menu-import"),
  exportConfigMenu: () => ipcRenderer.send("menu-export"),
  showAbout: () => ipcRenderer.send("menu-about"),
  quitApp: () => ipcRenderer.send("menu-quit"),

  showButtonMenu(index, fadeInEnabled = false) {
    if (!Number.isInteger(index) || index < 0) {
      throw new TypeError("index doit être un entier positif ou nul.");
    }
    ipcRenderer.send("show-button-menu", index, fadeInEnabled === true);
  },

  onNewSound: callback => subscribe("menu-new-sound", callback),
  onDeleteLastButton: callback => subscribe("DeleteLastButton", callback),
  onMenuReset: callback => subscribe("onMenuReset", callback),
  onMenuImport: callback => subscribe("menu-import", callback),
  onMenuExport: callback => subscribe("menu-export", callback),
  onMenuAction: callback => subscribe("button-menu-action", callback)
});