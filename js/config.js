"use strict";

async function actionNouveauBoutonSon() {
    if (showMode) return;
    if (buttons.length >= MAX_SOUND_BUTTONS) {
      await showInfo(`Cette page contient déjà le maximum de ${MAX_SOUND_BUTTONS} boutons.`);
      return;
    }
    const page = currentPage;
    try {
      const file = await chooseAndValidateFile(electronAPI?.chooseAudioFile);
      if (!file) return;

      if (showMode || currentPage !== page) {
        await showInfo("La page ou le mode a changé ; le bouton n’a pas été créé.");
        return;
      }
      if (buttons.length >= MAX_SOUND_BUTTONS) {
        await showInfo(`Cette page contient déjà le maximum de ${MAX_SOUND_BUTTONS} boutons.`);
        return;
      }
      const index = buttons.length;
      ensureButtonExists(index);

      sounds[index] = {
        path: file.path,
        fileName: file.fileName,
        label: file.fileName.replace(/\.[^/.]+$/, ""),
      };

      updateButton(index);
      saveLocalConfig();
      loadDurations();
      updateWindowSize();
    } catch (error) {
      console.error("Erreur lors de la création du bouton :", error);
      await showInfo("Impossible de créer le bouton son.");
    }
  }

async function deleteLastButton() {
    if (showMode) return;
    if (!(await showConfirm("Supprimer le dernier bouton ?"))) return;

    const index = buttons.length - 1;
    if (index < 0) return;

    stopSound(index);

    delete sounds[index];
    buttons[index]?.parentElement?.remove();
    buttons.pop();

    saveLocalConfig();
    updateWindowSize();
  }

async function resetAllButtons() {
  if (showMode) return;
  if (
!(await showConfirm(
  "Réinitialiser tous les boutons et tous les samplers ?"
))
  ) {
return;
  }

  stopCurrentSound();
  stopPresetSound();

  // Remise à zéro des sons de toutes les pages
  for (const { id } of pageMeta) pages[id] = {};

  sounds = pages[currentPage];

  // Remise à zéro des samplers de toutes les pages
  customSounds = Object.fromEntries(
    pageMeta.map(({ id }) => [id, emptyCustomPage()]),
  );
  samplerNames = Object.fromEntries(
    pageMeta.map(({ id }) => [id, emptySamplerNames()]),
  );

  savePages();
  saveCustomSounds();
  saveSamplerNames();

  // Mise à jour visuelle
  for (const id of CUSTOM_SOUND_IDS) {
const btn = document.getElementById(id);

if (!btn) continue;

refreshCustomButtons();
btn.classList.remove("playing");
btn.removeAttribute("data-elapsed");
btn.removeAttribute("data-remaining");
btn.querySelector(".progress-bar")?.remove();
  }

  buttons.length = 0;
  grid.replaceChildren();

  rebuildButtonsFromConfig();
  refreshCustomButtons();
  updateWindowSize();
}

async function exportCompleteBackup() {
  if (typeof electronAPI?.exportPortableBackup !== "function") {
    await showInfo("La sauvegarde complète n’est pas disponible.");
    return;
  }
  const savedTheme = readStorage(STORAGE_KEYS.theme, "violet");
  const snapshot = {
    pageMeta: pageMeta.map(page => ({ ...page })),
    currentPage,
    pages: Object.fromEntries(pageMeta.map(page => [page.id, page.id === currentPage ? sounds : pages[page.id]])),
    customSounds,
    samplerNames,
    settings: {
      theme: THEMES[savedTheme] ? savedTheme : "violet",
      fadeDuration: getFadeDuration(),
      ...getPlaybackSettings(),
    },
  };
  try {
    const result = await electronAPI.exportPortableBackup(snapshot);
    if (result) await showInfo(`Sauvegarde complète créée :\n${result.folder}\n\n${result.files} fichier(s) copié(s).`);
  } catch (error) {
    console.error("Sauvegarde complète impossible :", error);
    await showInfo(`La sauvegarde complète a échoué : ${error.message}\nUn dossier incomplet peut avoir été créé dans Documents\\Soundboard.`);
  }
}

