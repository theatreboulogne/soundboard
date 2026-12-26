# structure — Soundboard

## Référence des fonctions par fichier

### js/state.js
- **Rôle** : Déclarations de constantes, clés de stockage, thèmes, variables d'état global.
- **Constantes clés** :
  - `DEFAULT_PAGES`, `MAX_PAGES`, `MAX_SOUND_BUTTONS`, `PAGE_LABEL_MAX_LENGTH`
  - `STORAGE_KEYS` (pages, pageMeta, legacyConfig, customSounds, samplerNames, theme, showMode, audioOutput, fadeDuration, simultaneousPlayback)
  - `THEMES` (violet, blue, green, orange, gold, cyan, dark, light)
  - `AUDIO_EXTENSIONS`, `ALLOWED_EXTENSIONS`
  - `CUSTOM_SOUND_IDS` (btnCustom1–5), `SAMPLER_DEFAULT_NAMES`, `SAMPLER_IDS`
- **Variables globales** :
  - `grid` (DOM), `buttons[]`, `pageMeta[]`, `pages{}`, `currentPage`, `sounds{}`
  - `customSounds{}`, `samplerNames{}`
  - `activeSounds` (Map), `activeSamplers` (Map), `activeClipPreview` (bool)
  - `showMode` (bool), `missingPaths` (Set), `missingCheckId` (number)
- **Fonctions** : Aucune (déclarations pures).

---

### js/storage.js
- **Rôle** : Lecture/écriture localStorage, gestion thèmes, normalisation config, utilitaires.
- **Fonctions** :
  - `readStorage(key, fallback)` — lit localStorage avec JSON.parse
  - `writeStorage(key, value)` — écrit localStorage avec JSON.stringify
  - `getPlaybackSettings()` — retourne {simultaneousButtons, simultaneousSamplers}
  - `applyTheme(themeName, persist)` — applique les variables CSS du thème
  - `loadTheme()` — charge le thème depuis electronAPI ou localStorage
  - `normalizeSoundConfig(config)` — normalise un objet de configuration de sons
  - `emptyCustomPage()` — retourne {btnCustom1: null, ...}
  - `normalizePageLabel(value)` — nettoie un libellé de page
  - `loadPageMeta()` — charge les métadonnées de pages
  - `savePageMeta()` — sauvegarde pageMeta
  - `loadPages()` — charge toutes les pages (ou legacy)
  - `savePages()` — sauvegarde toutes les pages
  - `saveLocalConfig()` — sauvegarde page courante + legacy
  - `loadCustomSounds()` — charge les samplers personnalisés
  - `saveCustomSounds()` — sauvegarde customSounds
  - `emptySamplerNames()` — retourne les noms par défaut
  - `normalizeSamplerNameMap(saved)` — normalise un map de noms de samplers
  - `loadSamplerNames()` — charge les noms de samplers
  - `saveSamplerNames()` — sauvegarde samplerNames
  - `getExtension(fileName)` — extrait l'extension d'un nom de fichier
  - `isAllowedMediaFile(file)` — vérifie si le fichier est autorisé
  - `makeFileUrl(filePath)` — convertit un chemin en URL file:///
  - `formatTime(seconds)` — formate en MM:SS
- **Variable locale** : `themeSaveWarningShown`

---

