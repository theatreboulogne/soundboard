"use strict";

function showInfo(message) {
    return showDialog(message, false);
  }

function showConfirm(message) {
    return showDialog(message, true);
  }

function showDialog(message, confirm) {
    return new Promise((resolve) => {
      const overlay = document.getElementById("customDialogOverlay");
      const messageElement = document.getElementById("dialogMessage");
      const buttonsElement = document.getElementById("dialogButtons");

      messageElement.textContent = message;
      buttonsElement.replaceChildren();

      let resolved = false;
      const finish = (value) => {
        if (resolved) return;
        resolved = true;
        overlay.classList.remove("is-open");
        document.removeEventListener("keydown", onKeyDown);
        resolve(value);
      };
      const onKeyDown = (event) => {
        if (event.key === "Escape") finish(false);
      };

      const addButton = (text, value) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "dialog-btn";
        button.textContent = text;
        button.addEventListener("click", () => finish(value), { once: true });
        buttonsElement.appendChild(button);
        return button;
      };

      const firstButton = confirm
        ? addButton("Oui", true)
        : addButton("OK", undefined);

      if (confirm) addButton("Non", false);

      document.addEventListener("keydown", onKeyDown);
      overlay.classList.add("is-open");
      firstButton.focus();
    });
  }

function showPrompt(message, defaultValue = "") {
    return new Promise((resolve) => {
      const overlay = document.getElementById("customDialogOverlay");
      const messageElement = document.getElementById("dialogMessage");
      const buttonsElement = document.getElementById("dialogButtons");

      messageElement.textContent = message;
      buttonsElement.replaceChildren();

      const input = document.createElement("input");
      input.type = "text";
      input.className = "dialog-input";
      input.setAttribute("aria-label", message);
      input.maxLength = PAGE_LABEL_MAX_LENGTH;
      input.value = defaultValue;
      input.autocomplete = "off";
      messageElement.appendChild(input);

      let resolved = false;
      const finish = (value) => {
        if (resolved) return;
        resolved = true;
        overlay.classList.remove("is-open");
        document.removeEventListener("keydown", onKeyDown);
        resolve(value);
      };
      const onKeyDown = (event) => {
        if (event.key === "Escape") finish(null);
        if (event.key === "Enter") finish(input.value);
      };

      const addButton = (text, value) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "dialog-btn";
        button.textContent = text;
        button.addEventListener("click", () => finish(value()), { once: true });
        buttonsElement.appendChild(button);
      };

      addButton("OK", () => input.value);
      addButton("Annuler", () => null);

      document.addEventListener("keydown", onKeyDown);
      overlay.classList.add("is-open");
      input.focus();
      input.select();
    });
  }

async function chooseAndValidateFile(chooser) {
    if (typeof chooser !== "function") return null;

    const file = await chooser();
    if (!file) return null;

    if (!isAllowedMediaFile(file)) {
      await showInfo(
        "Format non autorisé.\n\nFormats acceptés : MP3, WAV, OGG, M4A et MP4.",
      );
      return null;
    }

    return file;
  }

