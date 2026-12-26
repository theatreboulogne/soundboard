"use strict";

function formatClipTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
  const centiseconds = Math.floor(seconds * 100 + 1e-6);
  return `${formatTime(centiseconds / 100)}.${String(centiseconds % 100).padStart(2, "0")}`;
}

function parseClipTime(value) {
  const match = /^(\d+):([0-5]\d)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const seconds = Number(match[1]) * 60 + Number(match[2]) + Number((match[3] || "").padEnd(2, "0")) / 100;
  return Number.isFinite(seconds) ? seconds : null;
}

function drawClipWaveform(canvas, peaks, from = 0, to = 1, fitAmplitude = false) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  const count = peaks.length / 2;
  let scale = 1;
  if (fitAmplitude) {
    let peak = 0;
    for (let i = Math.floor(from * count); i < Math.min(count, Math.ceil(to * count)); i += 1) {
      peak = Math.max(peak, Math.abs(peaks[i * 2]), Math.abs(peaks[i * 2 + 1]));
    }
    if (peak > 0) scale = 1 / peak;
  }
  context.clearRect(0, 0, width, height);
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  for (let x = 0; x < width; x += 1) {
    const first = Math.min(count - 1, Math.floor((from + (to - from) * x / width) * count));
    const last = Math.min(count, Math.max(first + 1, Math.ceil((from + (to - from) * (x + 1) / width) * count)));
    let min = 0;
    let max = 0;
    for (let i = first; i < last; i += 1) {
      min = Math.min(min, peaks[i * 2]);
      max = Math.max(max, peaks[i * 2 + 1]);
    }
    min = Math.max(-1, min * scale);
    max = Math.min(1, max * scale);
    const top = (1 - max) * height / 2;
    const bottom = (1 - min) * height / 2;
    context.fillRect(x, top, 1, Math.max(1, bottom - top));
  }
}

