"use strict";

async function handleMenuAction({ action, index } = {}) {

    if (showMode) return;

    if (!Number.isInteger(index) || index < 0) return;

    if (!buttons[index]) {
      await showInfo("Ce bouton n’existe plus sur la page courante.");
      return;
    }

    if (action === "choose") {
      try {
        const file = await chooseAndValidateFile(electronAPI?.chooseAudioFile);
        if (!file) return;

        const existingSound = sounds[index];
        sounds[index] = {
          path: file.path,
          fileName: file.fileName,
          label: file.fileName.replace(/\.[^/.]+$/, ""),
          ...(existingSound?.shortcut ? { shortcut: existingSound.shortcut } : {}),
          ...(existingSound?.fadeIn === true ? { fadeIn: true } : {}),
        };

        updateButton(index);
        saveLocalConfig();
        loadDurations();
        return;
      } catch (error) {
        console.error("Erreur lors du choix du fichier :", error);
        await showInfo("Impossible de sélectionner ce fichier.");
        return;
      }
    }

    if (action === "toggleFadeIn") {
      const sound = sounds[index];
      if (!sound?.path) {
        await showInfo("Choisissez d’abord un fichier pour ce bouton.");
        return;
      }

      const wasEnabled = sound.fadeIn === true;
      if (wasEnabled) delete sound.fadeIn;
      else sound.fadeIn = true;

      if (!saveLocalConfig()) {
        if (wasEnabled) sound.fadeIn = true;
        else delete sound.fadeIn;
        pages[currentPage] = { ...sounds };
        await showInfo("Le réglage du fondu d’entrée n’a pas pu être enregistré.");
      }
      return;
    }

    if (action === "rename") {
      if (typeof electronAPI?.renameLabel !== "function") return;

      const page = currentPage;
      const sound = sounds[index];
      const label = await electronAPI.renameLabel(
        sound?.label || `Son ${index}`,
      );

      if (typeof label !== "string" || !label.trim()) return;
      if (currentPage !== page || sounds[index] !== sound) {
        await showInfo("Le bouton a changé ; le libellé n’a pas été enregistré.");
        return;
      }

      sounds[index] ??= { path: "", fileName: "", label: "" };
      sounds[index].label = label.trim();
      updateButton(index);
      if (!saveLocalConfig()) await showInfo("Le libellé n’a pas pu être enregistré.");
      return;
    }

    if (action === "shortcut") {
      const sound = sounds[index];
      if (!sound?.path) {
        await showInfo("Choisissez d’abord un fichier pour ce bouton.");
        return;
      }
      const page = currentPage;
      const value = await showPrompt("Raccourci : saisissez une lettre de A à Z. Laissez vide pour le supprimer.", sound.shortcut || "");
      if (value === null) return;
      if (currentPage !== page || sounds[index] !== sound) {
        await showInfo("Le bouton a changé ; le raccourci n’a pas été enregistré.");
        return;
      }
      const shortcut = value.trim().toUpperCase();
      if (shortcut && !/^[A-Z]$/.test(shortcut)) {
        await showInfo("Le raccourci doit être une seule lettre de A à Z.");
        return;
      }
      if (shortcut && Object.entries(sounds).some(([key, item]) =>
        Number(key) !== index && item?.shortcut === shortcut)) {
        await showInfo("Cette lettre est déjà attribuée à un autre son de cette page.");
        return;
      }
      if (shortcut) sound.shortcut = shortcut;
      else delete sound.shortcut;
      updateButton(index);
      if (!saveLocalConfig()) await showInfo("Le raccourci n’a pas pu être enregistré.");
      return;
    }

    if (action === "clip") {
      const sound = sounds[index];
      if (!sound?.path) {
        await showInfo("Choisissez d’abord un fichier pour ce bouton.");
        return;
      }
      const page = currentPage;
      let clip;
      try {
        clip = await showClipEditor(sound);
      } catch (error) {
        console.error("Impossible d’ouvrir l’éditeur d’extrait :", error);
        await showInfo("Impossible d’ouvrir l’éditeur d’extrait.");
        return;
      }
      if (!clip) return;
      if (currentPage !== page || sounds[index] !== sound) {
        await showInfo("Le bouton a changé ; l’extrait n’a pas été enregistré.");
        return;
      }
      if (clip.full) delete sound.clip;
      else sound.clip = { start: clip.start, end: clip.end };
      sound.durationText = `Durée : ${formatTime(clip.full ? clip.duration : clip.end - clip.start)}`;
      const saved = saveLocalConfig();
      if (!activeSounds.has(index)) updateButton(index);
      if (!saved) {
        await showInfo("L’extrait a été modifié, mais il n’a pas pu être enregistré et risque d’être perdu à la fermeture.");
      }
      return;
    }

    if (action === "delete") {
      if (!(await showConfirm("Supprimer ce bouton ?"))) return;

      for (const playingIndex of [...activeSounds.keys()]) {
        if (playingIndex >= index) stopSound(playingIndex);
      }

      // Décaler les entrées afin de conserver des index continus.
      for (let i = index; i < buttons.length - 1; i++) {
        if (sounds[i + 1] === undefined) {
          delete sounds[i];
        } else {
          sounds[i] = sounds[i + 1];
        }
        updateButton(i);
      }

      const lastIndex = buttons.length - 1;
      delete sounds[lastIndex];
      buttons[lastIndex]?.parentElement?.remove();
      buttons.pop();

      saveLocalConfig();
      updateWindowSize();
      return;
    }

    if (action === "reset") {
      stopSound(index);
      delete sounds[index];
      updateButton(index);
      saveLocalConfig();
    }
  }

