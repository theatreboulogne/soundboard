"use strict";

const mediaGains = new WeakMap();
const normalizationCache = new Map();
const pendingMediaAnalysis = new Map();
const DEFAULT_FADE_SECONDS = 3;
const MAX_FADE_SECONDS = 20;
const activeFades = new Map();
let fadeCountdownInterval = null;
let normalizationPromptQueue = Promise.resolve();
let audioOutputWarningShown = false;

function getFadeDuration() {
  const duration = readStorage(STORAGE_KEYS.fadeDuration, DEFAULT_FADE_SECONDS);
  if (Number.isInteger(duration) && duration >= 1 && duration <= MAX_FADE_SECONDS) return duration;
  console.warn("Durée de fondu enregistrée invalide :", duration);
  return DEFAULT_FADE_SECONDS;
}

function updateFadeButtonTitle() {
  const duration = getFadeDuration();
  document.getElementById("btnFadeOut").title =
    `Fondu sur ${duration} seconde${duration > 1 ? "s" : ""} ; clic droit pour régler la durée`;
}

async function configureFadeDuration() {
  let value = String(getFadeDuration());
  while (true) {
    value = await showPrompt(`Durée du fondu en secondes (de 1 à ${MAX_FADE_SECONDS}) :`, value);
    if (value === null) return;
    const text = value.trim();
    const duration = Number(text);
    if (!/^\d+$/.test(text) || !Number.isInteger(duration) || duration < 1 || duration > MAX_FADE_SECONDS) {
      await showInfo(`Saisissez un nombre entier de 1 à ${MAX_FADE_SECONDS} secondes.`);
      continue;
    }
    if (!writeStorage(STORAGE_KEYS.fadeDuration, duration)) {
      await showInfo("Impossible d’enregistrer la durée du fondu.");
      return;
    }
    updateFadeButtonTitle();
    return;
  }
}

function getSelectedAudioOutput() {
  const saved = readStorage(STORAGE_KEYS.audioOutput, "default");
  return typeof saved === "string" && saved ? saved : "default";
}

function routeToOutput(media) {
  const context = ensureMeterContext();
  const source = context.createMediaElementSource(media);
  const gain = context.createGain();
  const fade = context.createGain();
  const clip = context.createGain();
  source.connect(gain);
  gain.connect(fade);
  fade.connect(clip);
  clip.connect(meter.mixer);
  mediaGains.set(media, { source, gain, fade, clip, fadeTimer: null, clipTimer: null, abort: new AbortController() });
  if (context.state === "suspended") {
    context.resume().catch(error => console.error("Impossible d'activer la sortie audio :", error));
  }
  return media;
}

function releaseMedia(media) {
  const nodes = mediaGains.get(media);
  if (!nodes) return;
  if (nodes.fadeTimer !== null) clearTimeout(nodes.fadeTimer);
  if (nodes.clipTimer !== null) clearTimeout(nodes.clipTimer);
  nodes.abort.abort();
  nodes.source.disconnect();
  nodes.gain.disconnect();
  nodes.fade.disconnect();
  nodes.clip.disconnect();
  mediaGains.delete(media);
  if (activeFades.delete(media)) updateFadeCountdown();
}

function updateFadeCountdown() {
  const button = document.getElementById("btnFadeOut");
  if (activeFades.size === 0) {
    if (fadeCountdownInterval !== null) clearInterval(fadeCountdownInterval);
    fadeCountdownInterval = null;
    button.textContent = "Fade out";
    button.removeAttribute("aria-label");
    return;
  }

  const end = Math.max(...activeFades.values());
  const seconds = Math.max(1, Math.ceil((end - performance.now()) / 1000));
  button.textContent = `${seconds} s`;
  button.setAttribute("aria-label", `Fondu en cours : ${seconds} secondes restantes`);
}

function fadeOutMedia(media, stop) {
  const nodes = mediaGains.get(media);
  if (!nodes) {
    console.error("Fondu impossible : média non connecté à la sortie audio.");
    return;
  }
  if (nodes.fadeTimer !== null) return;
  if (media.paused) {
    stop();
    return;
  }

  const now = ensureMeterContext().currentTime;
  const duration = getFadeDuration();
  if (nodes.fadeInEndTime > now) {
    const progress = (now - nodes.fadeInStartTime) / (nodes.fadeInEndTime - nodes.fadeInStartTime);
    const currentGain = Math.min(1, Math.max(0, progress));
    nodes.fade.gain.cancelScheduledValues(now);
    nodes.fade.gain.setValueAtTime(currentGain, now);
  } else {
    nodes.fade.gain.setValueAtTime(1, now);
  }
  nodes.fadeInStartTime = null;
  nodes.fadeInEndTime = null;
  nodes.fade.gain.linearRampToValueAtTime(0, now + duration);
  activeFades.set(media, performance.now() + duration * 1000);
  nodes.fadeTimer = setTimeout(() => {
    nodes.fadeTimer = null;
    activeFades.delete(media);
    updateFadeCountdown();
    stop();
  }, duration * 1000);
  updateFadeCountdown();
  if (fadeCountdownInterval === null) {
    fadeCountdownInterval = setInterval(updateFadeCountdown, 100);
  }
}