function showClipEditor(sound) {
  return new Promise((resolve) => {
    const url = makeFileUrl(sound.path);
    const overlay = document.getElementById("clipDialog");
    const previewButton = document.getElementById("clipPreview");
    const speedButton = document.getElementById("clipSpeed");
    const position = document.getElementById("clipPosition");
    const waveform = document.getElementById("clipWaveform");
    const waveformStatus = document.getElementById("clipWaveformStatus");
    const viewport = document.getElementById("clipWaveformViewport");
    const waveformWrap = document.getElementById("clipWaveformWrap");
    const zoom = document.getElementById("clipZoom");
    const zoomValue = document.getElementById("clipZoomValue");
    const markerZoom = document.getElementById("clipMarkerZoom");
    const markerZoomTitle = document.getElementById("clipMarkerZoomTitle");
    const markerZoomCanvas = document.getElementById("clipMarkerZoomCanvas");
    const markerZoomLine = document.getElementById("clipMarkerZoomLine");
    const markerZoomStart = document.getElementById("clipMarkerZoomStart");
    const markerZoomEnd = document.getElementById("clipMarkerZoomEnd");
    const markers = document.getElementById("clipMarkers");
    const startMarker = document.getElementById("clipStartMarker");
    const endMarker = document.getElementById("clipEndMarker");
    const positionText = document.getElementById("clipPositionText");
    const resetButton = document.getElementById("clipReset");
    const startTime = document.getElementById("clipStartTime");
    const endTime = document.getElementById("clipEndTime");
    const status = document.getElementById("clipStatus");
    const saveButton = document.getElementById("clipSave");
    const cancelButton = document.getElementById("clipCancel");
    const controls = [previewButton, speedButton, startMarker, endMarker, startTime, endTime, resetButton, saveButton];
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const preview = routeToOutput(new Audio());
    preview.preload = "metadata";
    let open = true;
    let previewRequest = 0;
    let previewActive = false;
    let start = 0;
    let end = 0;
    let duration = 0;
    let drag = null;
    let peaks = null;
    let invalidTime = false;
    const speeds = [1, 1.5, 2, 3, 4, 5];
    let speedIndex = 0;

    controls.forEach(control => { control.disabled = true; });
    markerZoom.hidden = true;
    zoom.value = "1";
    zoomValue.textContent = "×1";
    waveformWrap.style.width = "100%";
    viewport.scrollLeft = 0;
    previewButton.textContent = "Lire l’aperçu";
    speedButton.textContent = "Vitesse : ×1";
    position.style.left = "0%";
    startMarker.hidden = true;
    endMarker.hidden = true;
    positionText.textContent = "Position : --:-- / --:--";
    startTime.value = "";
    endTime.value = "";
    status.textContent = "Chargement du fichier…";
    waveformStatus.textContent = "Analyse de la forme d’onde…";
    waveform.getContext("2d").clearRect(0, 0, waveform.width, waveform.height);
    markerZoomCanvas.getContext("2d").clearRect(0, 0, markerZoomCanvas.width, markerZoomCanvas.height);

    const updateMarkerZoom = () => {
      if (!drag || !duration) return;
      const value = drag.isStart ? start : end;
      const span = Math.min(4, duration);
      const from = Math.max(0, Math.min(duration - span, value - span / 2));
      const to = from + span;
      markerZoomTitle.textContent = `${drag.isStart ? "Début" : "Fin"} : ${formatClipTime(value)} · amplitude ajustée` +
        (peaks ? "" : ` · ${waveformStatus.textContent}`);
      markerZoomStart.textContent = formatClipTime(from);
      markerZoomEnd.textContent = formatClipTime(to);
      markerZoomLine.style.left = `${(value - from) / span * 100}%`;
      if (peaks) drawClipWaveform(markerZoomCanvas, peaks, from / duration, to / duration, true);
    };
    const updatePosition = () => {
      position.style.left = `${duration ? Math.max(0, Math.min(1, preview.currentTime / duration)) * 100 : 0}%`;
      positionText.textContent = `Position : ${formatClipTime(preview.currentTime)} / ${formatClipTime(duration)}`;
    };
    const updateBounds = () => {
      startTime.value = formatClipTime(start);
      endTime.value = formatClipTime(end);
      invalidTime = false;
      startMarker.style.left = `${(start / duration) * 100}%`;
      endMarker.style.left = `${(end / duration) * 100}%`;
      startMarker.hidden = false;
      endMarker.hidden = false;
      startMarker.setAttribute("aria-valuemin", "0");
      startMarker.setAttribute("aria-valuemax", String(end));
      startMarker.setAttribute("aria-valuenow", String(start));
      startMarker.setAttribute("aria-valuetext", formatClipTime(start));
      endMarker.setAttribute("aria-valuemin", String(start));
      endMarker.setAttribute("aria-valuemax", String(duration));
      endMarker.setAttribute("aria-valuenow", String(end));
      endMarker.setAttribute("aria-valuetext", formatClipTime(end));
    };
    const setMarker = (isStart, value) => {
      if (previewActive) stopPreview();
      const bounded = Math.max(0, Math.min(duration, value));
      const rounded = bounded === duration ? duration : Math.round(bounded * 100) / 100;
      if (isStart) start = Math.min(end, rounded);
      else end = Math.max(start, rounded);
      updateBounds();
      updateMarkerZoom();
      status.textContent = "";
    };
    const stopPreview = () => {
      previewRequest += 1;
      previewActive = false;
      activeClipPreview = false;
      updateSettingsAvailability();
      preview.pause();
      boundary.cancelBoundary();
      previewButton.textContent = "Lire l’aperçu";
    };
    const boundary = setupClipBoundary(preview, () => end, () => open && previewActive, stopPreview, listeners.signal);
    const finish = (result) => {
      if (!open) return;
      open = false;
      if (drag && drag.marker.hasPointerCapture(drag.pointerId)) {
        drag.marker.releasePointerCapture(drag.pointerId);
      }
      stopPreview();
      listeners.abort();
      releaseMedia(preview);
      preview.removeAttribute("src");
      preview.load();
      overlay.classList.remove("is-open");
      resolve(result);
    };

    overlay.addEventListener("keydown", event => {
      event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        finish(null);
      }
    }, options);
    cancelButton.addEventListener("click", () => finish(null), options);
    preview.addEventListener("loadedmetadata", () => {
      if (!Number.isFinite(preview.duration) || preview.duration <= 0) {
        status.textContent = "La durée de ce fichier est indisponible.";
        return;
      }
      duration = preview.duration;
      if (sound.clip && Number.isFinite(sound.clip.start) && Number.isFinite(sound.clip.end) &&
          sound.clip.start >= 0 && sound.clip.end > sound.clip.start && sound.clip.end <= duration) {
        start = sound.clip.start;
        end = sound.clip.end;
        status.textContent = "";
      } else {
        start = 0;
        end = duration;
        status.textContent = sound.clip ? "Les anciennes bornes sont invalides ; choisissez un nouvel extrait." : "";
      }
      if (start > 0) preview.currentTime = start;
      controls.forEach(control => { control.disabled = false; });
      updatePosition();
      updateBounds();
    }, options);
    preview.addEventListener("timeupdate", updatePosition, options);
    preview.addEventListener("ended", stopPreview, options);
    preview.addEventListener("error", () => {
      stopPreview();
      controls.forEach(control => { control.disabled = true; });
      status.textContent = "Impossible de charger ce fichier pour l’aperçu.";
      console.error("Impossible de charger l’aperçu :", sound.path, preview.error);
    }, options);
    zoom.addEventListener("input", () => {
      const center = (viewport.scrollLeft + viewport.clientWidth / 2) / waveformWrap.offsetWidth;
      waveformWrap.style.width = `${Number(zoom.value) * 100}%`;
      viewport.scrollLeft = center * waveformWrap.offsetWidth - viewport.clientWidth / 2;
      zoomValue.textContent = `×${zoom.value}`;
    }, options);
    const setSpeed = index => {
      speedIndex = index;
      preview.playbackRate = speeds[speedIndex];
      speedButton.textContent = `Vitesse : ×${speeds[speedIndex]}`;
    };
    speedButton.addEventListener("click", () => {
      setSpeed((speedIndex + 1) % speeds.length);
    }, options);
    speedButton.addEventListener("contextmenu", event => {
      event.preventDefault();
      if (!speedButton.disabled && speedIndex > 0) setSpeed(speedIndex - 1);
    }, options);
    for (const [input, isStart] of [[startTime, true], [endTime, false]]) {
      input.addEventListener("change", () => {
        const newStart = startTime.value.trim() === formatClipTime(start) ? start : parseClipTime(startTime.value);
        const newEnd = endTime.value.trim() === formatClipTime(end) ? end : parseClipTime(endTime.value);
        if (newStart === null || newEnd === null || newEnd > duration || newStart >= newEnd) {
          invalidTime = true;
          status.textContent = "Saisissez un temps valide (mm:ss.cc) entre les bornes du fichier ; le début doit précéder la fin.";
          return;
        }
        if (previewActive) stopPreview();
        start = newStart;
        end = newEnd;
        updateBounds();
        status.textContent = "";
        preview.currentTime = isStart ? start : end;
        updatePosition();
      }, options);
    }
    for (const [marker, isStart] of [[startMarker, true], [endMarker, false]]) {
      marker.addEventListener("pointerdown", event => {
        if (event.button !== 0 || marker.disabled) return;
        const width = markers.getBoundingClientRect().width;
        if (width <= 0) return;
        event.preventDefault();
        marker.focus();
        drag = { marker, isStart, pointerId: event.pointerId, x: event.clientX,
          scrollLeft: viewport.scrollLeft, value: isStart ? start : end, width };
        marker.setPointerCapture(event.pointerId);
        markerZoom.hidden = false;
        updateMarkerZoom();
      }, options);
      marker.addEventListener("pointermove", event => {
        if (!drag || drag.marker !== marker || drag.pointerId !== event.pointerId) return;
        const distance = event.clientX - drag.x + viewport.scrollLeft - drag.scrollLeft;
        setMarker(drag.isStart, drag.value + distance * duration / drag.width);
      }, options);
      const finishDrag = event => {
        if (!drag || drag.marker !== marker || drag.pointerId !== event.pointerId) return;
        if (marker.hasPointerCapture(event.pointerId)) marker.releasePointerCapture(event.pointerId);
        drag = null;
        markerZoom.hidden = true;
        preview.currentTime = isStart ? start : end;
        updatePosition();
      };
      marker.addEventListener("pointerup", finishDrag, options);
      marker.addEventListener("pointercancel", finishDrag, options);
      marker.addEventListener("keydown", event => {
        let value = isStart ? start : end;
        if (event.key === "ArrowLeft" || event.key === "ArrowDown") value -= event.shiftKey ? 0.1 : 1;
        else if (event.key === "ArrowRight" || event.key === "ArrowUp") value += event.shiftKey ? 0.1 : 1;
        else if (event.key === "Home") value = 0;
        else if (event.key === "End") value = duration;
        else return;
        event.preventDefault();
        setMarker(isStart, value);
        preview.currentTime = isStart ? start : end;
        updatePosition();
      }, options);
    }
    resetButton.addEventListener("click", () => {
      if (previewActive) stopPreview();
      start = 0;
      end = duration;
      updateBounds();
      status.textContent = "";
    }, options);
    saveButton.addEventListener("click", () => {
      if (invalidTime) {
        status.textContent = "Corrigez les temps saisis avant d’enregistrer.";
        return;
      }
      if (!(start >= 0 && end <= duration && start < end)) {
        status.textContent = "Le début doit précéder la fin du fichier sélectionné.";
        return;
      }
      finish({ start, end, duration, full: start === 0 && end === duration });
    }, options);
    previewButton.addEventListener("click", async () => {
      if (previewActive) {
        stopPreview();
        return;
      }
      if (invalidTime) {
        status.textContent = "Corrigez les temps saisis avant de lire l’aperçu.";
        return;
      }
      if (start >= end) {
        status.textContent = "Le début doit précéder la fin du fichier sélectionné.";
        return;
      }
      previewActive = true;
      activeClipPreview = true;
      updateSettingsAvailability();
      const request = ++previewRequest;
      previewButton.textContent = "Arrêter l’aperçu";
      const isCurrent = () => open && previewActive && request === previewRequest;
      try {
        await startNormalizedMedia(preview, isCurrent, {
          onDecline: stopPreview,
          prepare: () => seekClipStart(preview, start, listeners.signal, isCurrent),
        });
      } catch (error) {
        if (!isCurrent()) return;
        console.error("Impossible de lire l’aperçu :", error);
        status.textContent = "Impossible de lire l’aperçu.";
        stopPreview();
      }
    }, options);

    overlay.classList.add("is-open");
    cancelButton.focus();
    preview.src = url;
    preview.load();
    analyzeMedia(preview.src).then(({ waveform: waveformPeaks }) => {
      if (!open) return;
      peaks = waveformPeaks;
      drawClipWaveform(waveform, peaks);
      updateMarkerZoom();
      waveformStatus.textContent = "";
    }).catch(error => {
      if (!open) return;
      console.error("Impossible d’afficher la forme d’onde :", error);
      waveformStatus.textContent = "Forme d’onde indisponible pour ce fichier.";
      updateMarkerZoom();
    });
  });
}
