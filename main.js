const {
    app,
    BrowserWindow,
    Menu,
    dialog,
    ipcMain,
    screen,
    session
} = require("electron");

app.commandLine.appendSwitch(
  "disable-gpu-shader-disk-cache"
);

app.commandLine.appendSwitch(
  "disable-gpu-program-cache"
);


const fsSync = require("fs");

let ROOT_DIR = "";
let SOUNDS_DIR = "";
let SAMPLERS_DIR = "";
let CONFIG_DIR = "";
const path = require("path");
const fs = require("fs/promises");
const { fileURLToPath } = require("url");
const { exportPortableBackup, restorePortableBackup } = require("./portable-backup");
const { initializeWritableStorage } = require("./storage-paths");
let lastAudioFolder = "";
let lastSamplerFolder = "";
let currentThemeName = "violet";
let hasStoredTheme = false;
let storageLocation = null;
let themeReadError = null;

const MODAL_THEMES = {
    violet: { accent: "#b57edc", accentHover: "#800080", background: "#1e1e1e", panel: "#2b2b2b", panelSoft: "#333333", textMuted: "#cccccc" },
    blue: { accent: "#3fa7f3", accentHover: "#176da8", background: "#17212b", panel: "#23313f", panelSoft: "#2d3f50", textMuted: "#d2dde7" },
    green: { accent: "#32c86a", accentHover: "#1f914b", background: "#142019", panel: "#203128", panelSoft: "#2b4034", textMuted: "#d1e0d6" },
    orange: { accent: "#ef9838", accentHover: "#ad6420", background: "#231c16", panel: "#332921", panelSoft: "#46372b", textMuted: "#e6ddd4" },
    gold: { accent: "#d9ad42", accentHover: "#9d7419", background: "#211e16", panel: "#322d22", panelSoft: "#453e2d", textMuted: "#e7e0cf" },
    cyan: { accent: "#36c8c8", accentHover: "#238b8b", background: "#152122", panel: "#203233", panelSoft: "#2d4142", textMuted: "#d2e4e4" },
    dark: { accent: "#5a6273", accentHover: "#3f4655", background: "#0e0e10", panel: "#19191c", panelSoft: "#26262b", textMuted: "#b8bcc4" },
    light: { accent: "#e6cf7a", accentHover: "#cdb255", background: "#f6f2e4", panel: "#fffdf6", panelSoft: "#ebe4cc", textMuted: "#5c5438", text: "#2b2716", onAccent: "#2b2716" }
};

function getModalTheme() {
    return MODAL_THEMES[currentThemeName] || MODAL_THEMES.violet;
}

function themeModalHtml(html) {
    const theme = getModalTheme();
    const themed = String(html)
        .replaceAll("#B57EDC", theme.accent)
        .replaceAll("#b57edc", theme.accent)
        .replaceAll("#800080", theme.accentHover)
        .replaceAll("#1e1e1e", theme.background)
        .replaceAll("#2b2b2b", theme.panel)
        .replaceAll("#252526", theme.panel)
        .replaceAll("#2d2d2d", theme.panelSoft)
        .replaceAll("#333333", theme.panelSoft)
        .replaceAll("#333", theme.panelSoft)
        .replaceAll("#444", theme.panelSoft)
        .replaceAll("#555", theme.panelSoft)
        .replaceAll("#cccccc", theme.textMuted)
        .replaceAll("#ccc", theme.textMuted)
        .replaceAll("#3a2a45", theme.accentHover);
    return theme.text ? darkenModalText(themed, theme) : themed;
}

// Thème clair : le texte blanc n'est conservé que sur les fonds d'accent.
function darkenModalText(html, theme) {
    return html.replace(/\{[^{}]*\}|style="[^"]*"/g, (segment) => {
        const onAccent = new RegExp(
            `background(?:-color)?:\\s*(?:${theme.accent}|${theme.accentHover})`,
            "i",
        );
        if (onAccent.test(segment)) return replaceWhite(segment, theme.onAccent);
        return replaceWhite(segment, theme.text);
    });
}