function getPageLabel(pageId) {
    return pageMeta.find((page) => page.id === pageId)?.label ?? pageId;
  }

function renderPageSelector() {
    // Plus de label dans #pageSelector – mise à jour déléguée à updatePageSelector
    updatePageSelector();
  }

function updatePageSelector() {
    // Rien à mettre à jour dans le DOM principal – conservé pour compatibilité
  }

const PAGE_ICONS = ["🎭", "🎬", "🎵", "🎶", "🎤", "🎧", "🎹", "🎸", "🥁", "🎺", "🎻", "🎷", "🔔", "🎪", "🎨", "🌟", "🔥", "🌙", "☀️", "⭐", "🌈", "🎯", "🎲", "🎁", "🎈", "🎉", "🚀", "🌸", "🍀", "🦋", "🐱", "🦊", "🐼", "🎃", "👑", "💡", "📣", "🎩", "🕯️", "🌊"];
const PAGE_ICON_PREFIX = /^\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*\s*/u;

function stripPageIcon(label) {
    return String(label ?? "").trim().replace(PAGE_ICON_PREFIX, "");
  }

function labelWithRandomIcon(name, ignoredPageId) {
    const text = stripPageIcon(normalizePageLabel(name));
    if (!text) return "";
    const used = new Set(
      pageMeta.filter((p) => p.id !== ignoredPageId).map((p) => PAGE_ICON_PREFIX.exec(p.label)?.[0].trim()),
    );
    const available = PAGE_ICONS.filter((icon) => !used.has(icon));
    const choices = available.length ? available : PAGE_ICONS;
    const icon = choices[Math.floor(Math.random() * choices.length)];
    return normalizePageLabel(`${icon} ${text.slice(0, Math.max(1, PAGE_LABEL_MAX_LENGTH - icon.length - 1))}`);
  }

async function renamePage(pageId) {
    if (showMode) return;

    const page = pageMeta.find((p) => p.id === pageId);
    if (!page) return;

    const value = await showPrompt("Renommer la page", stripPageIcon(page.label));
    const label = labelWithRandomIcon(value, pageId);
    if (!label) return;

    page.label = label;
    savePageMeta();
    renderPageSelector();
  }

async function createPage() {
    closeMenus();
    if (showMode) return;

    if (pageMeta.length >= MAX_PAGES) {
      await showInfo(`Nombre maximal de pages atteint (${MAX_PAGES}).`);
      return;
    }

    let n = pageMeta.length + 1;
    while (pageMeta.some((p) => p.id === `page-${n}`)) n++;

    const id = `page-${n}`;
    const value = await showPrompt("Nouvelle page", `Page ${pageMeta.length + 1}`);
    const label = labelWithRandomIcon(value);
    if (!label) return;

    pageMeta.push({ id, label });
    pages[id] = {};
    customSounds[id] = emptyCustomPage();
    samplerNames[id] = emptySamplerNames();
    savePageMeta();
    saveLocalConfig();
    renderPageSelector();
    switchPage(id);
  }

