"use strict";

const fadeOutButton = document.getElementById("btnFadeOut");
fadeOutButton.addEventListener("click", fadeOutCurrentSounds);
fadeOutButton.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  configureFadeDuration();
});
updateFadeButtonTitle();

window.addEventListener("focus", refreshMissingFiles);

document.addEventListener(
  "fullscreenchange",
  () => {

if (!document.fullscreenElement) {
  for (const [index, playback] of activeSounds) {
    if (playback.isVideo) stopSound(index);
  }
}

setTimeout(() => {
  updateWindowSize();
}, 150);
  }
);

window.addEventListener("resize", updateWindowSize);

async function initializeStorageAndTheme() {
  if (typeof electronAPI?.getStorageLocation === "function") {
    try {
      const location = await electronAPI.getStorageLocation();
      const messages = [];
      if (location.fallbackReason) {
        messages.push(`Le dossier d’installation n’est pas accessible en écriture. Les réglages et sauvegardes sont enregistrés dans :\n${location.baseDir}`);
      }
      if (location.migrationErrors.length) {
        messages.push(`Certains anciens fichiers n’ont pas pu être copiés :\n${location.migrationErrors.join("\n")}`);
      }
      if (messages.length) await showInfo(messages.join("\n\n"));
    } catch (error) {
      console.error("Impossible de vérifier l’emplacement des sauvegardes :", error);
      await showInfo("Impossible de vérifier l’emplacement des sauvegardes.");
    }
  }
  loadTheme();
}

async function initializeApp() {
  try {
    await initializeStorageAndTheme();

setupLevelMeter();

renderPageSelector();

setupCustomSounds();

setupButtonReordering();

setupPresetButtons();

setupMenus();

setupWindowControls();

setupKeyboardShortcuts();

setupElectronEvents();

updatePageSelector();

applyShowMode(readStorage(STORAGE_KEYS.showMode, false) === true);

rebuildButtonsFromConfig();

loadDurations();

refreshCustomButtons();

// Masquer le splash screen après un délai pour qu'il soit visible
setTimeout(() => {
  hideSplashScreen();
}, 500);
  } catch (error) {
    console.error("Erreur lors de l'initialisation de l'application :", error);
    // Masquer le splash screen même en cas d'erreur
    const splash = document.getElementById("splashScreen");
    if (splash) {
      splash.style.opacity = "0";
      setTimeout(() => splash.remove(), 500);
    }
    // Afficher une erreur à l'utilisateur
    showInfo(
    "Une erreur est survenue lors du démarrage :\n\n" +
    (error?.stack || error?.message || String(error))
).catch(console.error);
  }
}

// Attendre que le DOM soit complètement chargé avant de lancer l'initialisation
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeApp);
} else {
  initializeApp();
}