### js/buttons.js
- **Rôle** : Création, mise à jour, réorganisation des boutons son.
- **Variables locales** : `buttonReorderGesture`, `suppressSoundButtonClick`
- **Fonctions** :
  - `refreshCustomButtons()` — met à jour l'apparence des boutons sampler
  - `refreshSamplerNames()` — met à jour les libellés des samplers
  - `updateButton(index)` — met à jour un bouton son (label, durée, état)
  - `refreshMissingFiles()` — vérifie quels fichiers sont manquants
  - `updateWindowSize()` — redimensionne la fenêtre Electron
  - `setupButtonReordering()` — attache les écouteurs de drag & drop
  - `beginButtonReorder(event, button)` — démarre le geste de réorganisation
  - `updateButtonReorder(event)` — met à jour la position pendant le drag
  - `clearButtonDropTarget(gesture)` — retire le surbrillance de destination
  - `cancelButtonReorder()` — annule le drag en cours
  - `finishButtonReorder(event)` — termine le drag et applique le déplacement
  - `reorderSoundButtons(fromIndex, toIndex)` — réordonne les boutons dans le modèle
  - `createButton(index)` — crée un bouton DOM et l'ajoute à la grille
  - `ensureButtonExists(index)` — crée les boutons manquants jusqu'à l'index
  - `rebuildButtonsFromConfig()` — reconstruit tous les boutons depuis `sounds`

---

### js/playback.js
- **Rôle** : Lecture/arrêt des sons, samplers, vidéos, extraits (clips), progressions.
- **Fonctions** :
  - `fadeOutCurrentSounds()` — fondu sortant sur tous les sons actifs
  - `stopSound(index)` — arrête un son actif par index
  - `stopCurrentSound()` — arrête tous les sons actifs
  - `updateProgress(media, button, progressBar, clip, index)` — met à jour la barre de progression
  - `waitForMediaEvent(media, eventName, signal)` — promesse sur événement média
  - `setupClipBoundary(media, getEnd, isCurrent, stop, signal)` — gère les bornes d'extrait
  - `seekClipStart(media, start, signal, isCurrent)` — positionne le début d'extrait
  - `prepareClipPlayback(media, clip, isCurrent, stop)` — prépare la lecture d'un extrait
  - `playVideo(videoPath, buttonElement, index, clip, fadeIn)` — lance une vidéo
  - `playSound(index, buttonElement)` — lance un son (audio ou vidéo)
  - `startSoundPlayback(index, button, media, clip, isVideo, fadeIn)` — démarrage effectif
  - `loadDurations()` — charge les durées de tous les sons de la page
  - `stopPresetSound()` — arrête tous les samplers actifs
  - `stopSampler(id)` — arrête un sampler par ID
  - `playPresetSound(buttonId, fileName)` — lance un son prédéfini
  - `playSampler(id, getUrl)` — lance un sampler

---

### js/samplers.js
- **Rôle** : Configuration et interaction des samplers personnalisés.
- **Fonctions** :
  - `renameSampler(id)` — renomme un sampler
  - `configureCustomSound(id, button)` — choisit un fichier pour un sampler
  - `setupCustomSounds()` — attache les écouteurs sur les boutons sampler

---

### js/config.js
- **Rôle** : Actions de configuration (création, suppression, réinitialisation, import/export de pages et sauvegardes complètes).
- **Fonctions** :
  - `deleteLastButton()` — supprime le dernier bouton de la page courante
  - `resetAllButtons()` — réinitialise tous les sons et samplers de toutes les pages
  - `exportCompleteBackup()` — exporte une sauvegarde complète (fichiers + config)
  - `importCompleteBackup()` — importe une sauvegarde complète
  - `saveConfig()` — exporte la page courante dans un fichier .json
  - `loadConfig()` — importe une page depuis un fichier .json
  - `resetCurrentPage()` — réinitialise uniquement la page courante

---

### js/dialogs.js
- **Rôle** : Boîtes de dialogue personnalisées (info, confirmation, saisie, choix fichier, renommage).
- **Fonctions** :
  - `showInfo(message)` — affiche une boîte d'information (OK)
  - `showConfirm(message)` — affiche une boîte de confirmation (Oui/Non)
  - `showDialog(message, confirm)` — implémentation générique de dialogue
  - `showPrompt(message, defaultValue)` — boîte de dialogue avec champ texte
  - `chooseAndValidateFile(chooser)` — choisit et valide un fichier média
  - `renameLabel(defaultName, existingFiles)` — modale d'export avec liste de fichiers existants