function switchPage(pageName) {
    if (!pageMeta.some((p) => p.id === pageName) || pageName === currentPage) return;

    saveLocalConfig();
    stopCurrentSound();
    stopPresetSound();

    currentPage = pageName;
    sounds = pages[currentPage];
    updatePageSelector();
refreshCustomButtons();
    rebuildButtonsFromConfig();
    loadDurations();
  }

function closeMenus() {
    document.getElementById("fileMenu").style.display = "none";
    document.getElementById("settingsMenu").style.display = "none";
    document.getElementById("themeMenu").style.display = "none";
    document.getElementById("menuThemes").setAttribute("aria-expanded", "false");
    document.getElementById("pagesMenu").style.display = "none";
    document.getElementById("pagesSelectMenu").style.display = "none";
    document.getElementById("pagesDeleteMenu").style.display = "none";
    document.getElementById("helpMenu").style.display = "none";
  }

function hasActivePlayback() {
    return activeSounds.size > 0 || activeSamplers.size > 0 || activeClipPreview;
  }

function updateSettingsAvailability() {
    const disabled = hasActivePlayback();
    for (const id of ["menuSimultaneousButtons", "menuSimultaneousSamplers"]) {
      const entry = document.getElementById(id);
      entry.setAttribute("aria-disabled", String(disabled));
      entry.title = disabled ? "Arrêtez les lectures pour modifier ce réglage." : "";
    }
  }

function updatePlaybackSettingsMenu() {
    const settings = getPlaybackSettings();
    for (const [id, key] of [
      ["menuSimultaneousButtons", "simultaneousButtons"],
      ["menuSimultaneousSamplers", "simultaneousSamplers"],
    ]) {
      const entry = document.getElementById(id);
      entry.setAttribute("aria-checked", String(settings[key]));
      entry.querySelector(".menu-icon").textContent = settings[key] ? "☑" : "☐";
    }
  }

function toggleThemesSubmenu() {
    const submenu = document.getElementById("themeMenu");
    const trigger = document.getElementById("menuThemes");
    const opening = submenu.style.display !== "block";
    submenu.style.display = opening ? "block" : "none";
    trigger.setAttribute("aria-expanded", String(opening));
    if (opening) {
      const rect = trigger.getBoundingClientRect();
      const menuRect = submenu.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      
      // Position horizontale : à droite du déclencheur, ou à gauche si pas assez de place
      let left = rect.right + menuRect.width <= viewportWidth
        ? rect.right : Math.max(0, rect.left - menuRect.width);
      
      // Position verticale : en dessous du déclencheur, mais éviter le débordement
      let top = rect.top;
      if (top + menuRect.height > viewportHeight) {
        top = Math.max(0, viewportHeight - menuRect.height - 10);
      }
      
      submenu.style.left = `${left}px`;
      submenu.style.top = `${top}px`;
    }
  }

function renderSelectPageMenu() {
    const submenu = document.getElementById("pagesSelectMenu");
    submenu.replaceChildren();

    for (const page of pageMeta) {
      const entry = document.createElement("div");
      entry.className = "menu-entry";
      entry.setAttribute("role", "button");
      entry.tabIndex = 0;

      const icon = document.createElement("span");
      icon.className = "menu-icon";
      icon.textContent = page.id === currentPage ? "✓" : "";

      const text = document.createElement("span");
      text.className = "menu-text";
      text.textContent = page.label;

      entry.append(icon, text);
      entry.addEventListener("click", () => {
        closeMenus();
        switchPage(page.id);
      });
      entry.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          entry.click();
        }
      });
      submenu.append(entry);
    }
  }

function toggleSelectPageSubmenu() {
    const submenu = document.getElementById("pagesSelectMenu");
    if (submenu.style.display === "block") {
      submenu.style.display = "none";
      return;
    }

    renderSelectPageMenu();
    submenu.style.display = "block";
    
    const rect = document.getElementById("menuSelectPageSub").getBoundingClientRect();
    const menuRect = submenu.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // Position horizontale : à droite du déclencheur, ou à gauche si pas assez de place
    let left = rect.right + menuRect.width <= viewportWidth
      ? rect.right : Math.max(0, rect.left - menuRect.width);
    
    // Position verticale : en dessous du déclencheur, mais éviter le débordement
    let top = rect.top;
    if (top + menuRect.height > viewportHeight) {
      top = Math.max(0, viewportHeight - menuRect.height - 10);
    }
    
    submenu.style.left = `${left}px`;
    submenu.style.top = `${top}px`;
  }