function replaceWhite(segment, color) {
    return segment.replace(/color:\s*(white|#fff(?:fff)?)\b/gi, `color:${color}`);
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

const MODAL_CSP =
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: \'self\' file:;">';

const MODAL_WEB_PREFERENCES = {
    preload: path.join(__dirname, "modal-preload.js"),
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true
};

function modalUrl(html) {
    const themed = themeModalHtml(html);
    const secured = /<head>/i.test(themed)
        ? themed.replace(/<head>/i, `<head>${MODAL_CSP}`)
        : themed.replace(/<html[^>]*>/i, match => `${match}<head>${MODAL_CSP}</head>`);
    return "data:text/html;charset=utf-8," + encodeURIComponent(secured);
}

function resolveAllowedMediaPath(candidate, includeLegacy = false) {
    if (typeof candidate !== "string" || !candidate) {
        throw new Error("Chemin média invalide.");
    }

    const resolved = path.resolve(candidate);
    const roots = [SOUNDS_DIR];
    if (includeLegacy) roots.push("C:\\Soundboard\\Sons");
    const allowed = roots.some(root => {
        const relative = path.relative(path.resolve(root), resolved);
        return relative !== ".." &&
            !relative.startsWith(`..${path.sep}`) &&
            !path.isAbsolute(relative);
    });

    if (!allowed) {
        throw new Error("Chemin média non autorisé.");
    }

    return resolved;
}

function initializeStoragePaths() {
    ROOT_DIR = path.join(app.getPath("documents"), "Soundboard");
    const installationDir = app.isPackaged ? path.dirname(app.getPath("exe")) : __dirname;
    storageLocation = initializeWritableStorage(installationDir, app.getPath("userData"), ROOT_DIR);
    CONFIG_DIR = path.resolve(storageLocation.backupDir);
    SOUNDS_DIR = path.join(ROOT_DIR, "Sons");
    SAMPLERS_DIR = path.join(SOUNDS_DIR, "Samplers");
    lastAudioFolder = SOUNDS_DIR;
    lastSamplerFolder = SAMPLERS_DIR;

    try {
        const themePath = storageLocation.themePath;
        if (fsSync.existsSync(themePath)) {
            const saved = JSON.parse(fsSync.readFileSync(themePath, "utf8"));
            if (typeof saved?.theme !== "string" || !MODAL_THEMES[saved.theme]) {
                throw new Error("Fichier de thème invalide.");
            }
            currentThemeName = saved.theme;
            hasStoredTheme = true;
        }
    } catch (error) {
        console.error("Impossible de charger le thème :", error);
        themeReadError = error.message;
    }
}

ipcMain.handle("getPresetPath", (_, fileName) => {
    const audioDir = app.isPackaged
    ? path.join(process.resourcesPath, "Audio")
    : path.join(__dirname, "Audio");

    const fullPath = path.join(audioDir, fileName);

   
    let urlPath = fullPath.replace(/\\/g, "/");
    if (!urlPath.startsWith("/")) {
        urlPath = "/" + urlPath;
    }
    return `file://${urlPath}`;
});

ipcMain.handle("check-preset-media", async () => {
    const audioDir = app.isPackaged ? path.join(process.resourcesPath, "Audio") : path.join(__dirname, "Audio");
    const results = {};
    for (const name of ["Sonnerie.mp3", "Tonnerre.wav"]) {
        try {
            results[name] = (await fs.stat(path.join(audioDir, name))).isFile();
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
            results[name] = false;
        }
    }
    return results;
});

function resolveAnalysisPath(url) {
    const candidate = fileURLToPath(url);
    const audioDir = app.isPackaged
        ? path.join(process.resourcesPath, "Audio")
        : path.join(__dirname, "Audio");
    const presets = ["Sonnerie.mp3", "Tonnerre.wav"];
    if (presets.some(name => path.resolve(audioDir, name) === path.resolve(candidate))) {
        return candidate;
    }
    return resolveAllowedMediaPath(candidate, true);
}

ipcMain.handle("media-analysis-info", async (_event, url) => {
    const stat = await fs.stat(resolveAnalysisPath(url));
    if (!stat.isFile()) throw new Error("Le média n'est pas un fichier.");
    return { size: stat.size, mtimeMs: stat.mtimeMs };
});

ipcMain.handle("read-media-for-analysis", async (_event, url) => {
    return fs.readFile(resolveAnalysisPath(url));
});

let mainWindow = null;
let renameWindow = null;
let renameResultListener = null;

ipcMain.handle("export-portable-backup", async (event, snapshot) => {
    await fs.mkdir(ROOT_DIR, { recursive: true });
    return exportPortableBackup(snapshot, ROOT_DIR, [SOUNDS_DIR, "C:\\Soundboard\\Sons"]);
});

ipcMain.handle("restore-portable-backup", async event => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    const selection = await dialog.showOpenDialog(owner, {
        title: "Choisir le dossier de sauvegarde complète",
        defaultPath: ROOT_DIR,
        properties: ["openDirectory"]
    });
    if (selection.canceled || !selection.filePaths[0]) return null;
    return restorePortableBackup(selection.filePaths[0], SOUNDS_DIR);
});

ipcMain.handle(
    "export-config",
    async () => {
        return {
            folder: CONFIG_DIR
        };
    }
);

ipcMain.handle("get-theme", () => {
    if (themeReadError) throw new Error(themeReadError);
    return hasStoredTheme ? currentThemeName : null;
});
ipcMain.handle("get-storage-location", () => storageLocation);

ipcMain.handle("set-theme", async (_event, themeName) => {
    if (!MODAL_THEMES[themeName]) return false;
    currentThemeName = themeName;
    try {
        await fs.writeFile(
            storageLocation.themePath,
            JSON.stringify({ theme: themeName }, null, 2),
            "utf8"
        );
        hasStoredTheme = true;
        themeReadError = null;
        return true;
    } catch (error) {
        console.error("Impossible d'enregistrer le thème :", error);
        return false;
    }
});

ipcMain.handle(
  "show-delete-confirm",
  async (_event, fileName) => {

    return await new Promise(resolve => {

      const win = new BrowserWindow({
        width: 450,
        height: 240,
        frame: false,
        modal: true,
        parent: mainWindow,
        resizable: false,
        backgroundColor: getModalTheme().background,
        webPreferences: MODAL_WEB_PREFERENCES
      });

      const html = `
<!DOCTYPE html>
<html>
<body style="
  margin:0;
  background:#1e1e1e;
  color:white;
  font-family:Arial,sans-serif;
">

<div style="
  height:42px;
  background:#B57EDC;
  display:flex;
  align-items:center;
  padding:0 15px;
  font-weight:bold;
">
❌ Suppression
</div>

<div style="
  padding:25px;
  text-align:center;
  line-height:1.6;
">
Voulez-vous supprimer la sauvegarde :<br><br>
<b>${escapeHtml(fileName)}</b>
</div>

<div style="
  display:flex;
  justify-content:center;
  gap:15px;
  padding-bottom:20px;
">
<button id="yes">
Supprimer
</button>

<button id="no">
Annuler
</button>
</div>

<style>
button{
  min-width:120px;
  padding:10px 20px;
  border:none;
  border-radius:8px;
  background:#B57EDC;
  color:white;
  font-weight:bold;
  cursor:pointer;
}

button:hover{
  background:#800080;
}
</style>

<script>
document.getElementById("yes")
.onclick = () => {
  ipcRenderer.send("delete-confirm-result", true);
};

document.getElementById("no")
.onclick = () => {
  ipcRenderer.send("delete-confirm-result", false);
};
</script>

</body>
</html>
`;

      ipcMain.once(
        "delete-confirm-result",
        (_e, result) => {
          resolve(result);
          if (!win.isDestroyed()) {
            win.close();
          }
        }
      );

      win.on("closed", () => {
        resolve(false);
      });

      win.loadURL(modalUrl(html));
    });
  }
);

ipcMain.handle(
    "check-media-files",
    async (_event, paths) => {
        const results = {};
        if (!Array.isArray(paths)) return results;

        await Promise.all(
            paths.slice(0, 500).map(async candidate => {
                let resolved;
                try {
                    resolved = resolveAllowedMediaPath(candidate, true);
                } catch {
                    return;
                }

                try {
                    results[candidate] = (await fs.stat(resolved)).isFile();
                } catch {
                    results[candidate] = false;
                }
            })
        );

        return results;
    }
);

ipcMain.handle(
    "file-exists",
    async (_event, filePath) => {
        try {
            const fullPath = resolveConfigPath(path.basename(filePath));
            await fs.access(fullPath);
            return true;
        } catch {
            return false;
        }
    }
);

ipcMain.handle(
    "write-config",
    async (_event, filePath, data) => {
        try {
            const fullPath = resolveConfigPath(path.basename(filePath));
            await fs.writeFile(fullPath, JSON.stringify(data, null, 2), "utf8");
            return true;
        } catch (error) {
            console.error(error);
            return false;
        }
    }
);


ipcMain.handle(
    "list-configs",
    async () => {
        try {
            await fs.mkdir(
                CONFIG_DIR,
                { recursive: true }
            );

            const files =
                await fs.readdir(CONFIG_DIR);

            const result = [];

            for (const file of files) {

                if (
                    !file
                        .toLowerCase()
                        .endsWith(".json")
                ) {
                    continue;
                }

                const fullPath =
                    resolveConfigPath(file);

                const stat =
                    await fs.stat(
                        fullPath
                    );

                result.push({
                    file,
                    name: file.replace(
                        /\.json$/i,
                        ""
                    ),
                    date:
                        stat.mtime.toLocaleString(
                            "fr-FR"
                        ),
                    size:
                        Math.round(
                            stat.size / 1024
                        )
                });

            }

            return result;

        } catch (error) {

            console.error(error);

            throw error;

        }

    }
);

ipcMain.handle(
    "rename-config",
    async (
        _event,
        oldName,
        newName
    ) => {
        try {
            const oldPath = resolveConfigPath(oldName);
            const newPath = resolveConfigPath(newName);
            await fs.rename(
                oldPath,
                newPath
            );
            return true;
        } catch {
            return false;
        }
    }
);


ipcMain.handle(
    "delete-config",
    async (_event, fileName) => {
        try {
            await fs.unlink(resolveConfigPath(fileName));
            return true;
        } catch {
            return false;
        }
    }
);

ipcMain.handle(
    "select-config-file",
    async (event, files) => {

        const owner =
            BrowserWindow.fromWebContents(
                event.sender
            );

        files.sort(
            (a, b) =>
                new Date(b.date) -
                new Date(a.date)
        );

        return new Promise(resolve => {

            const win =
                new BrowserWindow({

                    width: 850,
                    height: Math.min(
                        700,
                        220 +
                        (files.length * 35)
                    ),

                    frame: false,
                    modal: true,
                    parent: owner,

                    backgroundColor:
                        "#1e1e1e",

                    webPreferences: MODAL_WEB_PREFERENCES
                });

            let finished = false;

            const html = `
<!DOCTYPE html>
<html>
<body style="
margin:10px;
background:#1e1e1e;
color:white;
font-family:Arial;
">

<div style="
height:42px;
background:#B57EDC;
display:flex;
align-items:center;
padding:0 15px;
font-weight:bold;
">
📥 Gestionnaire des sauvegardes
</div>

<table style="
width:100%;
border-collapse:collapse;
">

<tr style="background:#333;height:35px;">
<th>Nom</th>
<th>Date</th>
<th>Taille</th>
</tr>

${files.map(f => `
<tr
class="line"
data-file="${escapeHtml(f.file)}"
style="
cursor:pointer;
height:35px;
"
>
<td>${escapeHtml(f.name)}</td>
<td>${f.date}</td>
<td>${f.size} Ko</td>
</tr>
`).join("")}

</table>

<div style="
display:flex;
justify-content:center;
gap:15px;
margin-top:20px;
">

<button id="load">
Charger
</button>

<button id="delete">
Supprimer
</button>

<button id="cancel">
Annuler
</button>

</div>

<style>

button{

    background:#B57EDC;
    color:white;
    border:none;
    border-radius:8px;
    padding:10px 20px;
    cursor:pointer;
}

button:hover{
    background:#800080;
}

.line:hover{
    background:#444;
}

</style>

<script>

let selected = null;

const first =
    document.querySelector(
        ".line"
    );

if (first) {

    first.style.background =
        "#B57EDC";

    selected =
        first.dataset.file;
}

document
.querySelectorAll(".line")
.forEach(row => {

    row.onclick = () => {

        document
        .querySelectorAll(".line")
        .forEach(r => {

            r.style.background =
                "";
        });

        row.style.background =
            "#B57EDC";

        selected =
            row.dataset.file;
    };

    row.ondblclick = () => {

        ipcRenderer.send(
            "config-selected",
            selected
        );
    };
});

document
.getElementById("load")
.onclick = () => {

    if (!selected) {
        return;
    }

    ipcRenderer.send(
        "config-selected",
        selected
    );
};

document
.getElementById("delete")
.onclick = async () => {
    if (!selected) {
        return;
    }

    const result = await ipcRenderer.invoke(
        "show-delete-confirm",
        selected
    );

    if (!result) {
        return;
    }

    const success = await ipcRenderer.invoke(
        "delete-config",
        selected
    );

    if (!success) {
        alert("Impossible de supprimer la sauvegarde.");
        return;
    }

    window.close();
};


document
.getElementById("cancel")
.onclick = () => {

    window.close();
};

</script>

</body>
</html>
`;

            ipcMain.once(
                "config-selected",
                (_e, file) => {

                    finished = true;

                    resolve(file);

                    if (
                        !win.isDestroyed()
                    ) {
                        win.close();
                    }
                }
            );

            win.on(
                "closed",
                () => {

                    if (!finished) {
                        resolve(null);
                    }
                }
            );

            win.loadURL(modalUrl(html));
        });
    }
);

function ensureSoundboardFolders() {
    const samplers =
    path.join(
        ROOT_DIR,
        "Sons",
        "Samplers"
    );

    const sons =
        path.join(
            ROOT_DIR,
            "Sons"
        );

    for (const folder of [
        ROOT_DIR,
        samplers,
        sons
    ]) {

        if (
            !fsSync.existsSync(folder)
        ) {

            fsSync.mkdirSync(
                folder,
                {
                    recursive: true
                }
            );
        }
    }

    const sourceExample =
        path.join(
            __dirname,
            "exemple.mp3"
        );

    const destExample =
        path.join(
            samplers,
            "exemple.mp3"
        );

    if (
        fsSync.existsSync(
            sourceExample
        ) &&
        !fsSync.existsSync(
            destExample
        )
    ) {

        fsSync.copyFileSync(
            sourceExample,
            destExample
        );
    }
}


ipcMain.handle(
    "load-config-file",
    async (_event, fileName) => {
        try {
            const fullPath = resolveConfigPath(fileName);
            const content =
                await fs.readFile(
                    fullPath,
                    "utf8"
                );
            return JSON.parse(content);
        } catch (error) {
            console.error(error);
            return null;
        }
    }
);

function resolveConfigPath(fileName) {
  if (
    typeof fileName !== "string" ||
    !fileName ||
    path.basename(fileName) !== fileName ||
    !fileName.toLowerCase().endsWith(".json")
  ) {
    throw new Error("Nom de sauvegarde invalide.");
  }

  const resolved = path.resolve(CONFIG_DIR, fileName);

  if (path.dirname(resolved) !== CONFIG_DIR) {
    throw new Error("Chemin de sauvegarde non autorisé.");
  }

  return resolved;
}



// Fonction utilitaire pour générer la fenêtre de sélection personnalisée
async function getFolderContent(folder, extensions) {

    const entries =
        await fs.readdir(
            folder,
            { withFileTypes: true }
        );

    const folders = [];
    const files = [];

    for (const entry of entries) {

        const fullPath =
            path.join(folder, entry.name);

        if (entry.isDirectory()) {

            folders.push({
                name: entry.name,
                fullPath
            });

            continue;
        }

        const ext =
            path.extname(entry.name)
                .replace(".", "")
                .toLowerCase();

        if (!extensions.includes(ext)) {
            continue;
        }

        const stat =
            await fs.stat(fullPath);

        files.push({
            name: entry.name,
            fullPath,
            date:
                stat.mtime.toLocaleString("fr-FR"),
            size:
                Math.round(stat.size / 1024)
        });
    }

    folders.sort((a, b) =>
        a.name.localeCompare(b.name)
    );

    files.sort((a, b) =>
        a.name.localeCompare(b.name)
    );

    return {
        folders,
        files
    };
}



async function createCustomFileWindow(
    owner,
    title,
    targetDir,
    extensions
) {

    let currentFolder =
        targetDir === SAMPLERS_DIR
            ? lastSamplerFolder
            : lastAudioFolder;
const navigationRoot =
    SOUNDS_DIR;

    while (true) {

        const {
            folders,
            files
        } = await getFolderContent(
            currentFolder,
            extensions
        );

        const html = `
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">

<style>

body{
    margin:0;
    background:#1e1e1e;
    color:white;
    font-family:Segoe UI;
}

.header{
    background:#B57EDC;
    padding:12px;
    font-weight:bold;
}

.path{
    padding:10px;
    font-size:12px;
    color:#ccc;
    border-bottom:1px solid #333;
}

.list{
    height:420px;
    overflow-y:auto;
}

.row{
    padding:10px;
    border-bottom:1px solid #333;
    cursor:pointer;
}

.row:hover{
    background:#333;
}

.folder{
    color:#B57EDC;
    font-weight:bold;
}

.file{
    color:white;
}

.footer{
    display:flex;
    justify-content:space-between;
    padding:12px;
}

button{
    background:#B57EDC;
    color:white;
    border:none;
    border-radius:6px;
    padding:8px 18px;
    cursor:pointer;
}

button:hover{
    background:#800080;
}

.selected{
    background:#3a2a45;
    border-left:4px solid #B57EDC;
}

</style>

</head>

<body>

<div class="header">
📁 ${escapeHtml(title)}
</div>

<div class="path">
${escapeHtml(currentFolder)}
</div>

<div class="list">

${currentFolder !== navigationRoot ? `
<div
class="row folder"
id="back">
⬅ Retour
</div>
` : ""}

${folders.map(f => `
<div
class="row folder"
data-folder="${escapeHtml(f.fullPath)}">
📁 ${escapeHtml(f.name)}
</div>
`).join("")}

${files.map(f => `
<div
class="row file"
data-file="${escapeHtml(f.fullPath)}">
🔊 ${escapeHtml(f.name)}
</div>
`).join("")}

</div>

<div class="footer">

<button id="select">
Valider
</button>

<button id="cancel">
Annuler
</button>

</div>

<script>

let selectedFile = null;

/* DOSSIERS */

document
.querySelectorAll("[data-folder]")
.forEach(item => {

    item.ondblclick = () => {

        ipcRenderer.send(
            "folder-selected",
            item.dataset.folder
        );
    };
});

/* FICHIERS */

document
.querySelectorAll("[data-file]")
.forEach(item => {

    item.onclick = () => {

        document
        .querySelectorAll("[data-file]")
        .forEach(f => {

            f.classList.remove(
                "selected"
            );
        });

        item.classList.add(
            "selected"
        );

        selectedFile =
            item.dataset.file;
    };

    item.ondblclick = () => {

        ipcRenderer.send(
            "file-selected",
            item.dataset.file
        );
    };
});

/* RETOUR */

const back =
    document.getElementById(
        "back"
    );

if (back) {

    back.onclick = () => {

        ipcRenderer.send(
            "folder-selected",
            ".."
        );
    };
}

/* VALIDER */

document
.getElementById("select")
.onclick = () => {

    if (!selectedFile) {
        return;
    }

    ipcRenderer.send(
        "file-selected",
        selectedFile
    );
};

/* ANNULER */

document
.getElementById("cancel")
.onclick = () => {

    ipcRenderer.send(
        "cancel-selection"
    );
};

</script>

</body>
</html>
`;

        const result =
            await new Promise((resolve, reject) => {

                const win =
                    new BrowserWindow({

                        width: 800,
                        height: 600,
                        modal: true,
                        parent: owner,
                        frame: false,
                        show: false,
                        backgroundColor: getModalTheme().background,

                        webPreferences: MODAL_WEB_PREFERENCES
                    });

                win.once("ready-to-show", () => {
                    if (!win.isDestroyed()) win.show();
                });

                let finished = false;

                const onCancel = () => {

                    finished = true;

                    resolve({
                        type: "cancel"
                    });

                    win.close();
                };

                const onFolder = (
                    _e,
                    folder
                ) => {

                    finished = true;

                    resolve(
                        folder === ".."
                        ? {
                            type: "up"
                          }
                        : {
                            type: "folder",
                            value: folder
                          }
                    );

                    win.close();
                };

                const onFile = (
                    _e,
                    file
                ) => {

                    finished = true;

                    resolve({
                        type: "file",
                        value: file
                    });

                    win.close();
                };

                ipcMain.once(
                    "cancel-selection",
                    onCancel
                );

                ipcMain.once(
                    "folder-selected",
                    onFolder
                );

                ipcMain.once(
                    "file-selected",
                    onFile
                );

                win.on(
                    "closed",
                    () => {

                        ipcMain.removeListener(
                            "cancel-selection",
                            onCancel
                        );

                        ipcMain.removeListener(
                            "folder-selected",
                            onFolder
                        );

                        ipcMain.removeListener(
                            "file-selected",
                            onFile
                        );

                        if (!finished) {
                            resolve(null);
                        }
                    }
                );

                win.loadURL(modalUrl(html)).catch(error => {
                    if (win.isDestroyed()) return;
                    reject(error);
                    win.close();
                });
            });

        if (!result) {
            return null;
        }

        if (
            result.type ===
            "cancel"
        ) {
            return null;
        }

        if (
            result.type ===
            "folder"
        ) {
            try {
                currentFolder = resolveAllowedMediaPath(result.value);
            } catch (error) {
                console.error(error);
                return null;
            }
            continue;
        }

        if (
            result.type ===
            "up"
        ) {

           if (
    currentFolder !== navigationRoot
) {

    currentFolder =
        path.dirname(
            currentFolder
        );
}

            continue;
        }

        if (
            result.type ===
            "file"
        ) {
            let allowedFile;
            try {
                allowedFile = resolveAllowedMediaPath(result.value);
            } catch (error) {
                console.error(error);
                return null;
            }

if (targetDir === SAMPLERS_DIR) {
    lastSamplerFolder =
        path.dirname(allowedFile);
} else {
    lastAudioFolder =
        path.dirname(allowedFile);
}
            return {
                path:
                    allowedFile,
                fileName:
                    path.basename(
                        allowedFile
                    )
            };
        }
    }
}



// Handler pour les sons normaux
ipcMain.handle("choose-audio-file", async event => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    return await createCustomFileWindow(owner, "Sélection d'un média (Dossier Sons)", SOUNDS_DIR, ["mp3", "wav", "ogg", "m4a", "mp4"]);
});

// Nouveau Handler pour les Samplers Custom
ipcMain.handle("choose-customsound-file", async event => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    return await createCustomFileWindow(owner, "Sélection d'un Sampler Custom", SAMPLERS_DIR, ["mp3", "wav", "ogg"]);
});

