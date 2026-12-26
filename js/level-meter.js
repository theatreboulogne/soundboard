"use strict";

const METER_MIN_DB = -40;
const METER_RED_FROM = 0.8;
const METER_NEEDLE_SMOOTHING = 0.18;
const METER_PEAK_DECAY = 0.98;

const meter = {
  context: null,
  mixer: null,
  master: null,
  channels: [],
};

function ensureMeterContext() {
  if (meter.context) return meter.context;

  meter.context = new AudioContext();
  meter.mixer = meter.context.createGain();
  meter.mixer.channelCount = 2;
  meter.mixer.channelCountMode = "explicit";
  meter.mixer.channelInterpretation = "speakers";

  const compressor = meter.context.createDynamicsCompressor();
  compressor.threshold.value = -3;
  compressor.knee.value = 0;
  compressor.ratio.value = 20;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.15;
  meter.mixer.connect(compressor);
  meter.master = meter.context.createGain();
  meter.master.gain.value = 1;
  compressor.connect(meter.master);
  meter.master.connect(meter.context.destination);

  const splitter = meter.context.createChannelSplitter(2);
  meter.master.connect(splitter);

    meter.channels = [0, 1].map((channel) => {
    const analyser = meter.context.createAnalyser();
    analyser.fftSize = 1024;
    splitter.connect(analyser, channel);
    return {
      analyser,
      samples: new Float32Array(analyser.fftSize),
      needle: 0,
      peak: 0,
    };
  });

  return meter.context;
}

function channelLevel(channel) {
  channel.analyser.getFloatTimeDomainData(channel.samples);

  let sum = 0;
  for (const value of channel.samples) sum += value * value;
  const rms = Math.sqrt(sum / channel.samples.length);
  const db = 20 * Math.log10(rms || 1e-6);

  return Math.min(1, Math.max(0, (db - METER_MIN_DB) / -METER_MIN_DB));
}