function renderDeletePageMenu() {
    const submenu = document.getElementById("pagesDeleteMenu");
    submenu.replaceChildren();

    for (const page of pageMeta) {
      const entry = document.createElement("div");
      entry.className = "menu-entry edit-only";
      entry.setAttribute("role", "button");
      entry.tabIndex = 0;

      const icon = document.createElement("span");
      icon.className = "menu-icon";
      icon.textContent = "🗑️";

      const text = document.createElement("span");
      text.className = "menu-text";
      text.textContent = page.label;

      entry.append(icon, text);
      entry.addEventListener("click", () => {
        closeMenus();
        deletePage(page.id);
      });
      entry.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          entry.click();
        }
      });
      submenu.append(entry);
    }
  }

function toggleDeletePageSubmenu() {
    const submenu = document.getElementById("pagesDeleteMenu");
    if (submenu.style.display === "block") {
      submenu.style.display = "none";
      return;
    }

    renderDeletePageMenu();
    submenu.style.display = "block";
    
    const rect = document.getElementById("menuDeletePageSub").getBoundingClientRect();
    const menuRect = submenu.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // Position horizontale : à droite du déclencheur, ou à gauche si pas assez de place
    let left = rect.right + menuRect.width <= viewportWidth
      ? rect.right : Math.max(0, rect.left - menuRect.width);
    
    // Position verticale : en dessous du déclencheur, mais éviter le débordement
    let top = rect.top;
    if (top + menuRect.height > viewportHeight) {
      top = Math.max(0, viewportHeight - menuRect.height - 10);
    }
    
    submenu.style.left = `${left}px`;
    submenu.style.top = `${top}px`;
  }

async function deletePage(pageId) {
    if (showMode) return;

    if (pageMeta.length <= 1) {
      await showInfo("Impossible de supprimer la dernière page.");
      return;
    }

    const index = pageMeta.findIndex((p) => p.id === pageId);
    if (index < 0) return;

    if (
      !(await showConfirm(
        `Supprimer la page « ${pageMeta[index].label} » et tout son contenu ?`,
      ))
    ) {
      return;
    }

    const wasCurrent = pageId === currentPage;

    if (wasCurrent) {
      stopCurrentSound();
      stopPresetSound();
    } else {
      saveLocalConfig();
    }

    pageMeta.splice(index, 1);
    delete pages[pageId];
    delete customSounds[pageId];
    delete samplerNames[pageId];

    if (wasCurrent) {
      currentPage = pageMeta[Math.min(index, pageMeta.length - 1)].id;
      sounds = pages[currentPage];
    }

    savePageMeta();
    savePages();
    saveCustomSounds();
    saveSamplerNames();
    renderPageSelector();

    if (wasCurrent) {
      refreshCustomButtons();
      rebuildButtonsFromConfig();
      loadDurations();
    }
  }

function toggleMenu(menuId, button) {
    const menu = document.getElementById(menuId);
    const wasOpen = menu.style.display === "block";

    closeMenus();

    if (!wasOpen) {
      const rect = button.getBoundingClientRect();
      menu.style.display = "block";
      
      // Calculer la position avec vérification des débordements
      const menuRect = menu.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      
      // Position horizontale : aligner à gauche du bouton, mais éviter le débordement à droite
      let left = rect.left;
      if (left + menuRect.width > viewportWidth) {
        left = Math.max(0, viewportWidth - menuRect.width - 10);
      }
      
      // Position verticale : en dessous du bouton, mais éviter le débordement en bas
      let top = rect.bottom;
      if (top + menuRect.height > viewportHeight) {
        top = Math.max(0, viewportHeight - menuRect.height - 10);
      }
      
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }
  }

