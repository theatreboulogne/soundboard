"use strict";

const fs = require("fs/promises");
const { constants } = require("fs");
const path = require("path");

const extensions = new Set([".mp3", ".wav", ".ogg", ".m4a", ".mp4"]);
const samplerIds = new Set(["btnCustom1", "btnCustom2", "btnCustom3", "btnCustom4", "btnCustom5"]);
const allSamplerIds = new Set(["btnPreset1", "btnPreset2", ...samplerIds]);

function validateSnapshot(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.pageMeta) ||
      data.pageMeta.length < 1 || data.pageMeta.length > 12 ||
      !data.pages || typeof data.pages !== "object" || Array.isArray(data.pages) ||
      !data.customSounds || typeof data.customSounds !== "object" || Array.isArray(data.customSounds) ||
      (data.samplerNames !== undefined &&
        (!data.samplerNames || typeof data.samplerNames !== "object" || Array.isArray(data.samplerNames))) ||
      !data.settings || typeof data.settings !== "object" || Array.isArray(data.settings)) {
    throw new Error("Configuration de sauvegarde invalide.");
  }
  const ids = new Set();
  for (const page of data.pageMeta) {
    if (!page || typeof page.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(page.id) ||
        typeof page.label !== "string" || !page.label.trim() || page.label.length > 30 || ids.has(page.id)) {
      throw new Error("Liste des pages invalide.");
    }
    ids.add(page.id);
    const sounds = data.pages[page.id];
    const samplers = data.customSounds[page.id];
    if (!sounds || typeof sounds !== "object" || Array.isArray(sounds) ||
        !samplers || typeof samplers !== "object" || Array.isArray(samplers) ||
        Object.keys(sounds).length > 10000) throw new Error("Contenu d’une page invalide.");
    const shortcuts = new Set();
    for (const [key, sound] of Object.entries(sounds)) {
      if (!/^(0|[1-9]\d{0,4})$/.test(key) || !sound || typeof sound !== "object" || Array.isArray(sound) ||
          typeof sound.path !== "string" || typeof sound.label !== "string" ||
          typeof sound.fileName !== "string") throw new Error("Son invalide dans la sauvegarde.");
      if (sound.shortcut !== undefined && (!/^[A-Z]$/.test(sound.shortcut) || shortcuts.has(sound.shortcut))) {
        throw new Error("Raccourci invalide ou dupliqué.");
      }
      if (sound.shortcut) shortcuts.add(sound.shortcut);
      if (sound.fadeIn !== undefined && typeof sound.fadeIn !== "boolean") {
        throw new Error("Réglage de fondu d’entrée invalide.");
      }
      if (sound.clip && (!Number.isFinite(sound.clip.start) || !Number.isFinite(sound.clip.end) ||
          sound.clip.start < 0 || sound.clip.end <= sound.clip.start)) throw new Error("Bornes d’extrait invalides.");
    }
    for (const [id, file] of Object.entries(samplers)) {
      if (!samplerIds.has(id) || (file !== null && typeof file !== "string")) {
        throw new Error("Sampler invalide dans la sauvegarde.");
      }
    }
    if (data.samplerNames !== undefined) {
      const names = data.samplerNames[page.id];
      if (!names || typeof names !== "object" || Array.isArray(names)) {
        throw new Error("Noms de samplers invalides dans la sauvegarde.");
      }
      for (const [id, name] of Object.entries(names)) {
        if (!allSamplerIds.has(id) || typeof name !== "string" || !name.trim() || name.length > 30) {
          throw new Error("Nom de sampler invalide dans la sauvegarde.");
        }
      }
    }
  }
  if (!ids.has(data.currentPage)) throw new Error("Page courante invalide.");
  if (Object.keys(data.pages).some(id => !ids.has(id)) ||
      Object.keys(data.customSounds).some(id => !ids.has(id))) {
    throw new Error("Pages inattendues dans la sauvegarde.");
  }
  if (data.samplerNames !== undefined &&
      (!data.samplerNames || typeof data.samplerNames !== "object" || Array.isArray(data.samplerNames) ||
       Object.keys(data.samplerNames).some(id => !ids.has(id)))) {
    throw new Error("Pages de noms de samplers inattendues dans la sauvegarde.");
  }
  const { theme, audioOutput, fadeDuration } = data.settings;
  if (!["violet", "blue", "green", "orange", "gold", "cyan", "dark", "light"].includes(theme) ||
      typeof audioOutput !== "string" || !audioOutput || audioOutput.length > 1024 ||
      !Number.isInteger(fadeDuration) || fadeDuration < 1 || fadeDuration > 20) {
    throw new Error("Réglages invalides dans la sauvegarde.");
  }
  for (const key of ["simultaneousButtons", "simultaneousSamplers"]) {
    if (data.settings[key] !== undefined && typeof data.settings[key] !== "boolean") {
      throw new Error("Réglages de lecture simultanée invalides dans la sauvegarde.");
    }
  }
  }