---

### js/shortcuts.js
- **Rôle** : Raccourcis clavier, bannières STOP, événements Electron, splash screen.
- **Fonctions** :
  - `addStopBanner(button)` — ajoute un bandeau "STOP" sur un bouton en lecture
  - `setupKeyboardShortcuts()` — écouteur global des raccourcis clavier :
    - Flèches ↑↓←→ : volume master
    - F1 : aide
    - Ctrl+Lettre : actions menu
    - Lettres A-Z : raccourcis sons personnalisés
    - Échap : fermer menus / arrêter sons
    - 0/Insert → btnPreset1, 1/End → btnPreset2, 2–6 → btnCustom1–5
  - `setupElectronEvents()` — relie les événements IPC Electron aux actions (suppression de `onNewSound`)
  - `hideSplashScreen()` — masque l'écran de démarrage

---

### js/show-mode.js
- **Rôle** : Mode spectacle (vérification pré-spectacle, activation/désactivation).
- **Variable locale** : `preflightRunning` (bool)
- **Fonctions** :
  - `checkShowReadiness()` — vérifie la présence de tous les fichiers audio
  - `showPreflight(activate)` — affiche le rapport de vérification
  - `applyShowMode(enabled)` — active/désactive le mode spectacle visuellement
  - `toggleShowMode()` — bascule le mode spectacle avec confirmation
  - `confirmQuit(action)` — demande confirmation avant de quitter si mode spectacle actif

---

### js/menus.js
- **Rôle** : Gestion de tous les menus (fichier, paramètres, pages, aide), actions contextuelles sur les boutons.
- **Constantes** : `PAGE_ICONS` (liste d'icônes), `PAGE_ICON_PREFIX` (regex)
- **Fonctions** :
  - `handleMenuAction({action, index})` — actions contextuelles (choose, rename, shortcut, clip, delete, reset, toggleFadeIn)
  - `getPageLabel(pageId)` — retourne le libellé d'une page
  - `renderPageSelector()` / `updatePageSelector()` — vides (compatibilité)
  - `stripPageIcon(label)` — retire l'icône d'un libellé
  - `labelWithRandomIcon(name, ignoredPageId)` — ajoute une icône aléatoire
  - `renamePage(pageId)` — renomme une page
  - `createPage()` — crée une nouvelle page
  - `switchPage(pageName)` — change de page courante
  - `closeMenus()` — ferme tous les menus ouverts
  - `hasActivePlayback()` — retourne true si une lecture est en cours
  - `updateSettingsAvailability()` — désactive les réglages si lecture en cours
  - `updatePlaybackSettingsMenu()` — met à jour l'affichage des réglages de lecture simultanée
  - `toggleThemesSubmenu()` — ouvre/ferme le sous-menu thèmes
  - `renderSelectPageMenu()` / `toggleSelectPageSubmenu()` — sous-menu "Choisir une page"
  - `renderDeletePageMenu()` / `toggleDeletePageSubmenu()` — sous-menu "Supprimer une page"
  - `deletePage(pageId)` — supprime une page
  - `toggleMenu(menuId, button)` — ouvre/ferme un menu principal
  - `setupMenus()` — attache tous les écouteurs de menus
  - `setupWindowControls()` — boutons minimiser/maximiser/fermer
  - `setupPresetButtons()` — attache les écouteurs sur btnPreset1/btnPreset2

---

### js/clip-editor.js
- **Rôle** : Éditeur d'extrait audio (découpage de son avec forme d'onde, zoom, vitesse, marqueurs).
- **Fonctions** :
  - `formatClipTime(seconds)` — formate un temps en mm:ss.cc
  - `parseClipTime(value)` — parse une chaîne mm:ss.cc en secondes
  - `drawClipWaveform(canvas, peaks, from, to, fitAmplitude)` — dessine la forme d'onde sur un canvas
  - `showClipEditor(sound)` — ouvre la modale d'édition d'extrait (retourne Promise)

