"use strict";

async function renameSampler(id) {
  if (showMode || !SAMPLER_DEFAULT_NAMES[id]) return;

  const page = currentPage;
  const currentName = samplerNames[page]?.[id] || SAMPLER_DEFAULT_NAMES[id];
  const value = await showPrompt("Nom du sampler", currentName);
  if (value === null || showMode || currentPage !== page) return;

  const name = value.replace(/[\u0000-\u001F]/g, "").trim().slice(0, 30);
  if (!name) return;

  samplerNames[page][id] = name;
  saveSamplerNames();
  refreshSamplerNames();
}

async function configureCustomSound(id, button) {
  if (typeof electronAPI?.chooseCustomSoundFile !== "function") return;
  try {
    const file = await electronAPI.chooseCustomSoundFile();
    if (!file?.path) return;
    if (!isAllowedMediaFile(file)) {
      await showInfo("Format non autorisé. Choisissez un fichier audio ou MP4.");
      return;
    }
    customSounds[currentPage][id] = file.path;
    saveCustomSounds();
    refreshCustomButtons();
    refreshMissingFiles();
  } catch (error) {
    console.error("Erreur lors de la sélection du sampler :", error);
    await showInfo("Impossible de sélectionner ce fichier.");
  }
}

function setupCustomSounds() {
  const nameElements = typeof document.querySelectorAll === "function"
    ? document.querySelectorAll(".sampler-name")
    : [];
  for (const element of nameElements) {
    element.addEventListener("click", () => renameSampler(element.dataset.samplerId));
  }

  for (const id of CUSTOM_SOUND_IDS) {
    const button = document.getElementById(id);
    if (!button) continue;
    button.addEventListener("contextmenu", event => {
      event.preventDefault();
      if (!showMode) configureCustomSound(id, button);
    });
    button.addEventListener("click", () => {
      if (activeSamplers.has(id)) {
        stopSampler(id);
        return;
      }
      const mediaPath = customSounds[currentPage]?.[id];
      if (!mediaPath) return;
      if (missingPaths.has(mediaPath)) {
        showInfo(`Fichier introuvable :\n${mediaPath.split(/[\\/]/).pop()}`);
        return;
      }
      return playSampler(id, () => makeFileUrl(mediaPath));
    });
  }
  refreshCustomButtons();
}
