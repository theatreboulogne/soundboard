"use strict";

function fadeOutCurrentSounds() {
  for (const [index, playback] of activeSounds) {
    fadeOutMedia(playback.media, () => {
      if (activeSounds.get(index) === playback) stopSound(index);
    });
  }
  for (const [id, playback] of activeSamplers) {
    if (!playback.media) {
      stopSampler(id);
      continue;
    }
    fadeOutMedia(playback.media, () => {
      if (activeSamplers.get(id) === playback) stopSampler(id);
    });
  }
}

function stopSound(index) {
  const playback = activeSounds.get(index);
  if (!playback) return;
  activeSounds.delete(index);
  playback.media.pause();
  if (!playback.isVideo) playback.media.currentTime = 0;
  releaseMedia(playback.media);
  if (playback.isVideo) playback.media.remove();
  playback.button.classList.remove("playing");
  playback.button.querySelector(".stop-banner")?.remove();
  playback.button.querySelector(".progress-bar")?.remove();
  updateButton(index);
  updateSettingsAvailability();
}

function stopCurrentSound() {
  for (const index of [...activeSounds.keys()]) stopSound(index);
}

function updateProgress(
  media,
  button,
  progressBar,
  clip,
  index
) {
  if (activeSounds.get(index)?.media !== media) {
return;
  }

  if (
!Number.isFinite(media.duration) ||
media.duration <= 0
  ) {
return;
  }

  const start = clip ? clip.start : 0;
  const end = clip ? clip.end : media.duration;
  const duration = end - start;
  const elapsed = Math.max(0, Math.min(duration, media.currentTime - start));

  const remaining =
Math.max(
  0,
  duration - elapsed
);

 button.dataset.elapsed =
  `${formatTime(elapsed)} / ${formatTime(duration)}`;

button.dataset.remaining =
  `Reste : -${formatTime(remaining)}`;
   

  progressBar.style.width =
`${Math.min(
  100,
  (elapsed / duration) * 100
)}%`;
}