---

### js/level-meter.js
- **Rôle** : VU-mètre analogique (2 aiguilles L/R) avec compression et normalisation.
- **Constantes** : `METER_MIN_DB`, `METER_SWEEP`, `METER_RED_FROM`, `METER_NEEDLE_SMOOTHING`
- **Objet** : `meter` (context AudioContext, mixer, master, channels)
- **Fonctions** :
  - `ensureMeterContext()` — crée/lance le AudioContext et le graphe audio (mixer → compresseur → master → destination + splitter → analyseurs)
  - `channelLevel(channel)` — calcule le niveau RMS d'un canal en dB
  - `polar(cx, cy, radius, position)` — conversion polaire pour l'aiguille
  - `getDialFaceColor()` — teinte pastel dérivée du thème
  - `drawDial(context, x, width, height, label, needle)` — dessine un cadran analogique
  - `drawMeter(canvas)` — dessine les 2 cadrans L/R
  - `setupLevelMeter()` — boucle requestAnimationFrame de rendu

---

### js/audio-output.js
- **Rôle** : Gestion du pipeline audio (routage, fondu, normalisation, sortie audio, analyse).
- **Variables globales** : `mediaGains` (WeakMap), `normalizationCache` (Map), `pendingMediaAnalysis` (Map), `activeFades` (Map), `fadeCountdownInterval`, `normalizationPromptQueue`, `audioOutputWarningShown`
- **Constantes** : `DEFAULT_FADE_SECONDS` (3), `MAX_FADE_SECONDS` (20)
- **Fonctions** :
  - `getFadeDuration()` — lit la durée de fondu sauvegardée
  - `updateFadeButtonTitle()` — met à jour le tooltip du bouton fade
  - `configureFadeDuration()` — invite l'utilisateur à régler la durée du fondu
  - `getSelectedAudioOutput()` — lit la sortie audio sauvegardée
  - `routeToOutput(media)` — connecte un élément <audio>/<video> au graphe audio (source → gain → fade → clip → mixer)
  - `releaseMedia(media)` — déconnecte et libère un média
  - `updateFadeCountdown()` — met à jour le compte à rebours du fondu
  - `fadeOutMedia(media, stop)` — applique un fondu descendant
  - `fadeInMedia(media, duration)` — applique un fondu montant
  - `calculateNormalizationGain(buffer)` — calcule le gain de normalisation (EBU R128 simplifié)
  - `calculateWaveform(buffer)` — calcule les pics pour la forme d'onde
  - `analyzeMedia(url, includeWaveform)` — analyse un fichier média (cache + IPC)
  - `normalizationGain(url)` — raccourci pour obtenir le gain
  - `confirmUnnormalizedPlayback(isCurrent)` — demande confirmation si pas d'analyse
  - `startNormalizedMedia(media, isCurrent, options)` — lance un média avec normalisation
  - `listAudioOutputs()` — liste les sorties audio disponibles
  - `chooseAudioOutput(deviceId)` — choisit une sortie audio
  - `applySavedOutputToAll()` — applique la sortie audio sauvegardée au contexte
  - `setAudioOutput(deviceId)` — définit et sauvegarde la sortie audio
  - Écouteur `devicechange` — rebascule sur la sortie mémorisée

---

### js/app.js
- **Rôle** : Point d'entrée principal — initialise tous les modules et attache les écouteurs globaux.
- **Fonctions** :
  - `initializeStorageAndTheme()` — vérifie l'emplacement de stockage et charge le thème
- **Initialisations appelées** :
  - `initializeStorageAndTheme()`
  - `setupLevelMeter()`
  - `renderPageSelector()`
  - `setupCustomSounds()`
  - `setupButtonReordering()`
  - `setupPresetButtons()`
  - `setupMenus()`
  - `setupWindowControls()`
  - `setupKeyboardShortcuts()`
  - `setupElectronEvents()`
  - `updatePageSelector()`
  - `applyShowMode()`
  - `rebuildButtonsFromConfig()`
  - `loadDurations()`
  - `refreshCustomButtons()`
  - `hideSplashScreen()`