function setupMenus() {
    const fileMenuButton = document.getElementById("fileMenuBtn");
    const settingsMenuButton = document.getElementById("settingsMenuBtn");
    const helpMenuButton = document.getElementById("helpMenuBtn");
    const pagesMenuButton = document.getElementById("pagesMenuBtn");

    pagesMenuButton.addEventListener("click", () =>
      toggleMenu("pagesMenu", pagesMenuButton),
    );
    fileMenuButton.addEventListener("click", () =>
      toggleMenu("fileMenu", fileMenuButton),
    );
    const deleteSub = document.getElementById("menuDeletePageSub");
    deleteSub.addEventListener("click", toggleDeletePageSubmenu);
    deleteSub.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleDeletePageSubmenu();
      }
    });
    const selectSub = document.getElementById("menuSelectPageSub");
    selectSub.addEventListener("click", toggleSelectPageSubmenu);
    selectSub.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleSelectPageSubmenu();
      }
    });
    settingsMenuButton.addEventListener("click", () => {
      updatePlaybackSettingsMenu();
      toggleMenu("settingsMenu", settingsMenuButton);
    });
    const themesEntry = document.getElementById("menuThemes");
    themesEntry.addEventListener("click", toggleThemesSubmenu);
    for (const [id, key] of [
      ["menuSimultaneousButtons", "simultaneousButtons"],
      ["menuSimultaneousSamplers", "simultaneousSamplers"],
    ]) {
      const entry = document.getElementById(id);
      entry.addEventListener("click", async () => {
        if (hasActivePlayback()) return;
        const settings = getPlaybackSettings();
        settings[key] = !settings[key];
        if (!writeStorage(STORAGE_KEYS.simultaneousPlayback, settings)) {
          await showInfo("Impossible d’enregistrer le réglage de lecture simultanée.");
          return;
        }
        updatePlaybackSettingsMenu();
      });
    }
    for (const entry of [themesEntry, document.getElementById("menuSimultaneousButtons"), document.getElementById("menuSimultaneousSamplers")]) {
      entry.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          entry.click();
        }
      });
    }
    helpMenuButton.addEventListener("click", () =>
      toggleMenu("helpMenu", helpMenuButton),
    );

    for (const button of [fileMenuButton, settingsMenuButton, pagesMenuButton, helpMenuButton]) {
      button.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          button.click();
        }
      });
    }

    document.addEventListener("click", (event) => {
      if (
        !event.target.closest(".app-menu") &&
        !event.target.closest(".dropdown-menu")
      ) {
        closeMenus();
      }
    });

    const actions = {
      menuNewSound: () => electronAPI?.newSound?.(),
      menuDeleteLast: () => electronAPI?.deleteLast?.(),
 menuNewPage: () => createPage(),
 menuResetPage: () => resetCurrentPage(),
      menuReset: () => electronAPI?.resetAll?.(),
      menuImport: () => electronAPI?.importConfigMenu?.(),
      menuExport: () => electronAPI?.exportConfigMenu?.(),
      menuExportPortable: () => exportCompleteBackup(),
      menuImportPortable: () => importCompleteBackup(),
      menuAbout: () => electronAPI?.showAbout?.(),
      menuPreflight: () => showPreflight(),
      menuShowMode: () => toggleShowMode(),
      menuQuit: () => confirmQuit(electronAPI?.quitApp),
    };

    for (const [id, action] of Object.entries(actions)) {
      document.getElementById(id).addEventListener("click", () => {
        closeMenus();
        action();
      });

      document.getElementById(id).addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.currentTarget.click();
        }
      });
    }

    document.querySelectorAll(".theme-entry").forEach((entry) => {
      const chooseTheme = () => {
        applyTheme(entry.dataset.theme);
        closeMenus();
      };

      entry.addEventListener("click", chooseTheme);
      entry.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          chooseTheme();
        }
      });
    });

    const helpModal = document.getElementById("helpModal");
    const openHelp = () => {
      closeMenus();
      helpModal.classList.add("is-open");
      document.getElementById("helpClose").focus();
    };
    const closeHelp = () => {
      helpModal.classList.remove("is-open");
      helpMenuButton.focus();
    };

    document.getElementById("menuOpenHelp").addEventListener("click", openHelp);
    document.getElementById("menuOpenHelp").addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openHelp();
      }
    });
    document.getElementById("helpClose").addEventListener("click", closeHelp);
    helpModal.addEventListener("click", (event) => {
      if (event.target === helpModal) closeHelp();
    });
  }

function setupWindowControls() {
    document.getElementById("minBtn").addEventListener("click", () =>
      electronAPI?.minimizeWindow?.(),
    );
    document.getElementById("maxBtn").addEventListener("click", () =>
      electronAPI?.maximizeWindow?.(),
    );
    document.getElementById("closeBtn").addEventListener("click", () =>
      confirmQuit(electronAPI?.closeWindow),
    );
  }

function setupPresetButtons() {
    const presets = [
      ["btnPreset1", "Sonnerie.mp3"],
      ["btnPreset2", "Tonnerre.wav"],
      ];

    for (const [buttonId, fileName] of presets) {
      document.getElementById(buttonId).addEventListener("click", () => {
        playPresetSound(buttonId, fileName);
      });
    }
  }
