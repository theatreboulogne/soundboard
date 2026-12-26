"use strict";

function readStorage(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch (error) {
      console.error(`Données locales invalides (${key}) :`, error);
      return fallback;
    }
  }

function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`Impossible d’enregistrer ${key} :`, error);
      return false;
    }
  }

function getPlaybackSettings() {
    const saved = readStorage(STORAGE_KEYS.simultaneousPlayback, {});
    return {
      simultaneousButtons: saved?.simultaneousButtons === true,
      simultaneousSamplers: saved?.simultaneousSamplers === true,
    };
  }

let themeSaveWarningShown = false;

function applyTheme(themeName, persist = true) {
    const theme = THEMES[themeName] ? THEMES[themeName] : THEMES.violet;
    const root = document.documentElement;

    root.style.setProperty("--accent", theme.accent);
    root.style.setProperty("--accent-hover", theme.accentHover);
    root.style.setProperty("--background", theme.background);
    root.style.setProperty("--panel", theme.panel);
    root.style.setProperty("--panel-soft", theme.panelSoft);
    root.style.setProperty("--text-muted", theme.textMuted);
    root.style.setProperty("--text", theme.text || "#ffffff");
    root.style.setProperty("--on-accent", theme.onAccent || "#ffffff");

    document.querySelectorAll(".theme-entry").forEach((entry) => {
      entry.classList.toggle("active", entry.dataset.theme === themeName);
    });

    writeStorage(STORAGE_KEYS.theme, themeName);
    if (persist && typeof electronAPI?.setTheme === "function") {
      electronAPI.setTheme(themeName).then(saved => {
        if (!saved) throw new Error("Écriture du thème impossible.");
      }).catch(error => {
        console.error("Impossible d’enregistrer le thème :", error);
        if (!themeSaveWarningShown) {
          themeSaveWarningShown = true;
          showInfo("Impossible d’enregistrer le thème choisi.");
        }
      });
    }
    return themeName;
  }

function loadTheme() {
    const stored = readStorage(STORAGE_KEYS.theme, "violet");
    const localTheme = typeof stored === "string" && THEMES[stored] ? stored : "violet";
    if (typeof electronAPI?.getTheme !== "function") {
      applyTheme(localTheme);
      return;
    }
    electronAPI.getTheme().then(themeName => {
      if (typeof themeName === "string" && THEMES[themeName]) applyTheme(themeName, false);
      else applyTheme(localTheme);
    }).catch(error => {
      console.error("Impossible de charger le thème enregistré :", error);
      applyTheme(localTheme, false);
      showInfo("Impossible de charger le thème enregistré. Le fichier existant n’a pas été modifié.");
    });
  }

function normalizeSoundConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
return {};
  }

  const normalized = {};

  for (const [key, value] of Object.entries(config)) {
if (typeof value === "string") {
  // CORRECTION : La variable est maintenant correctement nommée 'fileName'
  const fileName = value.split(/[\\/]/).pop();
  normalized[key] = { path: value, fileName: fileName, label: fileName };
  continue;
}

if (!value || typeof value !== "object" || typeof value.path !== "string") {
  continue;
}

const fileName =
  typeof value.fileName === "string" && value.fileName
    ? value.fileName
    : value.path.split(/[\\/]/).pop();

normalized[key] = {
  ...value,
  fileName,
  label:
    typeof value.label === "string" && value.label.trim()
      ? value.label.trim()
      : fileName,
};
  }

  return normalized; // Sécurité : On s'assure de retourner l'objet normalisé
}

function emptyCustomPage() {
    return Object.fromEntries(CUSTOM_SOUND_IDS.map((id) => [id, null]));
  }

function normalizePageLabel(value) {
    return String(value ?? "")
      .replace(/[\u0000-\u001F]/g, "")
      .trim()
      .slice(0, PAGE_LABEL_MAX_LENGTH);
  }

function loadPageMeta() {
    const stored = readStorage(STORAGE_KEYS.pageMeta, null);
    const result = [];

    if (Array.isArray(stored)) {
      for (const page of stored) {
        const id = typeof page?.id === "string" ? page.id : "";
        const label = normalizePageLabel(page?.label);

        if (/^[a-z0-9-]{1,40}$/.test(id) && label && !result.some((p) => p.id === id)) {
          result.push({ id, label });
        }
      }
    }

    return result.length >= 1
      ? result.slice(0, MAX_PAGES)
      : DEFAULT_PAGES.map((page) => ({ ...page }));
  }