function interpolateColor(color1, color2, factor) {
  // Interpole entre deux couleurs RGB en fonction d'un facteur (0-1)
  const r1 = parseInt(color1.slice(1, 3), 16);
  const g1 = parseInt(color1.slice(3, 5), 16);
  const b1 = parseInt(color1.slice(5, 7), 16);
  
  const r2 = parseInt(color2.slice(1, 3), 16);
  const g2 = parseInt(color2.slice(3, 5), 16);
  const b2 = parseInt(color2.slice(5, 7), 16);
  
  const r = Math.round(r1 + (r2 - r1) * factor);
  const g = Math.round(g1 + (g2 - g1) * factor);
  const b = Math.round(b1 + (b2 - b1) * factor);
  
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function drawVerticalMeter(context, x, width, height, label, level, peak) {
  const barWidth = 24;
  const barHeight = height - 30;
  const barX = x + (width - barWidth) / 2;
  const barY = 15;

  // Fond de la barre (gradient sombre)
  const bgGradient = context.createLinearGradient(barX, barY, barX, barY + barHeight);
  bgGradient.addColorStop(0, "#1a1a1a");
  bgGradient.addColorStop(1, "#0d0d0d");
  context.fillStyle = bgGradient;
  context.fillRect(barX, barY, barWidth, barHeight);

  // Bordure de la barre
  context.strokeStyle = "#444";
  context.lineWidth = 1;
  context.strokeRect(barX, barY, barWidth, barHeight);

  // Remplissage de la barre (de bas en haut)
  const fillHeight = barHeight * level;
  const fillY = barY + barHeight - fillHeight;

  // Gradient vertical pour la barre avec changement progressif vers le rouge
  const fillGradient = context.createLinearGradient(barX, barY + barHeight, barX, barY);
  
  // Couleurs de base
  const greenColor = "#27ae60";
  const yellowColor = "#f1c40f";
  const orangeColor = "#e67e22";
  const redColor = "#c0392b";
  
  if (level < 0.5) {
    // Niveau faible : vert vers jaune
    const factor = level / 0.5;
    fillGradient.addColorStop(0, greenColor);
    fillGradient.addColorStop(1, interpolateColor(greenColor, yellowColor, factor));
  } else if (level < 0.7) {
    // Niveau moyen : jaune vers orange
    const factor = (level - 0.5) / 0.2;
    fillGradient.addColorStop(0, greenColor);
    fillGradient.addColorStop(0.6, yellowColor);
    fillGradient.addColorStop(1, interpolateColor(yellowColor, orangeColor, factor));
  } else if (level < 0.85) {
    // Niveau élevé : orange vers rouge
    const factor = (level - 0.7) / 0.15;
    fillGradient.addColorStop(0, greenColor);
    fillGradient.addColorStop(0.4, yellowColor);
    fillGradient.addColorStop(0.7, orangeColor);
    fillGradient.addColorStop(1, interpolateColor(orangeColor, redColor, factor));
  } else {
    // Niveau très élevé : rouge intense
    fillGradient.addColorStop(0, greenColor);
    fillGradient.addColorStop(0.3, yellowColor);
    fillGradient.addColorStop(0.6, orangeColor);
    fillGradient.addColorStop(0.8, redColor);
    fillGradient.addColorStop(1, "#ff0000"); // Rouge vif pour les pics
  }

    context.fillStyle = fillGradient;
  context.fillRect(barX + 2, fillY, barWidth - 4, fillHeight);

  // Effet de lueur rouge quand le niveau est très élevé (pic)
  if (level >= 0.85) {
    context.shadowBlur = 15;
    context.shadowColor = "#ff0000";
    context.fillStyle = "rgba(255, 0, 0, 0.3)";
    context.fillRect(barX + 2, fillY, barWidth - 4, fillHeight);
    context.shadowBlur = 0;
  }

  // Effet de brillance (reflet)
  const shineGradient = context.createLinearGradient(barX, barY, barX + barWidth / 2, barY);
  shineGradient.addColorStop(0, "rgba(255, 255, 255, 0.3)");
  shineGradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = shineGradient;
  context.fillRect(barX + 2, fillY, (barWidth - 4) / 2, fillHeight);

  // Marqueur de peak (pointe de niveau)
  if (peak > 0.01) {
    const peakY = barY + barHeight - (barHeight * peak);
    context.fillStyle = "#fff";
    context.fillRect(barX, peakY - 1, barWidth, 2);
  }

  // Graduations en dB
  context.fillStyle = "#888";
  context.font = "9px Arial";
  context.textAlign = "right";
  const dbMarks = [0, -6, -12, -20, -30, -40];
  dbMarks.forEach((db) => {
    const y = barY + barHeight - (barHeight * ((db - METER_MIN_DB) / -METER_MIN_DB));
    if (y >= barY && y <= barY + barHeight) {
      context.fillText(`${db}`, barX - 3, y + 3);
      // Petite ligne de graduation
      context.strokeStyle = "#555";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(barX - 1, y);
      context.lineTo(barX + 1, y);
      context.stroke();
    }
  });

  // Label (L ou R) en bas
  context.fillStyle = "#fff";
  context.font = "bold 12px Arial";
  context.textAlign = "center";
  context.fillText(label, x + width / 2, height - 5);
}

function drawMeter(canvas) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  const meterWidth = width / 2;

  context.clearRect(0, 0, width, height);

  ["L", "R"].forEach((label, index) => {
    const channel = meter.channels[index];
    if (channel) {
      const level = channelLevel(channel);
      channel.needle += (level - channel.needle) * METER_NEEDLE_SMOOTHING;
      
      // Mise à jour du peak avec décroissance
      if (level > channel.peak) {
        channel.peak = level;
      } else {
        channel.peak *= METER_PEAK_DECAY;
      }
    }
    
    drawVerticalMeter(
      context,
      index * meterWidth,
      meterWidth,
      height,
      label,
      channel ? channel.needle : 0,
      channel ? channel.peak : 0
    );
  });
}

function setupLevelMeter() {
  const canvas = document.getElementById("levelMeter");
  if (!canvas) return;

  const loop = () => {
    drawMeter(canvas);
    window.requestAnimationFrame(loop);
  };

  loop();
}