- **Écouteurs globaux** :
  - `btnFadeOut` → `fadeOutCurrentSounds` (clic) / `configureFadeDuration` (clic droit)
  - `window.focus` → `refreshMissingFiles`
  - `fullscreenchange` → stoppe les vidéos, redimensionne
  - `window.resize` → `updateWindowSize`

---

### preload.js
- **Rôle** : Pont sécurisé entre le renderer et le processus principal Electron (contextBridge).
- **API exposée** : `window.electronAPI`
- **Méthodes invoke (request/response)** :
  - `chooseAudioFile()`, `chooseCustomSoundFile()`
  - `renameLabel(label, existingFiles)`
  - `exportConfig()`, `listConfigs()`
  - `exportPortableBackup(snapshot)`, `restorePortableBackup()`
  - `checkMediaFiles(paths)`, `checkPresetMedia()`
  - `fileExists(filePath)`
  - `writeConfig(fileName, data)`, `loadConfigFile(fileName)`
  - `selectConfigFile(files)`, `deleteConfig(fileName)`, `renameConfig(oldName, newName)`
  - `getPresetPath(fileName)`
  - `getMediaAnalysisInfo(url)`, `readMediaForAnalysis(url)`
  - `getTheme()`, `setTheme(themeName)`, `getStorageLocation()`
- **Méthodes send (fire-and-forget)** :
  - `resizeWindow(width, height)`
  - `minimizeWindow()`, `maximizeWindow()`, `closeWindow()`
  - `deleteLast()`, `resetAll()`
  - `importConfigMenu()`, `exportConfigMenu()`, `showAbout()`, `quitApp()`
  - `showButtonMenu(index, fadeInEnabled)`
- **Méthodes subscribe (événements du principal)** :
  - `onDeleteLastButton(callback)` — canal "DeleteLastButton"
  - `onMenuReset(callback)` — canal "onMenuReset"
  - `onMenuImport(callback)` — canal "menu-import"
  - `onMenuExport(callback)` — canal "menu-export"
  - `onMenuAction(callback)` — canal "button-menu-action"

---

### styles.css
- **Rôle** : Feuille de style principale de l'application (thèmes, mise en page, responsive design).
- **Structure** :
  - Variables CSS (`:root`) : couleurs des thèmes, dimensions, espacements
  - Reset et styles de base (`*`, `body`)
  - Splash screen (`.splash-logo`, `.splash-title`, `.loader`)
  - Titlebar (`.titlebar`, `.titlebar-left`, `.titlebar-right`)
  - Menu principal (`.app-menu`, `.menu-item`, `.dropdown-menu`)
  - Aide modale (`.help-window`, `.help-content`)
  - Sélecteur de page (`#pageSelector`)
  - Boutons son (`.sound-btn`, `.sound-container`, `.progress-bar`)
  - Contrôles audio (`.level-meter`, `.fade-out-btn`)
  - Samplers (`.fixed-buttons`, `.preset-btn`, `.sampler-name`)
  - Dialogues (`.dialog-overlay`, `.dialog-box`, `.clip-dialog`)
  - Éditeur de clip (`.clip-waveform`, `.clip-marker`)
  - Bandeau STOP (`.stop-banner`)
  - Media queries responsive :
    - `@media (max-width: 600px)` : ajustements tablette
    - `@media (max-width: 768px)` : version mobile complète
    - `@media (hover: none)` : optimisations tactiles
    - `@media (max-width: 768px) and (orientation: landscape)` : mode paysage
    - `@media (max-width: 480px)` : petits écrans Android
    - `@media (max-width: 400px)` : très petits écrans
    - `@media (prefers-reduced-motion)` : accessibilité
