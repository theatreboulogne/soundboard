"use strict";



const DEFAULT_PAGES = [
  { id: "piece", label: "🎭 Pièce" },
  { id: "atelier", label: "🔨 Atelier" },
];

const MAX_PAGES = 12;
const MAX_SOUND_BUTTONS = 26;

const PAGE_LABEL_MAX_LENGTH = 30;

const STORAGE_KEYS = {
    pages: "soundboardPages",
    pageMeta: "soundboardPageMeta",
    legacyConfig: "soundboardConfig",
    customSounds: "customSounds",
    samplerNames: "samplerNames",
    theme: "soundboardTheme",
    showMode: "soundboardShowMode",
    audioOutput: "soundboardAudioOutput",
    fadeDuration: "soundboardFadeDuration",
    simultaneousPlayback: "soundboardSimultaneousPlayback",
  };

const THEMES = {
    violet: { accent: "#b57edc", accentHover: "#800080", background: "#1e1e1e", panel: "#2b2b2b", panelSoft: "#333333", textMuted: "#cccccc" },
    blue: { accent: "#3fa7f3", accentHover: "#176da8", background: "#17212b", panel: "#23313f", panelSoft: "#2d3f50", textMuted: "#d2dde7" },
    green: { accent: "#32c86a", accentHover: "#1f914b", background: "#142019", panel: "#203128", panelSoft: "#2b4034", textMuted: "#d1e0d6" },
    orange: { accent: "#ef9838", accentHover: "#ad6420", background: "#231c16", panel: "#332921", panelSoft: "#46372b", textMuted: "#e6ddd4" },
    gold: { accent: "#d9ad42", accentHover: "#9d7419", background: "#211e16", panel: "#322d22", panelSoft: "#453e2d", textMuted: "#e7e0cf" },
    cyan: { accent: "#36c8c8", accentHover: "#238b8b", background: "#152122", panel: "#203233", panelSoft: "#2d4142", textMuted: "#d2e4e4" },
    dark: { accent: "#5a6273", accentHover: "#3f4655", background: "#0e0e10", panel: "#19191c", panelSoft: "#26262b", textMuted: "#b8bcc4" },
    light: { accent: "#e6cf7a", accentHover: "#cdb255", background: "#f6f2e4", panel: "#fffdf6", panelSoft: "#ebe4cc", textMuted: "#5c5438", text: "#2b2716", onAccent: "#2b2716" },
  };

const AUDIO_EXTENSIONS = [".mp3", ".wav", ".ogg", ".m4a"];

const ALLOWED_EXTENSIONS = [...AUDIO_EXTENSIONS, ".mp4"];

const CUSTOM_SOUND_IDS = ["btnCustom1", "btnCustom2", "btnCustom3","btnCustom4","btnCustom5"];
const SAMPLER_DEFAULT_NAMES = {
  btnPreset1: "Sonnerie",
  btnPreset2: "Tonnerre",
  btnCustom1: "Sampler 1",
  btnCustom2: "Sampler 2",
  btnCustom3: "Sampler 3",
  btnCustom4: "Sampler 4",
  btnCustom5: "Sampler 5",
};
const SAMPLER_IDS = Object.keys(SAMPLER_DEFAULT_NAMES);

const grid = document.getElementById("grid");

const buttons = [];

const pageMeta = loadPageMeta();

const pages = loadPages();

let currentPage = pageMeta.some((page) => page.id === pages.currentPage)
    ? pages.currentPage
    : pageMeta[0].id;

let sounds = pages[currentPage];

let customSounds = loadCustomSounds();

let samplerNames = loadSamplerNames();

const activeSounds = new Map();
const activeSamplers = new Map();
let activeClipPreview = false;

let showMode = false;

const missingPaths = new Set();

let missingCheckId = 0;