async function importCompleteBackup() {
  if (showMode) return;
  if (typeof electronAPI?.restorePortableBackup !== "function") {
    await showInfo("La restauration complète n’est pas disponible.");
    return;
  }
  if (!(await showConfirm("La restauration remplacera toutes les pages et les réglages actuels. Les fichiers audio existants ne seront pas écrasés.\n\nContinuer ?"))) return;
  let result;
  let configurationSaved = false;
  try {
    result = await electronAPI.restorePortableBackup();
    if (!result) return;
    if (showMode) throw new Error("Le mode spectacle est actif.");
    const { data } = result;
    const newPages = { ...data.pages, currentPage: data.currentPage };
    const values = {
      [STORAGE_KEYS.pageMeta]: data.pageMeta,
      [STORAGE_KEYS.pages]: newPages,
      [STORAGE_KEYS.legacyConfig]: data.pages[data.currentPage],
      [STORAGE_KEYS.customSounds]: data.customSounds,
      [STORAGE_KEYS.samplerNames]: data.samplerNames ||
        Object.fromEntries(data.pageMeta.map(({ id }) => [id, emptySamplerNames()])),
      [STORAGE_KEYS.theme]: data.settings.theme,
      [STORAGE_KEYS.audioOutput]: data.settings.audioOutput,
      [STORAGE_KEYS.fadeDuration]: data.settings.fadeDuration,
      [STORAGE_KEYS.simultaneousPlayback]: {
        simultaneousButtons: data.settings.simultaneousButtons === true,
        simultaneousSamplers: data.settings.simultaneousSamplers === true,
      },
    };
    const previous = Object.fromEntries(Object.keys(values).map(key => [key, localStorage.getItem(key)]));
    try {
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      for (const [key, value] of Object.entries(previous)) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
      throw error;
    }
    configurationSaved = true;
    stopCurrentSound();
    stopPresetSound();
    pageMeta.splice(0, pageMeta.length, ...data.pageMeta);
    for (const key of Object.keys(pages)) delete pages[key];
    Object.assign(pages, newPages);
    customSounds = data.customSounds;
    samplerNames = values[STORAGE_KEYS.samplerNames];
    currentPage = data.currentPage;
    sounds = pages[currentPage];
    applyTheme(data.settings.theme);
    updateFadeButtonTitle();
    renderPageSelector();
    rebuildButtonsFromConfig();
    loadDurations();
    refreshCustomButtons();
    await refreshMissingFiles();
    await showInfo(`Sauvegarde restaurée. Les fichiers copiés se trouvent dans :\n${result.destination}\n\nVérifiez la sortie audio avant le spectacle.`);
  } catch (error) {
    console.error("Restauration complète impossible :", error);
    const copied = result ? `\nDes fichiers ont pu être copiés dans :\n${result.destination}` : "";
    const message = configurationSaved
      ? "La configuration a été enregistrée, mais son actualisation a échoué. Redémarrez l’application"
      : "La restauration complète a échoué";
    await showInfo(`${message} : ${error.message}${copied}`);
  }
}

