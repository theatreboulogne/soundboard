"use strict";

let buttonReorderGesture = null;
let suppressSoundButtonClick = false;

function refreshCustomButtons() {
  refreshSamplerNames();

  for (const id of CUSTOM_SOUND_IDS) {

const btn =
  document.getElementById(id);

if (!btn) continue;

const samplerPath =
  customSounds[currentPage]?.[id];
const hasSampler = !!samplerPath;
const isMissing =
  hasSampler && missingPaths.has(samplerPath);

btn.dataset.defaultTitle ??= btn.title;
btn.classList.toggle("missing", isMissing);
btn.title = isMissing
  ? `Fichier introuvable : ${samplerPath}`
  : btn.dataset.defaultTitle;

btn.style.borderColor =
  hasSampler && !isMissing
    ? "var(--accent)" // Sampler programmé
    : "var(--unprogrammed)";
  }
}

function refreshSamplerNames() {
  const elements = typeof document.querySelectorAll === "function"
    ? document.querySelectorAll(".sampler-name")
    : [];
  for (const element of elements) {
    const id = element.dataset.samplerId;
    const name = samplerNames[currentPage]?.[id] || SAMPLER_DEFAULT_NAMES[id];
    element.textContent = name;
    element.title = `${name} — cliquer pour renommer`;
    element.setAttribute("aria-label", `Renommer ${name}`);
    element.disabled = showMode;
  }
}

function updateButton(index) {

  const button = buttons[index];

  if (!button) return;

  const sound = sounds[index];

  const isMissing = Boolean(
sound?.path && missingPaths.has(sound.path)
  );

  const fileLabel =
button.parentElement?.querySelector(
  ".file-label"
);

  button.classList.toggle("missing", isMissing);
  fileLabel?.classList.toggle("missing", isMissing);
  button.title = isMissing
? `Fichier introuvable : ${sound.path}`
: sound?.shortcut ? `Raccourci : ${sound.shortcut}` : "";

  const playing = activeSounds.get(index);
  const isPlaying = playing?.button === button;
  const label = sound?.label || `Son ${index}`;
  if (isPlaying) {
    if (!playing.isVideo) {
      if (button.firstChild?.nodeType === 3) button.firstChild.nodeValue = label;
      else button.prepend(document.createTextNode(label));
    }
  } else {
    button.replaceChildren(document.createTextNode(label));
    button.dataset.elapsed = sound?.durationText || "Durée : --:--";
    button.dataset.remaining = "";
  }

  if (fileLabel) {
fileLabel.textContent = isMissing
  ? `⚠ Fichier introuvable : ${sound.fileName || sound.path}`
  : sound?.fileName ||
    "Aucun fichier";
if (sound?.shortcut) fileLabel.textContent += ` · Touche ${sound.shortcut}`;
  }
}

async function refreshMissingFiles() {
  if (typeof electronAPI?.checkMediaFiles !== "function") return;

  const checkId = ++missingCheckId;
  const paths = [
...Object.values(sounds).map((sound) => sound?.path),
...Object.values(customSounds[currentPage] ?? {}),
  ].filter((path) => typeof path === "string" && path);

  let results;
  try {
results = await electronAPI.checkMediaFiles([...new Set(paths)]);
  } catch (error) {
console.error("Vérification des fichiers impossible :", error);
return;
  }

  if (checkId !== missingCheckId) return;

  missingPaths.clear();
  for (const [path, exists] of Object.entries(results ?? {})) {
if (exists === false) missingPaths.add(path);
  }

  buttons.forEach((_, index) => updateButton(index));
  refreshCustomButtons();
}

function updateWindowSize() {

  if (typeof electronAPI?.resizeWindow !== "function") {
return;
  }

  const maxButtonWidth = 400;
  const minButtonWidth = 250;
  const gap = 15;

  const reservedWidth =
window.innerWidth <= 600
  ? 120
  : 160;

  const sideMargins = 40;

  const availableWidth = Math.max(
minButtonWidth,
window.innerWidth -
  reservedWidth -
  sideMargins
  );

  let columns = Math.min(
5,
Math.max(1, buttons.length)
  );

  while (
columns > 1 &&
columns * minButtonWidth +
  (columns - 1) * gap >
  availableWidth
  ) {
columns--;
  }

  const buttonWidth = Math.max(
minButtonWidth,
Math.min(
  maxButtonWidth,
  Math.floor(
    (
      availableWidth -
      (columns - 1) * gap
    ) / columns
  )
)
  );

  document.documentElement.style.setProperty(
"--button-width",
`${buttonWidth}px`
  );

  const fixedButtons =
document.querySelector(".fixed-buttons");

  const minHeight = fixedButtons
? Math.ceil(
    fixedButtons.scrollHeight + 100
  )
: 760;

  const contentHeight =
document.body.scrollHeight + 20;

  const maxHeight =
window.screen.availHeight - 50;

  const finalHeight = Math.min(
Math.max(
  contentHeight,
  minHeight
),
maxHeight
  );

  electronAPI.resizeWindow(
window.innerWidth,
Math.round(finalHeight)
  );
}

function setupButtonReordering() {
  document.addEventListener("pointermove", updateButtonReorder, { passive: false });
  document.addEventListener("pointerup", finishButtonReorder);
  document.addEventListener("pointercancel", cancelButtonReorder);
  window.addEventListener("blur", cancelButtonReorder);
}

function beginButtonReorder(event, button) {
  if (event.button !== 0 || showMode || activeSounds.size > 0) return;
  button.setPointerCapture?.(event.pointerId);
  buttonReorderGesture = {
    button,
    page: currentPage,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    dragging: false,
    target: null,
    afterTarget: false,
  };
}

