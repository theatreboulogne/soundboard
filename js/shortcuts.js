"use strict";

function addStopBanner(button) {

  button.querySelector(".stop-banner")?.remove();

  const banner =
document.createElement("div");

  banner.className =
"stop-banner";

  banner.textContent = "STOP";

  button.appendChild(banner);
}

function setupKeyboardShortcuts() {

  document.addEventListener("keydown", event => {

const target = event.target;

if (!event.repeat && !event.altKey && !event.metaKey &&
    target instanceof HTMLElement &&
    !target.isContentEditable && !target.matches("input, textarea, select") &&
    !document.querySelector("#clipDialog.is-open, #customDialogOverlay.is-open, #helpModal.is-open, .export-modal-overlay")) {
  let shortcut = null;
  if (event.key === "F1" && !event.ctrlKey && !event.shiftKey) shortcut = "F1";
  else if (event.ctrlKey && /^[a-z]$/i.test(event.key)) {
    shortcut = `Ctrl+${event.shiftKey ? "Maj+" : ""}${event.key.toUpperCase()}`;
  }
  if (shortcut) {
    const action = document.querySelector(`[data-menu-shortcut="${shortcut}"]`);
    if (action) {
      event.preventDefault();
      if (!showMode || !action.classList.contains("edit-only")) action.click();
      return;
    }
  }
}

if (!event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat &&
    target instanceof HTMLElement &&
    !target.isContentEditable && !target.matches("input, textarea, select") &&
    !document.querySelector("#clipDialog.is-open, #customDialogOverlay.is-open, #helpModal.is-open, .export-modal-overlay") &&
    /^[a-z]$/i.test(event.key)) {
  const shortcut = event.key.toUpperCase();
  const entry = Object.entries(sounds).find(([, sound]) => sound?.path && sound.shortcut === shortcut);
  if (entry && buttons[Number(entry[0])]) {
    event.preventDefault();
    buttons[Number(entry[0])].click();
    return;
  }
}

const isEditable =
  target instanceof HTMLElement &&
  (
    target.isContentEditable ||
    target.matches(
      "input, textarea, select, button"
    )
  );

if (
  event.ctrlKey ||
  event.altKey ||
  event.metaKey ||
  event.repeat ||
  isEditable
) {
  return;
}

if (event.key === "Escape") {
  const helpModal = document.getElementById("helpModal");
  if (helpModal && helpModal.classList.contains("is-open")) {
    helpModal.classList.remove("is-open");
    document.getElementById("helpMenuBtn").focus();
    return;
  }
  closeMenus();
  stopCurrentSound();
  stopPresetSound();
  return;
}

let buttonId = null;

switch (event.key) {

  case "0":
  case "Insert":
    buttonId = "btnPreset1";
    break;

  case "1":
  case "End":
    buttonId = "btnPreset2";
    break;

  case "2":
    buttonId = "btnCustom1";
    break;

  case "3":
  case "PageDown":
    buttonId = "btnCustom2";
    break;

  case "4":
    buttonId = "btnCustom3";
    break;

  case "5":
  case "Clear":
    buttonId = "btnCustom4";
    break;

  case "6":
    buttonId = "btnCustom5";
    break;
}

if (!buttonId) {
  return;
}

event.preventDefault();

const btn =
  document.getElementById(buttonId);

if (btn) {
  btn.click();
}
  });
}

function setupElectronEvents() {
    if (!electronAPI) return;

    electronAPI.onNewSound?.(addNewSoundButton);
    electronAPI.onDeleteLastButton?.(deleteLastButton);
    electronAPI.onMenuImport?.(loadConfig);
    electronAPI.onMenuExport?.(saveConfig);
    electronAPI.onMenuReset?.(resetAllButtons);
    electronAPI.onMenuAction?.(handleMenuAction);
  }

function hideSplashScreen() {
    const splash = document.getElementById("splashScreen");

    window.setTimeout(() => {
      splash.style.opacity = "0";
      window.setTimeout(() => splash.remove(), 500);
    }, 1000);
  }