ipcMain.handle("rename-label", async (event, currentLabel, existingFiles = []) => {
    if (renameWindow && !renameWindow.isDestroyed()) {
        renameWindow.focus();
        return null;
    }

    const parentWindow = BrowserWindow.fromWebContents(event.sender);

    return new Promise(resolve => {
        let settled = false;

        const finish = value => {
            if (settled) return;
            settled = true;

            if (renameResultListener) {
                ipcMain.removeListener("rename-result", renameResultListener);
                renameResultListener = null;
            }

            if (renameWindow && !renameWindow.isDestroyed()) {
                renameWindow.close();
            }

            renameWindow = null;
            resolve(value);
        };

        // Hauteur dynamique ajustée pour accueillir la liste sous forme de tableau
        const modalHeight = existingFiles && existingFiles.length > 0 ? 380 : 220;

        renameWindow = new BrowserWindow({
            width: 550, // Légèrement élargi pour afficher confortablement la date
            height: modalHeight,
            frame: false,
            backgroundColor: getModalTheme().background,
            parent: parentWindow,
            modal: true,
            resizable: false,
            minimizable: false,
            maximizable: false,
            icon: path.join(__dirname, "icone.ico"),
            webPreferences: MODAL_WEB_PREFERENCES
        });

        renameWindow.removeMenu();

        const escapedLabel = String(currentLabel || "")
            .replaceAll("&", "&amp;")
            .replaceAll('"', "&quot;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;");

        // 1. Présentation des fichiers sous forme de liste/tableau avec la date
        let filesHtml = "";
        if (Array.isArray(existingFiles) && existingFiles.length > 0) {
            filesHtml = `
            <div style="margin-bottom:15px; text-align:left;">
                <div style="font-size:12px; font-weight:bold; color:#B57EDC; margin-bottom:6px;">📁 Fichiers existants (cliquer pour sélectionner) :</div>
                <div style="max-height:130px; overflow-y:auto; border:1px solid #333; border-radius:6px; background:#252526;">
                    <table style="width:100%; border-collapse:collapse; text-align:left; font-size:12px;">
                        <tr style="background:#2d2d2d; position:sticky; top:0; z-index:10; border-bottom:1px solid #B57EDC; color:#B57EDC; font-weight:600; height:28px;">
                            <th style="padding:4px 10px; width:60%;">Nom de la sauvegarde</th>
                            <th style="padding:4px 10px; text-align:center; width:40%;">Modifié le</th>
                        </tr>
                        ${existingFiles.map(f => {
                            // CORRECTION : On lit les propriétés '.name' et '.date' de l'objet fourni par listConfigs()
                            const nameWithoutExt = typeof f === 'object' && f.name ? f.name : String(f).replace(/\.json$/i, "");
                            const fileDate = typeof f === 'object' && f.date ? f.date : "—";
                            return `
                            <tr class="file-line"
                                data-name="${escapeHtml(nameWithoutExt)}"
                                style="cursor:pointer; border-bottom:1px solid #333; height:28px; transition: background 0.1s;"
                                onmouseover="this.style.background='#3a2a45'"
                                onmouseout="this.style.background=''">
                                <td style="padding:4px 10px; color:#e0e0e0;">🔊 ${escapeHtml(nameWithoutExt)}</td>
                                <td style="padding:4px 10px; text-align:center; color:#aaa;">${fileDate}</td>
                            </tr>`;
                        }).join('')}
                    </table>
                </div>
            </div>`;
        } else {

            filesHtml = `
            <div style="margin-bottom:15px; text-align: left; font-size: 11px; color: #888; font-style: italic;">
                Aucun fichier trouvé dans le dossier Sauvegarde.
            </div>`;
        }

        const html = `
<!DOCTYPE html>
<html lang="fr">
<body style="margin:0; background:#1e1e1e; color:white; font-family:Arial,sans-serif; user-select:none;">
<!-- Bandeau de titre CORRIGÉ : La croix de fermeture '✕' a été supprimée -->
<div style="height:42px; background:#B57EDC; color:white; display:flex; align-items:center; padding:0 15px; font-weight:bold; box-shadow:0 2px 5px rgba(0,0,0,0.3);">
    <span>📤 Exporter la page courante</span>
</div>

<div style="padding:20px;">
    <!-- Insertion de la liste sous forme de tableau -->
    ${filesHtml}

    <div style="margin-bottom:10px; text-align:left; font-size:13px;">Nom de la sauvegarde :</div>
    <input id="label" value="${escapedLabel}" style="width:100%; box-sizing:border-box; padding:10px; border:1px solid #B57EDC; border-radius:8px; background:#2b2b2b; color:white; font-size:16px;" autocomplete="off">

    <div style="display:flex; justify-content:center; gap:15px; margin-top:20px;">
        <button id="confirm" style="padding:10px 24px; border:none; border-radius:8px; background:#B57EDC; color:white; font-weight:bold; cursor:pointer;">Valider</button>
        <button id="cancel" style="padding:10px 24px; border:none; border-radius:8px; background:#555; color:white; cursor:pointer;">Annuler</button>
    </div>
</div>

<script>
const input = document.getElementById("label");
const confirmButton = document.getElementById("confirm");
const cancelButton = document.getElementById("cancel");

document.querySelectorAll(".file-line").forEach(row => {
    row.addEventListener("click", () => {
        input.value = row.dataset.name;
        input.focus();
    });
});

confirmButton.addEventListener("click", () => {
    ipcRenderer.send("rename-result", input.value);
});

cancelButton.addEventListener("click", () => {
    ipcRenderer.send("rename-result", null);
});

input.focus();
input.select();

input.addEventListener("keydown", event => {
    if (event.key === "Enter") confirmButton.click();
    if (event.key === "Escape") cancelButton.click();
});
</script>
</body>
</html>`;

        renameResultListener = (_resultEvent, value) => finish(value);
        ipcMain.once("rename-result", renameResultListener);

        renameWindow.on("closed", () => finish(null));
        renameWindow.loadURL(modalUrl(html));
    });
});