function fadeInMedia(media, duration = getFadeDuration()) {
  const nodes = mediaGains.get(media);
  if (!nodes) throw new Error("Fondu d’entrée impossible : média non connecté à la sortie audio.");
  if (!Number.isInteger(duration) || duration < 1 || duration > MAX_FADE_SECONDS) {
    throw new Error("Durée de fondu d’entrée invalide.");
  }

  const now = ensureMeterContext().currentTime;
  nodes.fade.gain.cancelScheduledValues(now);
  nodes.fade.gain.setValueAtTime(0, now);
  nodes.fade.gain.linearRampToValueAtTime(1, now + duration);
  nodes.fadeInStartTime = now;
  nodes.fadeInEndTime = now + duration;
}

async function calculateNormalizationGain(buffer) {
  const blockSize = Math.max(1, Math.round(buffer.sampleRate * 0.4));
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const blocks = [];
  let peak = 0;

  for (let start = 0; start < buffer.length; start += blockSize) {
    const end = Math.min(buffer.length, start + blockSize);
    let energy = 0;
    for (const samples of channels) {
      for (let i = start; i < end; i += 1) {
        const sample = samples[i];
        peak = Math.max(peak, Math.abs(sample));
        energy += sample * sample;
      }
    }
    const count = (end - start) * channels.length;
    const mean = energy / count;
    if (mean >= 1e-5) blocks.push({ mean, count });
    if ((start / blockSize + 1) % 16 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (!blocks.length || !peak) return 1;
  const average = blocks.reduce((sum, block) => sum + block.mean * block.count, 0) /
    blocks.reduce((sum, block) => sum + block.count, 0);
  const audible = blocks.filter(block => block.mean >= average * 0.1);
  const energy = audible.reduce((sum, block) => sum + block.mean * block.count, 0) /
    audible.reduce((sum, block) => sum + block.count, 0);
  return Math.min(4, 0.1 / Math.sqrt(energy), 0.891 / peak);
}

async function calculateWaveform(buffer) {
  const count = Math.min(buffer.length, 600000, Math.max(4800, Math.ceil(buffer.length / buffer.sampleRate * 100)));
  const peaks = new Float32Array(count * 2);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  let deadline = performance.now() + 12;

  for (let bin = 0; bin < count; bin += 1) {
    const start = Math.floor(bin * buffer.length / count);
    const end = Math.floor((bin + 1) * buffer.length / count);
    let min = 0;
    let max = 0;
    for (const samples of channels) {
      for (let i = start; i < end; i += 1) {
        min = Math.min(min, samples[i]);
        max = Math.max(max, samples[i]);
      }
    }
    peaks[bin * 2] = min;
    peaks[bin * 2 + 1] = max;
    if (performance.now() >= deadline) {
      await new Promise(resolve => setTimeout(resolve, 0));
      deadline = performance.now() + 12;
    }
  }
  return peaks;
}

async function analyzeMedia(url, includeWaveform = true) {
  const info = await electronAPI.getMediaAnalysisInfo(url);
  const cached = normalizationCache.get(url);
  if (cached && cached.size === info.size && cached.mtimeMs === info.mtimeMs &&
      (!includeWaveform || cached.waveform)) {
    return cached;
  }

  const pending = pendingMediaAnalysis.get(url);
  if (pending && pending.size === info.size && pending.mtimeMs === info.mtimeMs) {
    if (includeWaveform) pending.includeWaveform = true;
    return pending.promise;
  }

  const entry = { ...info, includeWaveform };
  entry.promise = (async () => {
    const bytes = await electronAPI.readMediaForAnalysis(url);
    const after = await electronAPI.getMediaAnalysisInfo(url);
    if (info.size !== after.size || info.mtimeMs !== after.mtimeMs) {
      throw new Error("Le fichier a changé pendant son analyse.");
    }
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const buffer = await ensureMeterContext().decodeAudioData(data);
    const gain = await calculateNormalizationGain(buffer);
    const waveform = entry.includeWaveform ? await calculateWaveform(buffer) : null;
    const result = { ...info, gain, waveform };
    if (pendingMediaAnalysis.get(url) === entry) normalizationCache.set(url, result);
    return result;
  })();
  pendingMediaAnalysis.set(url, entry);
  try {
    return await entry.promise;
  } finally {
    if (pendingMediaAnalysis.get(url) === entry) pendingMediaAnalysis.delete(url);
  }
}

async function normalizationGain(url) {
  return (await analyzeMedia(url, false)).gain;
}

async function confirmUnnormalizedPlayback(isCurrent) {
  const previous = normalizationPromptQueue;
  let release;
  normalizationPromptQueue = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    if (!isCurrent()) return false;
    return await showConfirm("Impossible d'analyser ce fichier pour harmoniser son volume.\n\nLe lire sans harmonisation ?");
  } finally {
    release();
  }
}

async function startNormalizedMedia(media, isCurrent, options = {}) {
  await applySavedOutputToAll();
  if (!isCurrent()) return;
  try {
    const gain = await normalizationGain(media.src);
    if (!isCurrent()) return;
    mediaGains.get(media).gain.gain.value = gain;
  } catch (error) {
    if (!isCurrent()) return;
    console.error("Impossible d'harmoniser le média :", error);
    const playAnyway = await confirmUnnormalizedPlayback(isCurrent);
    if (!playAnyway || !isCurrent()) {
      if (isCurrent()) {
        if (options.onDecline) options.onDecline();
        else stopCurrentSound();
      }
      return;
    }
  }
  if (!isCurrent()) return;
  if (options.prepare && !(await options.prepare())) return;
  if (!isCurrent()) return;
  await ensureMeterContext().resume();
  if (!isCurrent()) return;
  options.beforePlay?.();
  if (isCurrent()) await media.play();
}

async function listAudioOutputs() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter(
      (device) =>
        device.kind === "audiooutput" &&
        device.deviceId &&
        device.deviceId !== "communications",
    );
  } catch {
    return [];
  }
}

