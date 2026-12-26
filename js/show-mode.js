"use strict";

let preflightRunning = false;

async function checkShowReadiness() {
  const entries = [];
  for (const page of pageMeta) {
    for (const sound of Object.values(pages[page.id] || {})) {
      if (sound?.path) entries.push({ path: sound.path, description: `${page.label} — ${sound.label || sound.fileName || sound.path}` });
    }
    for (const [id, file] of Object.entries(customSounds[page.id] || {})) {
      if (file) entries.push({ path: file, description: `${page.label} — ${id}` });
    }
  }
  const paths = [...new Set(entries.map(entry => entry.path))];
  const results = {};
  if (typeof electronAPI?.checkMediaFiles !== "function") throw new Error("Vérification des fichiers indisponible.");
  for (let i = 0; i < paths.length; i += 500) {
    Object.assign(results, await electronAPI.checkMediaFiles(paths.slice(i, i + 500)));
  }
  const missing = entries.filter(entry => results[entry.path] === false);
  const unknown = entries.filter(entry => results[entry.path] !== true && results[entry.path] !== false);
  let presets;
  try {
    if (typeof electronAPI?.checkPresetMedia !== "function") throw new Error("Vérification indisponible.");
    presets = await electronAPI.checkPresetMedia();
  } catch (error) {
    console.error("Vérification des sons prédéfinis impossible :", error);
    presets = null;
  }
  let output;
  const selected = getSelectedAudioOutput();
  try {
    if (!navigator.mediaDevices?.enumerateDevices) throw new Error("liste indisponible");
    const devices = await navigator.mediaDevices.enumerateDevices();
    const device = devices.find(item => item.kind === "audiooutput" && item.deviceId === selected);
    output = device ? (device.label || (selected === "default" ? "Périphérique par défaut" : selected)) :
      selected === "default" ? "Périphérique par défaut (disponibilité non vérifiée)" : `Périphérique sélectionné indisponible : ${selected}`;
  } catch (error) {
    console.error("Vérification de la sortie audio impossible :", error);
    output = `Vérification impossible (${selected === "default" ? "périphérique par défaut" : selected})`;
  }
  const lines = [`Sortie audio : ${output}`, `Fichiers vérifiés : ${paths.length}`];
  if (missing.length) lines.push(`Fichiers introuvables :\n${missing.map(entry => `• ${entry.description}\n  ${entry.path}`).join("\n")}`);
  else lines.push("Aucun fichier manquant.");
  if (unknown.length) lines.push(`Fichiers non vérifiés :\n${unknown.map(entry => `• ${entry.description}\n  ${entry.path}`).join("\n")}`);
  if (!presets) lines.push("Sons prédéfinis non vérifiés.");
  else {
    const unavailable = ["Sonnerie.mp3", "Tonnerre.wav"].filter(name => presets[name] !== true);
    if (unavailable.length) lines.push(`Sons prédéfinis indisponibles ou non vérifiés :\n${unavailable.join("\n")}`);
  }
  return lines.join("\n\n");
}

async function showPreflight(activate = false) {
  if (preflightRunning) return false;
  preflightRunning = true;
  try {
    const report = await checkShowReadiness();
    if (activate) return await showConfirm(`${report}\n\nActiver le mode spectacle ?`);
    await showInfo(report);
    return false;
  } catch (error) {
    console.error("Vérification avant spectacle impossible :", error);
    await showInfo("Impossible de vérifier les fichiers avant le spectacle.");
    return false;
  } finally {
    preflightRunning = false;
  }
}

function applyShowMode(enabled) {
    showMode = enabled;
    document.body.classList.toggle("show-mode", enabled);
    const btnShowMode = document.getElementById("btnShowMode");
    if (btnShowMode) btnShowMode.setAttribute("aria-pressed", String(enabled));
    if (typeof refreshSamplerNames === "function") refreshSamplerNames();
    const menuShowModeText = document.getElementById("menuShowModeText");
    if (menuShowModeText) menuShowModeText.textContent = enabled
      ? "Quitter le mode spectacle"
      : "Activer le mode spectacle";
    writeStorage(STORAGE_KEYS.showMode, enabled);
  }

async function toggleShowMode() {
    closeMenus();

    if (!showMode) {
      if (await showPreflight(true)) applyShowMode(true);
      return;
    }

    if (
      await showConfirm(
        "Quitter le mode spectacle et réactiver l’édition ?",
      )
    ) {
      applyShowMode(false);
    }
  }

async function confirmQuit(action) {
    if (
      showMode &&
      !(await showConfirm(
        "Le mode spectacle est actif.\nQuitter l’application ?",
      ))
    ) {
      return;
    }

    action?.();
  }