ipcMain.on("show-button-menu", (event, index, fadeInEnabled) => {
    if (!Number.isInteger(index) || index < 0) return;

    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    if (!senderWindow) return;

    const menu = Menu.buildFromTemplate([
        {
            label: "🎵 Choisir une musique",
            click: () => event.sender.send("button-menu-action", {
                action: "choose",
                index
            })
        },
        {
            label: "✏️ Modifier le libellé",
            click: () => event.sender.send("button-menu-action", {
                action: "rename",
                index
            })
        },
        {
            label: "⏱ Définir l’extrait à lire",
            click: () => event.sender.send("button-menu-action", {
                action: "clip",
                index
            })
        },
        {
            label: "Fondu d’entrée",
            type: "checkbox",
            checked: fadeInEnabled === true,
            click: () => event.sender.send("button-menu-action", {
                action: "toggleFadeIn",
                index
            })
        },
        {
            label: "⌨ Attribuer un raccourci",
            click: () => event.sender.send("button-menu-action", { action: "shortcut", index })
        },
{
    label: "❌ Supprimer le bouton",
    click: () => {
        event.sender.send(
    "button-menu-action",
    {
        action: "delete",
        index
    }
);
    }
},
        { type: "separator" },
        {
            label: "🗑 Réinitialiser",
            click: () => event.sender.send("button-menu-action", {
                action: "reset",
                index
            })
        }
    ]);

    menu.popup({ window: senderWindow });
});