function updateButtonReorder(event) {
  const gesture = buttonReorderGesture;
  if (!gesture || event.pointerId !== gesture.pointerId) return;
  if (gesture.page !== currentPage || showMode || activeSounds.size > 0) {
    cancelButtonReorder();
    return;
  }

  if (!gesture.dragging) {
    const distance = Math.hypot(
      event.clientX - gesture.startX,
      event.clientY - gesture.startY,
    );
    if (distance < 6) return;
    gesture.dragging = true;
    gesture.button.parentElement.classList.add("reordering");
    document.body.classList.add("reordering-buttons");
  }

  event.preventDefault();
  const target = document.elementFromPoint(event.clientX, event.clientY)
    ?.closest(".sound-container");
  if (!target || target.parentElement !== grid) {
    clearButtonDropTarget(gesture);
    return;
  }

  clearButtonDropTarget(gesture);
  gesture.target = target;
  const rect = target.getBoundingClientRect();
  const sameRow = event.clientY >= rect.top && event.clientY <= rect.bottom;
  gesture.afterTarget = sameRow
    ? event.clientX >= rect.left + rect.width / 2
    : event.clientY >= rect.top + rect.height / 2;
  target.classList.add("drop-target");
}

function clearButtonDropTarget(gesture) {
  gesture.target?.classList.remove("drop-target");
  gesture.target = null;
}

function cancelButtonReorder() {
  const gesture = buttonReorderGesture;
  if (!gesture) return;
  clearButtonDropTarget(gesture);
  gesture.button.parentElement?.classList.remove("reordering");
  document.body.classList.remove("reordering-buttons");
  buttonReorderGesture = null;
}

function finishButtonReorder(event) {
  const gesture = buttonReorderGesture;
  if (!gesture || event.pointerId !== gesture.pointerId) return;

  if (gesture.dragging) {
    updateButtonReorder(event);
    const fromIndex = buttons.indexOf(gesture.button);
    const targetButton = gesture.target?.querySelector(".sound-btn");
    const targetIndex = buttons.indexOf(targetButton);
    let destination = targetIndex;
    if (gesture.afterTarget) destination++;
    if (fromIndex < destination) destination--;

    cancelButtonReorder();
    suppressSoundButtonClick = true;
    setTimeout(() => { suppressSoundButtonClick = false; }, 0);
    if (targetIndex >= 0 && destination >= 0) {
      reorderSoundButtons(fromIndex, destination).catch(error => {
        console.error("Impossible de déplacer le bouton son :", error);
        showInfo("Impossible de déplacer le bouton son.");
      });
    }
    return;
  }

  buttonReorderGesture = null;
}

async function reorderSoundButtons(fromIndex, toIndex) {
  if (showMode || activeSounds.size > 0 ||
      fromIndex < 0 || toIndex < 0 ||
      fromIndex >= buttons.length || toIndex >= buttons.length ||
      fromIndex === toIndex) return false;

  const previousSounds = { ...sounds };
  const order = buttons.map((_, index) => index);
  const [movedIndex] = order.splice(fromIndex, 1);
  order.splice(toIndex, 0, movedIndex);

  for (const key of Object.keys(sounds)) delete sounds[key];
  order.forEach((oldIndex, newIndex) => {
    sounds[newIndex] = previousSounds[oldIndex];
  });

  let saved;
  try {
    saved = saveLocalConfig();
  } catch (error) {
    console.error("Impossible d’enregistrer le nouvel ordre des boutons :", error);
  }
  if (!saved) {
    for (const key of Object.keys(sounds)) delete sounds[key];
    Object.assign(sounds, previousSounds);
    pages[currentPage] = { ...previousSounds };
    await showInfo("L’ordre des boutons n’a pas pu être enregistré.");
    return false;
  }

  const reorderedButtons = order.map(index => buttons[index]);
  buttons.splice(0, buttons.length, ...reorderedButtons);
  buttons.forEach((button, index) => {
    button.dataset.soundIndex = String(index);
  });
  grid.replaceChildren(...buttons.map(button => button.parentElement));
  return true;
}

function createButton(index) {
    const container = document.createElement("div");
    container.className = "sound-container";

    const button = document.createElement("button");
    button.className = "sound-btn";
    button.type = "button";
    button.dataset.soundIndex = String(index);
    button.addEventListener("pointerdown", event => beginButtonReorder(event, button));
    button.addEventListener("click", event => {
      if (suppressSoundButtonClick) {
        event.preventDefault();
        return;
      }
      playSound(Number(button.dataset.soundIndex), button);
    });
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (showMode) return;
      const index = Number(button.dataset.soundIndex);
      electronAPI?.showButtonMenu?.(index, sounds[index]?.fadeIn === true);
    });

    const fileLabel = document.createElement("div");
    fileLabel.className = "file-label";

    container.append(button, fileLabel);
    grid.appendChild(container);
    buttons[index] = button;
    updateButton(index);
  }

function ensureButtonExists(index) {
    while (buttons.length <= index) {
      createButton(buttons.length);
    }
  }

function rebuildButtonsFromConfig() {
    grid.replaceChildren();
    buttons.length = 0;

    const indexes = Object.keys(sounds)
      .map(Number)
      .filter((index) => Number.isInteger(index) && index >= 0);

    const count = indexes.length;
    for (let index = 0; index < count; index++) {
      createButton(index);
    }

    updateWindowSize();
  }

function addNewSoundButton() {
    if (showMode) return;
    if (buttons.length >= MAX_SOUND_BUTTONS) {
      showInfo(`Nombre maximal de boutons atteint (${MAX_SOUND_BUTTONS}).`).catch(console.error);
      return;
    }

    const index = buttons.length;
    createButton(index);
    updateWindowSize();
  }