function waitForMediaEvent(media, eventName, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      media.removeEventListener(eventName, onReady);
      media.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    const onReady = () => { cleanup(); resolve(true); };
    const onError = () => { cleanup(); reject(new Error("Impossible de charger le fichier.")); };
    const onAbort = () => { cleanup(); resolve(false); };
    if (signal.aborted) return resolve(false);
    media.addEventListener(eventName, onReady, { once: true });
    media.addEventListener("error", onError, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function setupClipBoundary(media, getEnd, isCurrent, stop, signal) {
  const nodes = mediaGains.get(media);
  const cancelBoundary = () => {
    if (nodes.clipTimer !== null) clearTimeout(nodes.clipTimer);
    nodes.clipTimer = null;
    const now = ensureMeterContext().currentTime;
    nodes.clip.gain.cancelScheduledValues(now);
    nodes.clip.gain.setValueAtTime(1, now);
  };
  const scheduleBoundary = () => {
    if (!isCurrent() || media.paused) return;
    cancelBoundary();
    const remaining = (getEnd() - media.currentTime) / media.playbackRate;
    if (remaining <= 0) {
      stop();
      return;
    }
    const now = ensureMeterContext().currentTime;
    nodes.clip.gain.setValueAtTime(0, now + remaining);
    nodes.clipTimer = setTimeout(() => {
      nodes.clipTimer = null;
      if (!isCurrent()) return;
      if (media.currentTime >= getEnd() - 0.03) stop();
      else scheduleBoundary();
    }, remaining * 1000);
  };
  media.addEventListener("playing", scheduleBoundary, { signal });
  media.addEventListener("waiting", cancelBoundary, { signal });
  media.addEventListener("seeking", cancelBoundary, { signal });
  media.addEventListener("seeked", () => {
    if (!media.paused && media.readyState >= 3) scheduleBoundary();
  }, { signal });
  media.addEventListener("ratechange", scheduleBoundary, { signal });
  media.addEventListener("timeupdate", () => {
    if (isCurrent() && media.currentTime >= getEnd()) stop();
  }, { signal });
  return { cancelBoundary, scheduleBoundary };
}

async function seekClipStart(media, start, signal, isCurrent) {
  if (Math.abs(media.currentTime - start) > 0.001) {
    const seeked = waitForMediaEvent(media, "seeked", signal);
    media.currentTime = start;
    if (!(await seeked)) return false;
  }
  return isCurrent();
}

async function prepareClipPlayback(media, clip, isCurrent, stop = stopCurrentSound) {
  if (!clip) return true;
  const nodes = mediaGains.get(media);
  const signal = nodes.abort.signal;
  if (!Number.isFinite(clip.start) || !Number.isFinite(clip.end) ||
      clip.start < 0 || clip.end <= clip.start) {
    throw new Error("Les bornes de l’extrait sont invalides. Réglez-les à nouveau.");
  }
  if (media.readyState < 1 && !(await waitForMediaEvent(media, "loadedmetadata", signal))) return false;
  if (!isCurrent()) return false;
  if (!Number.isFinite(media.duration) || clip.end > media.duration || clip.start >= media.duration) {
    throw new Error("Les bornes dépassent la durée du fichier. Réglez-les à nouveau.");
  }

  setupClipBoundary(media, () => clip.end, isCurrent, () => {
    if (isCurrent()) stop();
  }, signal);
  return seekClipStart(media, clip.start, signal, isCurrent);
}

function playVideo(videoPath, buttonElement, index, clip, fadeIn) {
    const video = routeToOutput(document.createElement("video"));
    video.src = makeFileUrl(videoPath);
    video.controls = true;
    video.playsInline = true;
    video.style.pointerEvents = "none";
    buttonElement.replaceChildren(video);
    startSoundPlayback(index, buttonElement, video, clip, true, fadeIn);
  }

function playSound(index, buttonElement) {
  const sound = sounds[index];
  if (!sound?.path) return;
    if (activeSounds.has(index)) {
      stopSound(index);
      return;
    }
  if (missingPaths.has(sound.path)) {
      showInfo(`Fichier introuvable :\n${sound.fileName || sound.path}`);
      return;
  }
    if (!getPlaybackSettings().simultaneousButtons) stopCurrentSound();

    const clip = sound.clip ? { ...sound.clip } : null;
    if (getExtension(sound.fileName || sound.path) === ".mp4") {
      playVideo(sound.path, buttonElement, index, clip, sound.fadeIn === true);
      return;
    }
    const audio = routeToOutput(new Audio(makeFileUrl(sound.path)));
    startSoundPlayback(index, buttonElement, audio, clip, false, sound.fadeIn === true);
  }

  function startSoundPlayback(index, button, media, clip, isVideo, fadeIn = false) {
    const playback = { media, button, isVideo };
    activeSounds.set(index, playback);
    button.classList.add("playing");
    addStopBanner(button);
    const progressBar = document.createElement("div");
    progressBar.className = "progress-bar";
    button.appendChild(progressBar);
    updateSettingsAvailability();

    const isCurrent = () => activeSounds.get(index) === playback;
    const stop = () => { if (isCurrent()) stopSound(index); };
    const updateTime = () => updateProgress(media, button, progressBar, clip, index);
    media.addEventListener("loadedmetadata", () => {
      if (!isCurrent()) return;
      saveLocalConfig();
      updateTime();
    });
    media.addEventListener("timeupdate", updateTime);
    media.addEventListener("ended", stop, { once: true });
    media.addEventListener("error", async () => {
      if (!isCurrent()) return;
      stop();
      console.error("Impossible de lire le média :", media.src);
      await showInfo("Impossible de lire le fichier sélectionné.");
    }, { once: true });
    const options = {
      prepare: () => prepareClipPlayback(media, clip, isCurrent, stop),
      onDecline: stop,
    };
    if (fadeIn) options.beforePlay = () => fadeInMedia(media, getFadeDuration());
    startNormalizedMedia(media, isCurrent, options).catch(async error => {
      if (!isCurrent()) return;
      stop();
      console.error("Impossible de lancer le média :", error);
      await showInfo(`Impossible de lire le fichier sélectionné.\n${error.message}`);
    });
  }

function loadDurations() {

    refreshMissingFiles();

  for (const [key, sound] of Object.entries(sounds)) {

if (!sound?.path) continue;

const index = Number(key);

let media;

try {

  media = new Audio();

  media.preload = "metadata";

  media.src = makeFileUrl(sound.path);

} catch (error) {

  console.warn(
    "Chemin audio invalide :",
    sound.fileName,
    error
  );

  continue;
}

media.addEventListener(
  "loadedmetadata",
  () => {

    if (sounds[index] !== sound) {
      return;
    }

    const clip = sound.clip;
    const duration = clip && Number.isFinite(clip.start) && Number.isFinite(clip.end) &&
      clip.start >= 0 && clip.end > clip.start && clip.end <= media.duration
      ? clip.end - clip.start
      : media.duration;
    sound.durationText = `Durée : ${formatTime(duration)}`;

    const button =
      buttons[index];

    if (
      button &&
      !activeSounds.has(index)
    ) {
      button.dataset.timer =
        sound.durationText;
    }

    if (!activeSounds.has(index)) updateButton(index);

    saveLocalConfig();
  },
  { once: true }
);

media.addEventListener(
  "error",
  () => {

    console.warn(
      "Métadonnées indisponibles :",
      sound.fileName
    );

    if (
      sounds[index] === sound
    ) {

      sound.durationText =
        "Durée : --:--";

      updateButton(index);
    }
  },
  { once: true }
);

media.load();
  }
}

function stopPresetSound() {
  for (const id of [...activeSamplers.keys()]) stopSampler(id);
}

function stopSampler(id) {
  const playback = activeSamplers.get(id);
  if (!playback) return;
  activeSamplers.delete(id);
  if (playback.media) {
    playback.media.pause();
    playback.media.currentTime = 0;
    releaseMedia(playback.media);
  }
  playback.button.classList.remove("playing");
  playback.button.querySelector(".stop-banner")?.remove();
  playback.button.querySelector(".progress-bar")?.remove();
  playback.button.removeAttribute("data-elapsed");
  playback.button.removeAttribute("data-remaining");
  updateSettingsAvailability();
}

async function playPresetSound(buttonId, fileName) {
  if (typeof electronAPI?.getPresetPath !== "function") {
    await showInfo("La lecture des sons prédéfinis est indisponible.");
    return;
  }
  await playSampler(buttonId, () => electronAPI.getPresetPath(fileName));
}

async function playSampler(id, getUrl) {
  if (activeSamplers.has(id)) {
    stopSampler(id);
    return;
  }
  if (!getPlaybackSettings().simultaneousSamplers) stopPresetSound();
  const button = document.getElementById(id);
  const playback = { button, media: null };
  activeSamplers.set(id, playback);
  button.classList.add("playing");
  addStopBanner(button);
  updateSettingsAvailability();
  const isCurrent = () => activeSamplers.get(id) === playback;
  const stop = () => { if (isCurrent()) stopSampler(id); };
  try {
    const url = await getUrl();
    if (!isCurrent()) return;
    if (typeof url !== "string" || !url.trim()) throw new Error("Chemin du sampler invalide.");
    const audio = routeToOutput(new Audio(url));
    playback.media = audio;
    const progressBar = document.createElement("div");
    progressBar.className = "progress-bar";
    button.appendChild(progressBar);
    const updateTime = () => {
      if (!isCurrent() || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
      const elapsed = audio.currentTime;
      button.dataset.elapsed = formatTime(elapsed);
      button.dataset.remaining = `-${formatTime(Math.max(0, audio.duration - elapsed))}`;
      progressBar.style.width = `${Math.min(100, elapsed / audio.duration * 100)}%`;
    };
    audio.addEventListener("loadedmetadata", updateTime);
    audio.addEventListener("timeupdate", updateTime);
    audio.addEventListener("ended", stop, { once: true });
    audio.addEventListener("error", async () => {
      if (!isCurrent()) return;
      stop();
      console.error("Impossible de lire le sampler :", url);
      await showInfo("Impossible de lire le sampler.");
    }, { once: true });
    await startNormalizedMedia(audio, isCurrent, { onDecline: stop });
  } catch (error) {
    if (!isCurrent()) return;
    stop();
    console.error("Impossible de lire le sampler :", error);
    await showInfo(`Impossible de lire le sampler.\n${error.message}`);
  }
}