ipcMain.on(
    "resize-window",
    (_event, size) => {

        if (
            !mainWindow ||
            mainWindow.isDestroyed()
        ) {
            return;
        }

        const bounds =
            mainWindow.getBounds();

        mainWindow.setBounds({
            x: bounds.x,
            y: bounds.y,
            width: size.width,
            height: size.height
        });
    }
);

ipcMain.on("window-minimize", () => {
    if (mainWindow) {
        mainWindow.minimize();
    }
});

ipcMain.on("window-maximize", () => {
    if (!mainWindow) return;

    if (mainWindow.isMaximized()) {
        mainWindow.restore();
    } else {
        mainWindow.maximize();
    }
});

ipcMain.on("window-close", () => {
    if (mainWindow) {
        mainWindow.close();
    }
});


async function showAboutWindow() {
    // Charger les images en base64 directement
    const logoTheatre = `data:image/png;base64,${
        (await fs.readFile(path.join(__dirname, "logoabout.png"))).toString("base64")
    }`;

    const logoDL = `data:image/png;base64,${
        (await fs.readFile(path.join(__dirname, "LogoDL.png"))).toString("base64")
    }`;

    const html = `
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>À propos</title>
</head>



<body style="
    margin:0;
    background:#1e1e1e;
    color:white;
    font-family:Arial,sans-serif;
">

    <div style="
        height:42px;
        background:#B57EDC;
        color:white;
        display:flex;
        justify-content:space-between;
        align-items:center;
        padding:0 10px;
        font-weight:bold;
        box-sizing:border-box;
    ">
<div style="
    display:flex;
    align-items:center;
    gap:8px;
">

        <img
        src="${logoTheatre}"
        style="
            width:24px;
            height:24px;
        "
    >

        <span>À propos</span>

</div>
        <button
            onclick="window.close()"
            style="
                border:none;
                background:transparent;
                color:white;
                width:32px;
                height:32px;
                cursor:pointer;
                font-size:18px;
            "
        >
            ✕
        </button>

    </div>

    <div style="
        padding:20px;
        box-sizing:border-box;
    ">

        <div style="
            display:flex;
            align-items:center;
            justify-content:center;
            gap:15px;
            margin-top:10px;
            margin-bottom:20px;
        ">

                        <img
                src="${logoTheatre}"
                style="
                    width:80px;
                    flex-shrink:0;
                "
            >

            <div style="text-align:left;">

                <h2 style="
                    margin:0;
                    color:white;
                ">
                    🎵 Soundboard Théâtre
                </h2>

                <div style="
                    color:#B57EDC;
                    font-style:italic;
                    margin-top:4px;
                ">
                    Souffler n'est pas jouer
                </div>

            </div>

        </div>

        <div style="
            width:90%;
            height:2px;
            margin:0 auto 25px auto;
            background:linear-gradient(
                to right,
                transparent,
                #B57EDC,
                transparent
            );
        "></div>

        <div style="
            background:#2b2b2b;
            border:1px solid #B57EDC;
            border-radius:12px;
            padding:20px;
            margin:0 20px 25px 20px;
            box-shadow:0 5px 15px rgba(0,0,0,.4);
        ">

            <p>
                <b>Version :</b>
                ${app.getVersion()}
            </p>

            <p>
                <b>Auteur :</b>
                Didier LOISEAU
            </p>

            <div style="
                height:1px;
                background:#555;
                margin:15px 0;
            "></div>

            <p>
                <b>Licence :</b>
                Usage interne
            </p>

            <p style="
                font-size:12px;
                color:#cccccc;
                line-height:1.6;
                margin-top:12px;
            ">
                © ${new Date().getFullYear()} Didier LOISEAU<br>
                Tous droits réservés.<br>
                Cette application est destinée à l'exploitation
                son et vidéo du Théâtre de Boulogne.
            </p>

        </div>

        <div style="
            display:flex;
            justify-content:center;
            margin-top:25px;
        ">

            <button
                onclick="window.close()"
                style="
                    padding:10px 30px;
                    border:none;
                    border-radius:8px;
                    background:#B57EDC;
                    color:white;
                    font-weight:bold;
                    cursor:pointer;
                    font-size:15px;
                "
                onmouseover="this.style.background='#800080'"
                onmouseout="this.style.background='#B57EDC'"
            >
                Fermer
            </button>

        </div>

    </div>

        <div style="
            position:absolute;
            right:12px;
            bottom:12px;
            width:36px;
            height:36px;
            background:white;
            border-radius:50%;
            border:2px solid #d9ad42;
            display:flex;
            align-items:center;
            justify-content:center;
        ">
            <img
                src="${logoDL}"
                style="
                    width:32px;
                "
            >
        </div>

</body>
</html>
`;

    const aboutWindow = new BrowserWindow({
        width: 500,
        height: 560,
        frame: false,
        show: false,
        backgroundColor: getModalTheme().background,
        parent: mainWindow,
        modal: true,
        icon: path.join(__dirname, "icone.ico"),
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true
        }
    });

    aboutWindow.removeMenu();
    aboutWindow.once("ready-to-show", () => {
        if (!aboutWindow.isDestroyed()) aboutWindow.show();
    });

        try {
        // Charger le HTML directement sans passer par modalUrl() pour éviter la corruption des données base64
        const themedHtml = html; // Ne pas appliquer le thème pour cette fenêtre
        const secured = /<head>/i.test(themedHtml)
            ? themedHtml.replace(/<head>/i, `<head>${MODAL_CSP}`)
            : themedHtml.replace(/<html[^>]*>/i, match => `${match}<head>${MODAL_CSP}</head>`);
        
        await aboutWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(secured));
    } catch (error) {
        if (aboutWindow.isDestroyed()) return;
        aboutWindow.close();
        throw error;
    }
}