async function renameLabel(defaultName = "", existingFiles = []) {
  return new Promise((resolve) => {
const escapeModalText = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

// 1. Génération de la liste des fichiers existants
let filesHtml = "";
if (existingFiles.length > 0) {
  filesHtml = `
    <div style="margin-bottom: 15px; text-align: left;">
      <label style="display: block; font-size: 12px; font-weight: 600; margin-bottom: 6px; color: var(--text-muted);">
        📁 Fichiers existants (cliquer pour écraser) :
      </label>
      <div style="max-height: 90px; overflow-y: auto; border: 1px solid var(--panel-soft); border-radius: 6px; padding: 6px; background: var(--background); display: flex; flex-wrap: wrap; gap: 6px;">
        ${existingFiles.map(file => {
          const nameWithoutExt =
typeof file === "object"
    ? file.name
    : String(file).replace(
        /\.json$/i,
        ""
      );
          return `
            <span class="file-badge"
                  data-name="${escapeModalText(nameWithoutExt)}"
                  style="background: var(--panel); color: var(--text-muted); padding: 3px 8px; border-radius: 4px; font-size: 11px; cursor: pointer; user-select: none; border: 1px solid var(--panel-soft); transition: background 0.2s;"
                  >
              ${escapeModalText(nameWithoutExt)}
            </span>
          `;
        }).join('')}
      </div>
    </div>
  `;
} else {
  filesHtml = `
    <div style="margin-bottom: 15px; text-align: left; font-size: 11px; color: #888; font-style: italic;">
      Aucun fichier trouvé dans le dossier Sauvegarde.
    </div>
  `;
}

// 2. Gabarit complet de la modale HTML
const modalTemplate = `
  <div id="custom-modal-rename" class="export-modal-overlay" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.7); display: flex; align-items: center; justify-content: center; z-index: 9999; font-family: system-ui, -apple-system, sans-serif;">
    <div class="export-modal-panel" style="background: var(--panel); color: var(--text-muted); padding: 20px; border-radius: 8px; width: 360px; box-shadow: 0 8px 24px rgba(0,0,0,0.5); border: 1px solid var(--panel-soft);">
      <h3 style="margin-top: 0; margin-bottom: 15px; font-size: 15px; font-weight: 600; letter-spacing: 0.5px;">📤 EXPORTER LA PAGE</h3>
      
      <!-- Zone des fichiers au-dessus de la saisie -->
      ${filesHtml}
      
      <!-- Champ de saisie principale -->
      <div style="text-align: left;">
        <label for="modal-filename-input" style="display: block; font-size: 12px; font-weight: 600; margin-bottom: 6px; color: var(--text-muted);">Nom du nouveau fichier :</label>
        <input type="text" id="modal-filename-input" value="${defaultName}" style="width: 100%; padding: 8px; background: var(--panel-soft); border: 1px solid var(--accent); border-radius: 4px; color: var(--text-muted); box-sizing: border-box; font-size: 13px; outline: none;" autocomplete="off" />
      </div>
      
      <!-- Boutons de contrôle -->
      <div style="margin-top: 20px; text-align: right; display: flex; justify-content: flex-end; gap: 10px;">
        <button id="modal-cancel-btn" style="padding: 7px 14px; background: transparent; border: 1px solid var(--panel-soft); color: var(--text-muted); border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 500;">Annuler</button>
        <button id="modal-confirm-btn" style="padding: 7px 14px; background: var(--accent); border: none; color: white; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 500;">Exporter</button>
      </div>
    </div>
  </div>
`;

// 3. Injection dans le DOM
document.body.insertAdjacentHTML('beforeend', modalTemplate);
const modalElement = document.getElementById('custom-modal-rename');
requestAnimationFrame(() => modalElement.classList.add('is-open'));
document.querySelectorAll("#custom-modal-rename .file-badge").forEach((badge) => {
  badge.addEventListener("click", () => {
    const input = document.getElementById("modal-filename-input");
    input.value = badge.dataset.name;
    input.focus();
  });
});

const inputElement = document.getElementById('modal-filename-input');

// Focus & sélection automatique du texte à l'ouverture
inputElement.focus();
inputElement.select();

// Gestion du clic de validation (ou touche Entrée)
const handleConfirm = () => {
  const val = inputElement.value;
  modalElement.remove();
  resolve(val);
};

document.getElementById('modal-confirm-btn').onclick = handleConfirm;

inputElement.onkeydown = (e) => {
  if (e.key === 'Enter') handleConfirm();
  if (e.key === 'Escape') {
    modalElement.remove();
    resolve(null);
  }
};

// Gestion du clic d'annulation
document.getElementById('modal-cancel-btn').onclick = () => {
  modalElement.remove();
  resolve(null);
};
  });
}