function savePageMeta() {
    return writeStorage(STORAGE_KEYS.pageMeta, pageMeta);
  }

function loadPages() {
    const storedPages = readStorage(STORAGE_KEYS.pages, null);
    const result = {};

    if (storedPages && typeof storedPages === "object" && !Array.isArray(storedPages)) {
      for (const { id } of pageMeta) {
        result[id] = normalizeSoundConfig(storedPages[id]);
      }
      result.currentPage = storedPages.currentPage;
      return result;
    }

    // Compatibilité avec l’ancienne configuration, qui ne séparait pas les pages.
    const legacyConfig = normalizeSoundConfig(
      readStorage(STORAGE_KEYS.legacyConfig, {}),
    );

    for (const { id } of pageMeta) result[id] = {};
    result[pageMeta[0].id] = legacyConfig;
    result.currentPage = pageMeta[0].id;
    return result;
  }

function savePages() {
    pages[currentPage] = { ...sounds };
    pages.currentPage = currentPage;
    return writeStorage(STORAGE_KEYS.pages, pages);
  }

function saveLocalConfig() {
    pages[currentPage] = { ...sounds };
    pages.currentPage = currentPage;
    const saved = writeStorage(STORAGE_KEYS.pages, pages);

    // Écriture conservée pour compatibilité avec d’anciennes versions.
    writeStorage(STORAGE_KEYS.legacyConfig, sounds);
    return saved;
  }

function loadCustomSounds() {
  const saved = readStorage(
STORAGE_KEYS.customSounds,
null
  );

  const result = {};
  const isObject =
    saved && typeof saved === "object" && !Array.isArray(saved);

  for (const { id: page } of pageMeta) {
    result[page] = emptyCustomPage();

    for (const id of CUSTOM_SOUND_IDS) {
      const value = isObject ? saved[page]?.[id] : null;
      result[page][id] = typeof value === "string" ? value : null;
    }
  }

  return result;
}

function saveCustomSounds() {
    writeStorage(STORAGE_KEYS.customSounds, customSounds);
  }

function emptySamplerNames() {
  return { ...SAMPLER_DEFAULT_NAMES };
}

function normalizeSamplerNameMap(saved) {
  const result = emptySamplerNames();
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return result;

  for (const id of SAMPLER_IDS) {
    const value = saved[id];
    if (typeof value !== "string") continue;
    const name = value.replace(/[\u0000-\u001F]/g, "").trim().slice(0, 30);
    if (name) result[id] = name;
  }
  return result;
}

function loadSamplerNames() {
  const saved = readStorage(STORAGE_KEYS.samplerNames, null);
  const result = {};
  const isObject = saved && typeof saved === "object" && !Array.isArray(saved);

  for (const { id: page } of pageMeta) {
    result[page] = normalizeSamplerNameMap(isObject ? saved[page] : null);
  }

  return result;
}

function saveSamplerNames() {
  writeStorage(STORAGE_KEYS.samplerNames, samplerNames);
}

function getExtension(fileName) {
    if (typeof fileName !== "string") return "";
    return fileName.toLowerCase().match(/\.[^.]+$/)?.[0] || "";
  }

function isAllowedMediaFile(file) {
    return Boolean(
      file &&
        typeof file.path === "string" &&
        file.path.trim() &&
        typeof file.fileName === "string" &&
        ALLOWED_EXTENSIONS.includes(getExtension(file.fileName)),
    );
  }

function makeFileUrl(filePath) {
    if (typeof filePath !== "string" || !filePath.trim()) {
      throw new TypeError("Le chemin du fichier est invalide.");
    }

    const normalizedPath = filePath.replace(/\\/g, "/");

    // encodeURI laisse certains caractères réservés non encodés.
    // encodeURIComponent est appliqué segment par segment pour préserver les /.
    const encodedPath = normalizedPath
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    return `file:///${encodedPath}`;
  }

function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds,
    ).padStart(2, "0")}`;
  }