function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function mapPaths(data, transform) {
  for (const page of data.pageMeta) {
    for (const sound of Object.values(data.pages[page.id])) {
      if (sound.path) sound.path = await transform(sound.path);
    }
    const samplers = data.customSounds[page.id];
    for (const id of Object.keys(samplers)) {
      if (samplers[id]) samplers[id] = await transform(samplers[id]);
    }
  }
}

async function exportPortableBackup(snapshot, parent, allowedRoots) {
  const data = structuredClone(snapshot);
  validateSnapshot(data);
  const roots = [];
  for (const root of allowedRoots) {
    try { roots.push(await fs.realpath(root)); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const folder = await fs.mkdtemp(path.join(parent, "Sauvegarde-Soundboard-"));
  const mediaFolder = path.join(folder, "media");
  await fs.mkdir(mediaFolder);
  const copied = new Map();
  await mapPaths(data, async candidate => {
    const source = await fs.realpath(candidate);
    if (!roots.some(root => isWithin(root, source))) throw new Error(`Fichier hors des dossiers autorisés : ${candidate}`);
    const ext = path.extname(source).toLowerCase();
    if (!extensions.has(ext) || !(await fs.stat(source)).isFile()) throw new Error(`Fichier média invalide : ${candidate}`);
    if (copied.has(source)) return copied.get(source);
    const name = `${String(copied.size + 1).padStart(6, "0")}${ext}`;
    await fs.copyFile(source, path.join(mediaFolder, name), constants.COPYFILE_EXCL);
    copied.set(source, name);
    return name;
  });
  await fs.writeFile(path.join(folder, "soundboard-backup.json"),
    JSON.stringify({ format: "soundboard-portable", version: 1, data }, null, 2), { flag: "wx" });
  return { folder, files: copied.size };
}

async function restorePortableBackup(folder, soundsDir) {
  const root = await fs.realpath(folder);
  const manifestPath = path.join(root, "soundboard-backup.json");
  const manifestReal = await fs.realpath(manifestPath);
  if (!isWithin(root, manifestReal) || !(await fs.stat(manifestReal)).isFile()) throw new Error("Fichier de sauvegarde invalide.");
  if ((await fs.stat(manifestReal)).size > 10 * 1024 * 1024) throw new Error("Fichier de sauvegarde trop volumineux.");
  const manifest = JSON.parse(await fs.readFile(manifestReal, "utf8"));
  if (manifest.format !== "soundboard-portable" || manifest.version !== 1) throw new Error("Format de sauvegarde inconnu.");
  const data = manifest.data;
  validateSnapshot(data);
  const sources = new Map();
  await mapPaths(structuredClone(data), async name => {
    if (!/^\d{6}\.(mp3|wav|ogg|m4a|mp4)$/.test(name)) throw new Error("Nom de média invalide dans la sauvegarde.");
    if (!sources.has(name)) {
      const source = await fs.realpath(path.join(root, "media", name));
      if (!isWithin(root, source) || !(await fs.stat(source)).isFile()) throw new Error("Média de sauvegarde invalide.");
      sources.set(name, source);
    }
    return name;
  });
  await fs.mkdir(soundsDir, { recursive: true });
  const destination = await fs.mkdtemp(path.join(soundsDir, "Restauration-"));
  for (const [name, source] of sources) {
    await fs.copyFile(source, path.join(destination, name), constants.COPYFILE_EXCL);
  }
  await mapPaths(data, async name => path.join(destination, name));
  return { data, destination, files: sources.size };
}

module.exports = { exportPortableBackup, restorePortableBackup };
