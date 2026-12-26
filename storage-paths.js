"use strict";

const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

function checkWritable(folder) {
  const probe = path.join(folder, `.soundboard-write-test-${randomUUID()}`);
  const descriptor = fs.openSync(probe, "wx");
  try {
    fs.closeSync(descriptor);
  } finally {
    fs.unlinkSync(probe);
  }
}

function prepareLocation(baseDir) {
  fs.mkdirSync(baseDir, { recursive: true });
  const backupDir = path.join(baseDir, "Sauvegarde");
  fs.mkdirSync(backupDir, { recursive: true });
  checkWritable(baseDir);
  checkWritable(backupDir);
  return { baseDir, backupDir, themePath: path.join(baseDir, "theme.json") };
}

function copyLegacyBackups(oldDir, location) {
  const errors = [];
  let entries;
  try {
    entries = fs.readdirSync(oldDir, { withFileTypes: true });
  } catch (error) {
    if (error.code !== "ENOENT") errors.push(`Lecture de l’ancien dossier impossible : ${error.message}`);
    return errors;
  }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".json")) continue;
    const source = path.join(oldDir, entry.name);
    try {
      if (entry.name.toLowerCase() === "theme.json") {
        try {
          fs.copyFileSync(source, location.themePath, fs.constants.COPYFILE_EXCL);
        } catch (error) {
          if (error.code !== "EEXIST") throw error;
        }
        continue;
      }
      const sourceContent = fs.readFileSync(source);
      const stem = entry.name.slice(0, -5);
      for (let i = 0; ; i++) {
        const name = i === 0 ? entry.name : `${stem} - copie ${i}.json`;
        const target = path.join(location.backupDir, name);
        try {
          fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
          break;
        } catch (error) {
          if (error.code !== "EEXIST") throw error;
          if (fs.readFileSync(target).equals(sourceContent)) break;
        }
      }
    } catch (error) {
      errors.push(`${entry.name} : ${error.message}`);
    }
  }
  return errors;
}

function initializeWritableStorage(installationDir, userDataDir, oldDir) {
  let location;
  let fallbackReason = null;
  try {
    location = prepareLocation(installationDir);
  } catch (error) {
    fallbackReason = error.message;
    location = prepareLocation(userDataDir);
  }
  const marker = path.join(location.baseDir, ".soundboard-migration-v1");
  let migrationErrors = [];
  if (!fs.existsSync(marker)) {
    migrationErrors = copyLegacyBackups(oldDir, location);
    if (!migrationErrors.length) {
      try {
        fs.writeFileSync(marker, "Migration terminée\n", { flag: "wx" });
      } catch (error) {
        if (error.code !== "EEXIST") migrationErrors.push(`Enregistrement de la migration impossible : ${error.message}`);
      }
    }
  }
  return {
    ...location,
    fallbackReason,
    migrationErrors,
  };
}

module.exports = { initializeWritableStorage };