ipcMain.on("menu-new-sound", () => {
    mainWindow?.webContents.send(
        "menu-new-sound"
    );
});

ipcMain.on("menu-delete-last", () => {
    mainWindow?.webContents.send(
        "DeleteLastButton"
    );
});

ipcMain.on("menu-reset", () => {
    mainWindow?.webContents.send(
        "onMenuReset"
    );
});

ipcMain.on("menu-import", () => {
    mainWindow?.webContents.send(
        "menu-import"
    );
});

ipcMain.on("menu-export", () => {
    mainWindow?.webContents.send(
        "menu-export"
    );
});

ipcMain.on("menu-about", async () => {
    try {
        console.log("Tentative d'ouverture de la fenêtre À propos...");
        await showAboutWindow();
        console.log("Fenêtre À propos ouverte avec succès");
    } catch (error) {
        console.error("Impossible d'ouvrir la fenêtre À propos :", error);
        dialog.showErrorBox("À propos", `Impossible d'ouvrir la fenêtre À propos.\n\nErreur : ${error.message}`);
    }
});

ipcMain.on("menu-quit", () => {
    app.quit();
});





function createWindow() {
    const { workAreaSize } =
    screen.getPrimaryDisplay();

mainWindow = new BrowserWindow({
    width: Math.floor(
        workAreaSize.width * 0.9
    ),
    height: Math.floor(
        workAreaSize.height * 0.9
    ),
    frame: false,
    titleBarStyle: "hidden",
    backgroundColor: getModalTheme().background,
    icon: path.join(__dirname, "icone.ico"),
    webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false
    }
});
mainWindow.loadFile(
    path.join(__dirname, "index.html")
);