async function saveConfig() {
  if (
typeof electronAPI?.exportConfig !== "function" ||
typeof electronAPI?.renameLabel !== "function" ||
typeof electronAPI?.fileExists !== "function" ||
typeof electronAPI?.writeConfig !== "function"
  ) {
await showInfo("L’exportation n’est pas disponible.");
return;
  }

  try {
const result = await electronAPI.exportConfig();
if (!result) return;

savePages();

const exportData = {
  currentPage,
  pages: {
    [currentPage]: pages[currentPage]
  },
  customSounds: {
  [currentPage]:
customSounds[currentPage]
},
  samplerNames: {
    [currentPage]: samplerNames[currentPage]
  }
};

// CORRECTION SYNTAXE : On déclare finalPath de manière isolée
let finalPath = ""; 

while (true) {
  // CORRECTION DATE : On utilise listConfigs() pour obtenir le tableau d'objets complets
  let existingFiles = [];
  if (typeof electronAPI?.listConfigs === "function") {
    existingFiles = await electronAPI.listConfigs();
  }

  // Attention : ici on ne ré-écrit PAS "let finalPath" ni "let fileName" s'ils provoquent des conflits
  const fileName = await electronAPI.renameLabel("", existingFiles);
  if (!fileName || !fileName.trim()) return;

  const safeName = fileName
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
    .replace(/\.json$/i, "");

  if (!safeName) {
    await showInfo("Le nom du fichier est invalide.");
    return;
  }

  // Simplification de l'affectation (sans le mot-clé "let" devant)
  finalPath = `${result.folder}\\${safeName}.json`;

  if (!(await electronAPI.fileExists(finalPath))) break;

  if (await showConfirm("Ce fichier existe déjà.\n\nVoulez-vous le remplacer ?")) {
    break;
  }
}

if (!(await electronAPI.writeConfig(finalPath, exportData))) {
  throw new Error("Impossible d’écrire le fichier de sauvegarde.");
}
await showInfo("La page a été exportée avec succès !");

  } catch (error) {
console.error("Erreur lors de l'exportation :", error);
await showInfo("Une erreur est survenue lors de la sauvegarde.");
  }
}

async function loadConfig() {

  if (showMode) return;

  if (
typeof electronAPI?.listConfigs !== "function" ||
typeof electronAPI?.selectConfigFile !== "function" ||
typeof electronAPI?.loadConfigFile !== "function"
  ) {
await showInfo(
  "L’importation n’est pas disponible."
);
return;
  }

  try {

const files =
  await electronAPI.listConfigs();

if (!files.length) {

  await showInfo(
    "Aucune sauvegarde trouvée."
  );

  return;
}

const selectedFile =
  await electronAPI.selectConfigFile(
    files
  );

if (!selectedFile) {
  return;
}

const configData =
  await electronAPI.loadConfigFile(
    selectedFile
  );

if (!configData) {
  return;
}

const pageToLoad =
  configData.currentPage ||
  currentPage;

if (
  !configData.pages ||
  !configData.pages[pageToLoad]
) {

  await showInfo(
    "Cette sauvegarde est invalide."
  );

  return;
}

// Une page exportée depuis une autre installation est importée dans la page courante.
const targetPage = pageMeta.some((page) => page.id === pageToLoad)
  ? pageToLoad
  : currentPage;

stopCurrentSound();
stopPresetSound();
pages[targetPage] =
  configData.pages[pageToLoad];

if (
  configData.customSounds
) {

  customSounds[targetPage] =
    configData.customSounds[
      pageToLoad
    ] ||
    customSounds[targetPage];
}

if (configData.samplerNames?.[pageToLoad]) {
  samplerNames[targetPage] = normalizeSamplerNameMap(configData.samplerNames[pageToLoad]);
}

currentPage =
  targetPage;

sounds =
  pages[currentPage];

updatePageSelector();
rebuildButtonsFromConfig();
loadDurations();
refreshCustomButtons();

savePages();
saveCustomSounds();
saveSamplerNames();

await showInfo(
  "Page importée avec succès."
);

  } catch (error) {

console.error(
  "Erreur import :",
  error
);

await showInfo(
  "Une erreur est survenue lors du chargement."
);
  }
}

async function resetCurrentPage() {
  if (showMode) return;
  const pageLabel = `la page ${getPageLabel(currentPage)}`;

  if (
!(await showConfirm(
  `Réinitialiser uniquement ${pageLabel} ?`
))
  ) {
return;
  }

  stopCurrentSound();
  stopPresetSound();

  pages[currentPage] = {};
  sounds = pages[currentPage];

  for (const id of CUSTOM_SOUND_IDS) {
  customSounds[currentPage][id] = null;

  const btn = document.getElementById(id);

  if (btn) {
refreshCustomButtons();
btn.classList.remove("playing");
btn.removeAttribute("data-elapsed");
btn.removeAttribute("data-remaining");
btn.querySelector(".progress-bar")?.remove();
  }
}

samplerNames[currentPage] = emptySamplerNames();

  saveCustomSounds();
saveSamplerNames();
  savePages();

  rebuildButtonsFromConfig();
  updateWindowSize();
}