- **Nettoyage effectué** : Suppression des doublons (2445 → 1904 lignes)
  - La section `@media (max-width: 768px)` apparaissait deux fois
  - Les media queries tactiles et paysage étaient dupliquées
  - Version conservée : lignes 1332–1904 (version la plus complète)

---

### main.js
- **Rôle** : Processus principal Electron — crée la fenêtre, gère les dialogs natifs, les IPC, les fichiers, les sauvegardes et le cycle de vie de l'application.
- **Dépendances Node.js** : `electron`, `path`, `fs`, `os`, `child_process`
- **Constantes** :
  - `BACKUP_DIR_NAME = 'Sauvegarde'`
  - `SOUNDS_DIR_NAME = 'Sons'`
  - `PRESET_SOUNDS_DIR_NAME = 'Prédéfinis'`
  - `PRESET_SONNERIE_FILE`, `PRESET_TONNERRE_FILE`
  - `SAMPLES_DIR_NAME = 'Samplers'`
  - `SUPPORTED_EXTENSIONS` (mp3, wav, ogg, m4a, mp4)
  - `PRESET_MEDIA_FILES` (sonnerie.mp3, tonnerre.mp3)
  - `ALLOWED_CONFIG_EXTENSIONS` (.json)
- **Variables globales** :
  - `mainWindow` (BrowserWindow)
  - `isQuitting`, `isMaximized`
  - `lastKnownWidth`, `lastKnownHeight`
- **Fonctions utilitaires** :
  - `getAppRoot()` — racine de l'application (dir de l'app ou process.cwd())
  - `getBackupRoot()` — dossier Sauvegarde à côté de l'app (ou Documents si non accessible)
  - `getSoundsRoot()` — dossier Sons dans Documents
  - `getPresetsRoot()` — dossier Prédéfinis dans Sons
  - `getSamplesRoot()` — dossier Samplers dans Sons
  - `ensureDirectory(dirPath)` — crée un dossier s'il n'existe pas
  - `ensureSoundsDirectory()` — crée le dossier Sons
  - `ensurePresetsDirectory()` — crée le dossier Prédéfinis + copies les presets
  - `ensureSamplesDirectory()` — crée le dossier Samplers
  - `normalizePath(value)` — normalise un chemin (résout ~ et %USERPROFILE%)
  - `getStorageLocation()` — retourne le chemin du dossier Sons
  - `sanitizeFileName(fileName)` — retire les caractères interdits d'un nom de fichier
  - `isSafeFileName(fileName)` — vérifie qu'un nom de fichier est sûr
  - `normalizeConfigName(fileName)` — normalise un nom de fichier de config
  - `isSafeConfigName(fileName)` — vérifie qu'un nom de config est sûr
  - `getConfigRoot()` — dossier Sauvegarde pour les configs
  - `getConfigFilePath(fileName)` — chemin complet d'un fichier de config
  - `ensureConfigRoot()` — crée le dossier de configs
  - `isSupportedMediaFile(fileName)` — vérifie l'extension d'un média
  - `isPathInsideDirectory(filePath, directory)` — vérifie qu'un chemin est dans un dossier
  - `getPresetPath(fileName)` — chemin d'un preset (Sons/Prédéfinis/)
  - `getSamplePath(fileName)` — chemin d'un sampler (Sons/Samplers/)
  - `ensurePresetFilesExist()` — vérifie/copie les fichiers preset
  - `ensureSampleFilesExist()` — vérifie/copie les fichiers sampler
  - `readMediaForAnalysis(filePath)` — lit un fichier média pour analyse (waveform/normalisation)
  - `getMediaAnalysisInfo(filePath)` — analyse un fichier média (cache en mémoire, limite 20 Mo)
  - `getPresetSoundPath(fileName)` — chemin d'un son prédéfini
  - `getBackupPath()` — chemin complet du dossier de sauvegarde
  - `ensureBackupDirectory()` — crée le dossier de sauvegarde
  - `copyFileToDirectory(source, destination)` — copie un fichier
  - `collectUsedMediaPaths(pageConfig)` — collectez tous les chemins média d'une page
  - `collectUsedMediaFromPages(pages)` — collectez tous les chemins de toutes les pages
  - `copyUsedMediaFiles(mediaPaths)` — copie les médias utilisés dans la sauvegarde
  - `getPortableBackupPath()` — chemin du fichier de sauvegarde complète
  - `collectPortableBackupData()` — collecte toutes les données pour la sauvegarde complète
  - `writePortableBackupFile(data)` — écrit le fichier de sauvegarde
  - `readPortableBackupFile()` — lit le fichier de sauvegarde
  - `restorePortableBackupData(data)` — restaure une sauvegarde complète
  - `copyRestoredMediaFiles(mediaPaths)` — copie les médias restaurés
  - `getAppVersion()` — retourne la version de l'app
  - `openExternalUrl(url)` — ouvre une URL dans le navigateur
  - `showAboutDialog()` — affiche la boîte "À propos"
  - `getAppIconPath()` — chemin de l'icône de l'app
  - `createWindow()` — crée la fenêtre BrowserWindow (1280×800, frameless, icon)
  - `registerIpcHandlers()` — enregistre tous les handlers IPC