async function chooseAudioOutput(deviceId) {
  const mediaDevices = navigator.mediaDevices;
  if (deviceId === "default") {
    await setAudioOutput(deviceId);
    return;
  }
  if (typeof mediaDevices?.selectAudioOutput !== "function") {
    if (typeof deviceId === "string" && deviceId) {
      await setAudioOutput(deviceId);
      return;
    }
    throw new Error("Le sélecteur de sortie audio n’est pas pris en charge.");
  }

  const device = deviceId
    ? await mediaDevices.selectAudioOutput({ deviceId })
    : await mediaDevices.selectAudioOutput();
  if (!device?.deviceId) throw new Error("Aucune sortie audio n’a été sélectionnée.");
  await setAudioOutput(device.deviceId);
}

async function applySavedOutputToAll() {
  const deviceId = getSelectedAudioOutput();
  const context = ensureMeterContext();
  if (typeof context.setSinkId === "function") {
    try {
      await context.setSinkId(deviceId);
    } catch (error) {
      if (deviceId === "default") throw error;
      console.error("La sortie audio mémorisée est indisponible :", error);
      await context.setSinkId("default");
      if (!audioOutputWarningShown) {
        audioOutputWarningShown = true;
        await showInfo("La sortie audio mémorisée n’est pas accessible. Sélectionnez à nouveau votre périphérique dans « Sortie audio ».");
      }
    }
  } else if (deviceId !== "default") {
    throw new Error("Le choix de sortie audio n'est pas pris en charge.");
  }
}

async function setAudioOutput(deviceId) {
  const context = ensureMeterContext();
  if (typeof context.setSinkId === "function") {
    await context.setSinkId(deviceId);
  } else if (deviceId !== "default") {
    throw new Error("Le choix de sortie audio n'est pas pris en charge.");
  }
  if (!writeStorage(STORAGE_KEYS.audioOutput, deviceId)) {
    throw new Error("Impossible d’enregistrer la sortie audio choisie.");
  }
  audioOutputWarningShown = false;
}

// Rebascule sur la sortie mémorisée dès qu'un périphérique est (re)connecté.
navigator.mediaDevices?.addEventListener?.("devicechange", () => {
  if (meter.context) {
    applySavedOutputToAll().catch(error => console.error("Impossible de rétablir la sortie audio :", error));
  }
});