//mainWindow.webContents.openDevTools({
//    mode: "detach"
//});


mainWindow.maximize();

function resolveChildPath(baseDir, fileName) {
  if (
    typeof fileName !== "string" ||
    !fileName ||
    path.basename(fileName) !== fileName
  ) {
    throw new Error("Nom de fichier invalide.");
  }

  const base = path.resolve(baseDir);
  const resolved = path.resolve(base, fileName);

  if (path.dirname(resolved) !== base) {
    throw new Error("Chemin de fichier non autorisé.");
  }

  return resolved;
}

 


    Menu.setApplicationMenu(null);

    mainWindow.on("closed", () => {
        mainWindow = null;
    });
}

process.on("uncaughtException", error => {
    console.error("Erreur non gérée :", error);
});

process.on("unhandledRejection", reason => {
    console.error("Promesse rejetée non gérée :", reason);
});

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on("second-instance", () => {
        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    });
}

// Les fenêtres ne doivent jamais ouvrir de nouvelles fenêtres ni naviguer ailleurs.
app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", event => event.preventDefault());
    contents.on("will-attach-webview", event => event.preventDefault());
});

app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
        const appPage = webContents.getURL().startsWith("file://") &&
            details?.requestingUrl?.startsWith("file://");
        callback(permission === "speaker-selection" && appPage);
    });
    // Autorise la sélection d’une sortie depuis la page locale, sans autoriser l’accès au microphone.
    session.defaultSession.setPermissionCheckHandler((_wc, permission, _origin, details) =>
        ["media", "speaker-selection"].includes(permission) &&
            details?.requestingUrl?.startsWith("file://")
    );

    try {
        initializeStoragePaths();
        ensureSoundboardFolders();
    } catch (error) {
        console.error("Initialisation des dossiers impossible :", error);
        dialog.showErrorBox("Dossiers indisponibles", `Impossible d’initialiser les dossiers de l’application :\n${error.message}`);
        app.quit();
        return;
    }

    createWindow();

});


app.on("window-all-closed", () => {
    app.quit();
});