- **Handlers IPC (invoke)** :
  - `choose-audio-file` — dialogue ouvrir fichier média
  - `choose-custom-sound-file` — dialogue ouvrir fichier sampler
  - `rename-label` — dialogue enregistrer avec suggestions
  - `export-config` — dialogue enregistrer config
  - `list-configs` — liste les fichiers de config
  - `export-portable-backup` — dialogue enregistrer sauvegarde complète
  - `restore-portable-backup` — dialogue ouvrir sauvegarde complète
  - `check-media-files` — vérifie l'existence de fichiers
  - `check-preset-media` — vérifie les fichiers preset
  - `file-exists` — vérifie si un fichier existe
  - `write-config` — écrit un fichier de config
  - `load-config-file` — lit un fichier de config
  - `select-config-file` — dialogue ouvrir config
  - `delete-config` — supprime un fichier de config
  - `rename-config` — renomme un fichier de config
  - `get-preset-path` — chemin d'un preset
  - `get-media-analysis-info` — analyse un média
  - `read-media-for-analysis` — lit un fichier média
  - `get-theme` — retourne le thème
  - `set-theme` — sauvegarde le thème
  - `get-storage-location` — chemin du dossier Sons
- **Handlers IPC (send)** :
  - `resize-window` — redimensionne la fenêtre
  - `minimize-window`, `maximize-window`, `close-window`
  - `DeleteLastButton`, `onMenuReset`
  - `menu-import`, `menu-export`, `show-about`, `quit-app`
  - `show-button-menu` — menu contextuel d'un bouton
- **Gestion de la fenêtre** :
  - Mode frameless avec titlebar personnalisée
  - Double-clic sur titlebar pour maximiser/restaurer
  - `rememberWindowState()` — mémorise taille/position avant fermeture
  - `restoreWindowState()` — restaure la taille/position
  - `showMainWindow()` — affiche la fenêtre après initialisation
- **Cycle de vie** :
  - `app.whenReady()` → `ensureSoundsDirectory()`, `ensurePresetsDirectory()`, `ensureSamplesDirectory()`, `createWindow()`
  - `app.on('before-quit')` → `isQuitting = true`, mémorise l'état
  - `app.on('window-all-closed')` → quitte
  - `app.on('activate')` → recrée la fenêtre si nécessaire

---

### index.html
- **Rôle** : Page HTML principale de l'application — structure DOM complète.
- **Structure** :
  - `<head>` : CSP stricte, viewport, lien vers styles.css
  - `<body>` :
    - **Dialogues** :
      - `#customDialogOverlay` — boîte de dialogue générique (info/confirmation/saisie)
      - `#clipDialog` — éditeur d'extrait (waveform, marqueurs, zoom, vitesse)
    - **Navigation** :
      - `#pageSelector` — sélecteur de page (vide, rempli par JS)
      - `.titlebar` — barre de titre personnalisée (logo, titre, boutons fenêtre)
      - `.app-menu` — menu principal (Fichier, Paramètres, Gestion des pages, Aide)
    - **Menus déroulants** :
      - `#fileMenu` — actions fichier (nouveau, supprimer, reset, import/export, sauvegarde, vérification, mode spectacle, quitter)
      - `#settingsMenu` — paramètres (thèmes, lecture simultanée boutons/samplers)
      - `#themeMenu` — sous-menu thèmes (8 thèmes)
      - `#pagesMenu` — gestion pages (nouvelle, choisir, supprimer)
      - `#pagesSelectMenu` — sous-menu sélection page
      - `#pagesDeleteMenu` — sous-menu suppression page
      - `#helpMenu` — aide (guide, à propos)
    - **Modales** :
      - `#helpModal` — guide d'utilisation complet
      - `#splashScreen` — écran de démarrage (logo, titre, loader)
    - **Contenu principal** :
      - `<h1>` — titre visible
      - `.logo-wrapper` :
        - `.sound-controls` — volume master
        - `.logo` — image logo théâtre
        - `.meter-container` — VU-mètre canvas (position fixe en haut à droite)
        - `.fade-out-btn` — bouton fade out (à côté du logo)
      - `#grid` — grille des boutons son (remplie par JS)
      - `.fixed-buttons` :
        - `#btnPreset1` (Sonnerie 🔔), `#btnPreset2` (Tonnerre ⛈️)
        - `#btnCustom1` à `#btnCustom5` (samplers personnalisés)
    - **Scripts** (ordre de chargement) :
      1. js/storage.js
      2. js/state.js
      3. js/buttons.js
      4. js/playback.js
      5. js/samplers.js
      6. js/dialogs.js
      7. js/clip-editor.js
      8. js/config.js
      9. js/show-mode.js
      10. js/menus.js
      11. js/shortcuts.js
      12. js/level-meter.js
      13. js/audio-output.js
      14. js/app.js
- **Éléments DOM clés** :
  - Boutons son : créés dynamiquement dans `#grid`
  - Samplers : `#btnPreset1`, `#btnPreset2`, `#btnCustom1`–`#btnCustom5`
  - Volume : Curseur supprimé de l'interface (fonctionnalité entièrement retirée)
  - VU-mètre : `#levelMeter` (canvas 360×120, position fixe en haut à droite)
  - Fade out : `#btnFadeOut` (à côté du logo)
  - Fenêtre : `#minBtn`, `#maxBtn`, `#closeBtn`
- **CSP (Content-Security-Policy)** :
  - `default-src 'none'`
  - `script-src 'self'`
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data: file:`
  - `media-src 'self' file: blob:`
  - `font-src 'self' data:`
  - `connect-src 'self' file:`
  - `base-uri 'none'`, `form-action 'none'`
- **Incompatibilités Android identifiées** :
  - CSP `media-src 'self' file: blob:` — Android ne supporte pas `file:` de la même manière
  - `window.electronAPI` — API Electron indisponible sur Android
  - Dialogues natifs Electron (`dialog.showOpenDialog`, etc.) — à remplacer par des inputs file Android
  - Chemins Windows (`Documents\Soundboard\...`) — à adapter pour Android (Storage Access Framework)
  - Barre de titre personnalisée avec boutons fenêtre — inutile sur Android
  - Raccourcis clavier Ctrl+Lettre — à adapter pour Android (pas de clavier physique)
  - `child_process` — inutilisable sur Android
  - `os.homedir()` — à remplacer pour Android

---
