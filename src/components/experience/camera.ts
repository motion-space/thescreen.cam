/**
 * Camera overlay with background removal.
 *
 * Every video frame was segmented offline with the
 * client's pipeline (ScreenCamCameraBackgroundRemoval/CameraBackgroundFilter:
 * VNGeneratePersonSegmentationRequest, accurate quality, mask feathered by
 * 1.1 px, blended over transparency). Turning removal on plays the client's
 * "Sticker Forge" dissolve (BackgroundRemovalDissolveEffect.swift): every
 * removed background pixel becomes a particle that drifts up and away.
 */
import { CameraMaskGL } from "./camera-gl";
import { squircle, recordRenderCost } from "./kit";
import { SPRINGS, springStep } from "./spring";

/**
 * The camera lane holds two clips split at `split`: the first keeps the
 * camera's own background, the second carries `remove` / `sticker`. As in
 * the client, removal belongs to a clip, so playback crossing into the second
 * clip is what takes the background away. `changedAt` records live toggles.
 */
export type CameraSettings = {
  show: boolean;
  remove: boolean;
  sticker: boolean;
  size: number;
  changedAt: number;
  split: number;
  /** Earlier cuts in the lane; the camera alternates right → left → right at each. */
  cuts: number[];
};

/** Clip boundaries in order (side 0 = bottom-right, 1 = bottom-left). */
export function cameraClips(cam: CameraSettings, duration: number) {
  const starts = [0, ...cam.cuts, cam.split];
  return starts.map((start, i) => ({
    start,
    end: i + 1 < starts.length ? starts[i + 1] : duration,
    side: i < starts.length - 1 ? i % 2 : 0,
    removes: i === starts.length - 1,
  }));
}

/** Horizontal side at `time`: adjacent clips hand over with a spring. */
function sideAt(cam: CameraSettings, time: number) {
  const clips = cameraClips(cam, Number.POSITIVE_INFINITY);
  let index = 0;
  clips.forEach((c, i) => {
    if (time >= c.start) index = i;
  });
  const clip = clips[index];
  const prev = clips[index - 1];
  if (!prev) return clip.side;
  // the move between clips rides the client's effect spring
  return prev.side + (clip.side - prev.side) * springStep(SPRINGS.effect, time - clip.start);
}

/** CameraOverlayFrameEvaluator.automaticScale (auto scale on, strength 60). */
export function cameraAutoScale(zoomScale: number) {
  const delta = Math.max(0, zoomScale - 1);
  return Math.max(0.42, Math.min(1, 1 / (1 + delta * 0.6)));
}

const SRC = "/feature-media/camera-portrait.webp";
const CUT = "/feature-media/camera-portrait-cutout.webp";

let original: HTMLImageElement | HTMLCanvasElement | null = null;
let cutout: HTMLImageElement | HTMLCanvasElement | null = null;
let stickerCanvas: HTMLCanvasElement | null = null;

function load(src: string, done: (img: HTMLImageElement) => void) {
  const img = new Image();
  img.decoding = "async";
  img.onload = () => done(img);
  img.src = src;
}

if (typeof window !== "undefined") {
  load(SRC, (img) => {
    if (!original) {
      original = img;
      window.dispatchEvent(new Event("xp-camera-frame-ready"));
    }
  });
  load(CUT, (img) => {
    if (!cutout) {
      cutout = img;
      window.dispatchEvent(new Event("xp-camera-frame-ready"));
    }
  });
}

/** One video stores color and alpha side by side, so they cannot drift apart. */
let video: HTMLVideoElement | null = null;
let packedFrame: HTMLCanvasElement | null = null;
let colorFrame: HTMLCanvasElement | null = null;
let transparentFrame: HTMLCanvasElement | null = null;
let decodedFrame = -1;
let maskRenderer: CameraMaskGL | null | undefined;
let dissolveKey = "";
let playbackVisible = true;
let scrollControlled = false;
let requestedTime = 0;

/** Switch clocks when entering or leaving the scroll-driven feature chapters. */
export function setCameraScrollControlled(controlled: boolean) {
  if (scrollControlled === controlled) return;
  scrollControlled = controlled;
  if (video) {
    video.autoplay = !controlled;
    if (controlled && !video.paused) video.pause();
  }
}

/** Seek the portrait to the same deterministic clock as the editor preview. */
export function setCameraPlaybackTime(time: number) {
  requestedTime = time;
  if (!scrollControlled || !video || video.seeking || !Number.isFinite(video.duration) || video.duration <= 0) return;
  const wrapped = ((time % video.duration) + video.duration) % video.duration;
  const target = Math.min(video.duration - 1 / 24, Math.floor(wrapped * 24 + 1e-6) / 24);
  if (Math.abs(video.currentTime - target) >= 1 / 48) video.currentTime = Math.max(0, target);
}

/** Only explicit volume interaction unmutes the otherwise silent autoplay preview. */
export function setCameraVolume(volume: number) {
  if (!video) return;
  video.volume = Math.max(0, Math.min(1, volume));
  video.muted = volume === 0;
}

export function setCameraPlaybackVisible(visible: boolean) {
  playbackVisible = visible;
  if (!video) return;
  if (!scrollControlled && visible && !document.hidden) { if (video.paused) void video.play().catch(() => {}); }
  else if (!video.paused) video.pause();
}

export function startCameraPlayback(scrub = false) {
  scrollControlled = scrub;
  requestedTime = 0;
  dissolveKey = ""; particles = null; renderedDissolveElapsed = Number.NaN; dissolveWarmed = false;
  const media = document.createElement("video");
  media.src = "/feature-media/camera-portrait-loop.mp4";
  media.muted = true;
  media.loop = true;
  media.autoplay = !scrub;
  media.playsInline = true;
  media.preload = "auto";
  media.setAttribute("aria-hidden", "true");
  media.dataset.cameraLoop = "true";
  media.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;";
  document.body.appendChild(media);
  video = media;
  decodedFrame = -1;
  const play = () => { if (!scrollControlled && playbackVisible && !document.hidden && media.paused) void media.play().catch(() => {}); };
  let warmedVideo = false, videoWarmup = 0, videoWarmupTimer = 0;
  const ready = () => {
    if (!warmedVideo && media.readyState >= 2 && !media.seeking && typeof requestIdleCallback === "function") {
      warmedVideo = true;
      // Defer particle geometry & JIT warmup past initial cold-start Hero load,
      // and split across idle slices so no single slice blocks input.
      videoWarmupTimer = window.setTimeout(() => {
        videoWarmupTimer = 0;
        videoWarmup = requestIdleCallback(() => {
          if (video !== media || dissolveKey) return;
          updateVideoFrame();
          if (!original) return;
          const scale = Math.min(1, MAX_DIM / Math.max(original.width, original.height));
          particleGeometry(Math.max(1, Math.round(original.width * scale)), Math.max(1, Math.round(original.height * scale)));
          videoWarmup = requestIdleCallback(() => {
            if (video !== media || dissolveKey) return;
            particles = null;
            renderedDissolveElapsed = Number.NaN;
            dissolveWarmed = false;
            prepareDissolve();
          });
        });
      }, 1600);
    }
    window.dispatchEvent(new Event("xp-camera-frame-ready"));
  };
  const metadata = () => setCameraPlaybackTime(requestedTime);
  media.addEventListener("loadedmetadata", metadata);
  media.addEventListener("loadeddata", ready);
  media.addEventListener("seeked", ready);
  play();
  document.addEventListener("pointerdown", play);
  return () => {
    document.removeEventListener("pointerdown", play);
    media.removeEventListener("loadedmetadata", metadata);
    media.removeEventListener("loadeddata", ready);
    if (videoWarmupTimer) window.clearTimeout(videoWarmupTimer);
    if (videoWarmup) cancelIdleCallback(videoWarmup);
    media.removeEventListener("seeked", ready);
    media.pause();
    media.removeAttribute("src");
    media.load();
    media.remove();
    for (const entry of bubbleShadows.values()) entry.canvas.width = entry.canvas.height = 1;
    bubbleShadows.clear();
    if(shadowSprite)shadowSprite.width=shadowSprite.height=1;shadowSprite=null;shadowKey="";shadowSource=null;shadowPad=0;shadowW=0;shadowH=0;
    if (rgbaScratch) rgbaScratch.width = rgbaScratch.height = 1; rgbaScratch = null; rgbaCtx = null;
    if (video === media) { if (dissolveWarmup) cancelIdleCallback(dissolveWarmup); dissolveWarmed = false; geometry = null; particles = null; renderedDissolveElapsed = Number.NaN; video = null; scrollControlled = false; maskRenderer?.dispose(); maskRenderer = undefined; }
  };
}

function updateVideoFrame() {
  if (!video || video.readyState < 2 || video.seeking) return;
  const frame = Math.floor(video.currentTime * 24 + 1e-4);
  if (decodedFrame === frame) return;
  const width = video.videoWidth / 2;
  const height = video.videoHeight;
  if (!width || !height) return;
  colorFrame ??= document.createElement("canvas");
  if (colorFrame.width !== width || colorFrame.height !== height) { colorFrame.width = width; colorFrame.height = height; }
  const color = colorFrame.getContext("2d");
  if (!color) return;
  color.drawImage(video, 0, 0, width, height, 0, 0, width, height);
  if (maskRenderer === undefined) {
    try { maskRenderer = new CameraMaskGL(); } catch { maskRenderer = null; }
  }
  if (maskRenderer) {
    cutout = maskRenderer.render(video);
    original = colorFrame;
    stickerCanvas = null;
    decodedFrame = frame;
    return;
  }
  // CPU fallback only for browsers that cannot create a WebGL context.
  packedFrame ??= document.createElement("canvas");
  transparentFrame ??= document.createElement("canvas");
  if (packedFrame.width !== width * 2 || packedFrame.height !== height) {
    packedFrame.width = width * 2; packedFrame.height = height;
    transparentFrame.width = width; transparentFrame.height = height;
  }
  const packed = packedFrame.getContext("2d", { willReadFrequently: true });
  const transparent = transparentFrame.getContext("2d");
  if (!packed || !color || !transparent) return;
  packed.drawImage(video, 0, 0);
  const pixels = packed.getImageData(0, 0, width * 2, height).data;
  const result = transparent.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const input = (y * width * 2 + x) * 4;
      const output = (y * width + x) * 4;
      result.data[output] = pixels[input];
      result.data[output + 1] = pixels[input + 1];
      result.data[output + 2] = pixels[input + 2];
      // Remove tiny H.264 residuals in fully transparent/opaque regions.
      result.data[output + 3] = Math.max(0, Math.min(255, (pixels[input + width * 4] - 4) * 255 / 247));
    }
  }
  transparent.putImageData(result, 0, 0);
  original = colorFrame;
  cutout = transparentFrame;
  stickerCanvas = null;
  decodedFrame = frame;
}

/* ---------- Sticker Forge dissolve (port) ---------- */

const SETTINGS = {
  particleSize: 2.5,
  spread: 0.7,
  speedMin: 0.25,
  speedMax: 2.35,
  chaos: 0.9,
  durationMin: 300,
  durationMax: 1640,
  swayAmplitude: 29,
  swaySpeed: 1.6,
  shrinkDelay: 0,
  shrinkDuration: 50,
};
const LAUNCH_WINDOW = 1000;
const BASE_DIRECTION = -Math.PI * 0.22;
const MAX_DIM = 256;

/** Deterministic port of the client's pixelNoise (Math.imul hash). */
function pixelNoise(x: number, y: number, seed: number) {
  let v = Math.imul((x + seed * 1013) >>> 0, 374761393) >>> 0;
  const w = Math.imul((y + seed * 1619) >>> 0, 668265263) >>> 0;
  v = Math.imul((v ^ w) >>> 0, 1274126177) >>> 0;
  v = (v ^ (v >>> 16)) >>> 0;
  return v / 4294967295;
}

const LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

type Particles = {
  count: number;
  sx: Float32Array;
  sy: Float32Array;
  rgb: Uint32Array;
  alpha: Uint8Array;
  phases: Float32Array;
  lifetimes: Float32Array;
  swayA: Float32Array;
  swayF: Float32Array;
  launch: Float64Array;
  moveDuration: Float64Array;
  cosDir: Float64Array;
  sinDir: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
};

let particles: Particles | null = null;
let renderedDissolveElapsed = Number.NaN;
let dissolveW = 0;
let dissolveH = 0;
let canvasW = 0;
let canvasH = 0;
let marginX = 0;
let marginY = 0;
let dissolveCanvas: HTMLCanvasElement | null = null;
let dissolvePixels: ImageData | null = null;
let dissolvePixels32: Uint32Array | null = null;
let dissolveWarmup = 0;
let dissolveWarmed = false;
let rgbaScratch: HTMLCanvasElement | null = null;
let rgbaCtx: CanvasRenderingContext2D | null = null;

function rgbaOf(img: HTMLImageElement | HTMLCanvasElement, w: number, h: number) {
  rgbaScratch ??= document.createElement("canvas");
  if (rgbaScratch.width !== w || rgbaScratch.height !== h) {
    rgbaScratch.width = w;
    rgbaScratch.height = h;
  }
  rgbaCtx ??= rgbaScratch.getContext("2d", { willReadFrequently: true });
  const g = rgbaCtx;
  if (!g) return null;
  g.clearRect?.(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}

type ParticleGeometry = Omit<Particles, "count" | "rgb" | "alpha">;
let geometry: { w: number; h: number; values: ParticleGeometry; pool: Particles } | null = null;

/** Noise and trajectories depend only on pixel coordinates, not the video frame. */
function particleGeometry(w: number, h: number) {
  if (geometry?.w === w && geometry.h === h) return geometry;
  const count = w * h;
  const p: ParticleGeometry = {
    sx: new Float32Array(count), sy: new Float32Array(count),
    phases: new Float32Array(count),
    lifetimes: new Float32Array(count),
    swayA: new Float32Array(count),
    swayF: new Float32Array(count),
    launch: new Float64Array(count),
    moveDuration: new Float64Array(count),
    cosDir: new Float64Array(count),
    sinDir: new Float64Array(count),
    vx: new Float64Array(count),
    vy: new Float64Array(count),
  };
  const pool: Particles = {
    count: 0,
    sx: new Float32Array(count),
    sy: new Float32Array(count),
    rgb: new Uint32Array(count),
    alpha: new Uint8Array(count),
    phases: new Float32Array(count),
    lifetimes: new Float32Array(count),
    swayA: new Float32Array(count),
    swayF: new Float32Array(count),
    launch: new Float64Array(count),
    moveDuration: new Float64Array(count),
    cosDir: new Float64Array(count),
    sinDir: new Float64Array(count),
    vx: new Float64Array(count),
    vy: new Float64Array(count),
  };
  const maxX = Math.max(1, w - 1);
  const baseSx = Math.round(w * 0.45);
  const baseSy = Math.round(h * 0.55);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = y * w + x;
    p.sx[n] = baseSx + x;
    p.sy[n] = baseSy + y;
    const delay = Math.fround((x / maxX) * 0.18 + pixelNoise(x, y, 1) * 0.22);
    const travel = Math.fround(125 + pixelNoise(x, y, 2) * 225);
    const dirN = Math.fround(pixelNoise(x, y, 3) - 0.5);
    p.phases[n] = pixelNoise(x, y, 4) * Math.PI * 2;
    const speed = Math.fround(SETTINGS.speedMin + pixelNoise(x, y, 5) * (SETTINGS.speedMax - SETTINGS.speedMin));
    const life = Math.fround(SETTINGS.durationMin + pixelNoise(x, y, 6) * (SETTINGS.durationMax - SETTINGS.durationMin));
    p.lifetimes[n] = life;
    p.swayA[n] = 0.65 + pixelNoise(x, y, 7) * 0.7;
    p.swayF[n] = 0.72 + pixelNoise(x, y, 8) * 0.68;
    // Retain double precision and the original Float32 inputs so trajectories
    // stay identical; these terms depend on the particle, never on elapsed time.
    const launch = Math.min(delay * LAUNCH_WINDOW, life * 0.35);
    p.launch[n] = launch;
    p.moveDuration[n] = Math.max(1, life - launch);
    const dir = BASE_DIRECTION + dirN * 1.1 * SETTINGS.chaos;
    const cosD = Math.cos(dir);
    const sinD = Math.sin(dir);
    p.cosDir[n] = cosD;
    p.sinDir[n] = sinD;
    p.vx[n] = cosD * travel * SETTINGS.spread * speed;
    p.vy[n] = (sinD * travel - 18) * SETTINGS.spread * speed;
  }
  geometry = { w, h, values: p, pool };
  return geometry;
}

function prepareDissolve() {
  if (!original || !cutout || particles) return;
  const started = performance.now();
  const scale = Math.min(1, MAX_DIM / Math.max(original.width, original.height));
  dissolveW = Math.max(1, Math.round(original.width * scale));
  dissolveH = Math.max(1, Math.round(original.height * scale));
  marginX = Math.round(dissolveW * 0.45);
  marginY = Math.round(dissolveH * 0.55);
  canvasW = dissolveW + marginX * 2;
  canvasH = dissolveH + marginY * 2;
  const { values: geo, pool: p } = particleGeometry(dissolveW, dissolveH);
  let n = 0;

  rgbaScratch ??= document.createElement("canvas");
  rgbaCtx ??= rgbaScratch.getContext("2d", { willReadFrequently: true });
  if (rgbaCtx && typeof rgbaCtx.clearRect === "function") {
    // Pack both frames side-by-side with a 4px gutter so one GPU->CPU readback
    // fetches both RGBA buffers without bilinear bleed across the seam.
    const gap = 4;
    const strideW = dissolveW * 2 + gap;
    if (rgbaScratch.width !== strideW || rgbaScratch.height !== dissolveH) {
      rgbaScratch.width = strideW;
      rgbaScratch.height = dissolveH;
    }
    rgbaCtx.clearRect(0, 0, strideW, dissolveH);
    rgbaCtx.drawImage(original, 0, 0, dissolveW, dissolveH);
    rgbaCtx.drawImage(cutout, dissolveW + gap, 0, dissolveW, dissolveH);
    const packed = rgbaCtx.getImageData(0, 0, strideW, dissolveH).data;
    const bOffset = (dissolveW + gap) * 4;
    for (let y = 0; y < dissolveH; y += 1) {
      const rowBase = y * strideW * 4;
      const geoRow = y * dissolveW;
      for (let x = 0; x < dissolveW; x += 1) {
        const ai = rowBase + x * 4;
        const removed = packed[ai + 3] - packed[ai + bOffset + 3];
        if (removed <= 0) continue;
        const gi = geoRow + x;
        p.sx[n] = geo.sx[gi];
        p.sy[n] = geo.sy[gi];
        p.rgb[n] = LITTLE_ENDIAN
          ? ((packed[ai] | (packed[ai + 1] << 8) | (packed[ai + 2] << 16)) >>> 0)
          : (((packed[ai] << 24) | (packed[ai + 1] << 16) | (packed[ai + 2] << 8)) >>> 0);
        p.alpha[n] = removed;
        p.phases[n] = geo.phases[gi];
        p.lifetimes[n] = geo.lifetimes[gi];
        p.swayA[n] = geo.swayA[gi];
        p.swayF[n] = geo.swayF[gi];
        p.launch[n] = geo.launch[gi];
        p.moveDuration[n] = geo.moveDuration[gi];
        p.cosDir[n] = geo.cosDir[gi];
        p.sinDir[n] = geo.sinDir[gi];
        p.vx[n] = geo.vx[gi];
        p.vy[n] = geo.vy[gi];
        n += 1;
      }
    }
  } else {
    const a = rgbaOf(original, dissolveW, dissolveH);
    const b = rgbaOf(cutout, dissolveW, dissolveH);
    if (!a || !b) return;
    for (let i = 0; i < a.length; i += 4) {
      const removed = a[i + 3] - b[i + 3];
      if (removed <= 0) continue;
      const gi = i >> 2;
      p.sx[n] = geo.sx[gi];
      p.sy[n] = geo.sy[gi];
      p.rgb[n] = LITTLE_ENDIAN
        ? ((a[i] | (a[i + 1] << 8) | (a[i + 2] << 16)) >>> 0)
        : (((a[i] << 24) | (a[i + 1] << 16) | (a[i + 2] << 8)) >>> 0);
      p.alpha[n] = removed;
      p.phases[n] = geo.phases[gi];
      p.lifetimes[n] = geo.lifetimes[gi];
      p.swayA[n] = geo.swayA[gi];
      p.swayF[n] = geo.swayF[gi];
      p.launch[n] = geo.launch[gi];
      p.moveDuration[n] = geo.moveDuration[gi];
      p.cosDir[n] = geo.cosDir[gi];
      p.sinDir[n] = geo.sinDir[gi];
      p.vx[n] = geo.vx[gi];
      p.vy[n] = geo.vy[gi];
      n += 1;
    }
  }
  p.count = n;
  const count = n;
  particles = p;
  renderedDissolveElapsed = Number.NaN;
  dissolveCanvas ??= document.createElement("canvas");
  if (dissolveCanvas.width !== canvasW || dissolveCanvas.height !== canvasH) {
    dissolveCanvas.width = canvasW; dissolveCanvas.height = canvasH;
    dissolvePixels = null;
    dissolvePixels32 = null;
  }
  if (!dissolveWarmed && !dissolveKey && typeof requestIdleCallback === "function") {
    if (dissolveWarmup) cancelIdleCallback(dissolveWarmup);
    const times = [0, 400];
    const next = () => {
      dissolveWarmup = requestIdleCallback(() => {
        if (particles !== p) return;
        renderDissolve(times.shift()!);
        if (times.length) next(); else dissolveWarmed = true;
      });
    };
    next();
  }
  recordRenderCost("camera-dissolve-prepare", started, {count});
}

export const DISSOLVE_MS = SETTINGS.durationMax + 100;
const DENOM = 1 - Math.exp(-8);
const TERMINAL_DRIFT = 0.08;
const ONE_MINUS_DRIFT = 1 - TERMINAL_DRIFT;
const V_DRIFT = 12 * SETTINGS.spread;
const SWAY_FREQ_SCALE = SETTINGS.swaySpeed * Math.PI;
const SWAY_AMP = SETTINGS.swayAmplitude;
const PARTICLE_SIZE = SETTINGS.particleSize;
const SHRINK_DURATION = SETTINGS.shrinkDuration;
const SHRINK_DELAY = SETTINGS.shrinkDelay;

/** BackgroundRemovalDissolveRenderer.render(elapsedMilliseconds:) */
function renderDissolve(elapsed: number) {
  if (!particles || !dissolveCanvas) return null;
  if (elapsed === renderedDissolveElapsed && dissolvePixels) return dissolveCanvas;
  const g = dissolveCanvas.getContext("2d");
  if (!g) return null;
  const started = performance.now();
  if (!dissolvePixels) {
    dissolvePixels = g.createImageData(canvasW, canvasH);
    dissolvePixels32 = new Uint32Array(dissolvePixels.data.buffer, dissolvePixels.data.byteOffset, canvasW * canvasH);
  }
  const img = dissolvePixels;
  const out32 = dissolvePixels32!;
  out32.fill(0);
  const p = particles;
  const {
    count, sx, sy, rgb, alpha: baseAlpha, phases, lifetimes,
    swayA, swayF, launch, moveDuration, cosDir, sinDir, vx, vy,
  } = p;
  const cw = canvasW;
  const ch = canvasH;

  if (LITTLE_ENDIAN) {
    for (let k = 0; k < count; k += 1) {
      const life = lifetimes[k];
      if (elapsed >= life) continue;
      let move = (elapsed - launch[k]) / moveDuration[k];
      if (move < 0) move = 0;
      else if (move > 1) move = 1;
      let x: number;
      let y: number;
      if (move === 0) {
        x = Math.round(sx[k]);
        y = Math.round(sy[k]);
      } else {
        const travelP = ((1 - Math.exp(-8 * move * move)) / DENOM) * ONE_MINUS_DRIFT + move * move * move * TERMINAL_DRIFT;
        const env = move * 2.4 < 1 ? move * 2.4 : 1;
        const sway = Math.sin(phases[k] + travelP * SWAY_FREQ_SCALE * swayF[k]) * SWAY_AMP * swayA[k] * env;
        x = Math.round(sx[k] + vx[k] * travelP - sinDir[k] * sway);
        y = Math.round(sy[k] + vy[k] * travelP + cosDir[k] * sway + V_DRIFT * travelP);
      }
      if (x < 0 || x >= cw || y < 0 || y >= ch) continue;
      const shrinkDur = Math.min(SHRINK_DURATION, Math.max(50, life - SHRINK_DELAY - 10));
      const shrinkDelay = Math.max(SHRINK_DELAY, life - shrinkDur);
      let size = PARTICLE_SIZE;
      if (elapsed > shrinkDelay) {
        if (elapsed >= shrinkDelay + shrinkDur) continue;
        const sp = (elapsed - shrinkDelay) / shrinkDur;
        size = PARTICLE_SIZE * (1 - sp * sp * (3 - 2 * sp));
      }
      if (size <= 0.15) continue;
      const alpha = Math.round(baseAlpha[k] * (1 - move));
      if (alpha <= 0) continue;
      const color = rgb[k];
      const pix = y * cw + x;
      if (alpha > (out32[pix] >>> 24)) {
        out32[pix] = color | ((alpha > 255 ? 255 : alpha) << 24);
      }
      if (move === 0) continue;
      const shoulders = size > 1 ? Math.ceil(size - 1) : 0;
      const shoulderScale = move * 1.35 < 0.48 ? move * 1.35 : 0.48;
      for (let s = 1; s <= shoulders; s += 1) {
        let coverage = size - s;
        if (coverage <= 0) continue;
        if (coverage > 1) coverage = 1;
        const sa = Math.round(alpha * shoulderScale * coverage);
        if (sa <= 0) continue;
        const packed = color | ((sa > 255 ? 255 : sa) << 24);
        if (x - s >= 0) {
          const idx = pix - s;
          if (sa > (out32[idx] >>> 24)) out32[idx] = packed;
        }
        if (x + s < cw) {
          const idx = pix + s;
          if (sa > (out32[idx] >>> 24)) out32[idx] = packed;
        }
        if (y - s >= 0) {
          const idx = pix - s * cw;
          if (sa > (out32[idx] >>> 24)) out32[idx] = packed;
        }
        if (y + s < ch) {
          const idx = pix + s * cw;
          if (sa > (out32[idx] >>> 24)) out32[idx] = packed;
        }
      }
    }
  } else {
    for (let k = 0; k < count; k += 1) {
      const life = lifetimes[k];
      if (elapsed >= life) continue;
      const move = Math.min(1, Math.max(0, elapsed - launch[k]) / moveDuration[k]);
      const travelP = move === 0 ? 0 : ((1 - Math.exp(-8 * move * move)) / DENOM) * ONE_MINUS_DRIFT + move * move * move * TERMINAL_DRIFT;
      const env = Math.min(1, move * 2.4);
      const sway = move === 0 ? 0 : Math.sin(phases[k] + travelP * SWAY_FREQ_SCALE * swayF[k]) * SWAY_AMP * swayA[k] * env;
      const x = Math.round(sx[k] + vx[k] * travelP - sinDir[k] * sway);
      const y = Math.round(sy[k] + vy[k] * travelP + cosDir[k] * sway + V_DRIFT * travelP);
      if (x < 0 || x >= cw || y < 0 || y >= ch) continue;
      const shrinkDur = Math.min(SHRINK_DURATION, Math.max(50, life - SHRINK_DELAY - 10));
      const shrinkDelay = Math.max(SHRINK_DELAY, life - shrinkDur);
      let size = PARTICLE_SIZE;
      if (elapsed > shrinkDelay) {
        if (elapsed >= shrinkDelay + shrinkDur) continue;
        const sp = (elapsed - shrinkDelay) / shrinkDur;
        size = PARTICLE_SIZE * (1 - sp * sp * (3 - 2 * sp));
      }
      if (size <= 0.15) continue;
      const alpha = Math.round(baseAlpha[k] * (1 - move));
      if (alpha <= 0) continue;
      const color = rgb[k];
      const pix = y * cw + x;
      if (alpha > (out32[pix] & 255)) out32[pix] = color | Math.min(255, alpha);
      if (move === 0) continue;
      const shoulders = Math.ceil(Math.max(0, size - 1));
      for (let s = 1; s <= shoulders; s += 1) {
        const coverage = Math.max(0, Math.min(1, size - s));
        const sa = Math.round(alpha * Math.min(0.48, move * 1.35) * coverage);
        if (sa <= 0) continue;
        const packed = color | Math.min(255, sa);
        if (x - s >= 0 && sa > (out32[pix - s] & 255)) out32[pix - s] = packed;
        if (x + s < cw && sa > (out32[pix + s] & 255)) out32[pix + s] = packed;
        if (y - s >= 0 && sa > (out32[pix - s * cw] & 255)) out32[pix - s * cw] = packed;
        if (y + s < ch && sa > (out32[pix + s * cw] & 255)) out32[pix + s * cw] = packed;
      }
    }
  }
  g.putImageData(img, 0, 0);
  renderedDissolveElapsed = elapsed;
  recordRenderCost("camera-dissolve-render", started, {elapsed, count:p.count});
  return dissolveCanvas;
}

/* ---------- sticker effect: white outline around the cut-out ---------- */

function prepareSticker() {
  if (!cutout || stickerCanvas) return;
  const w = cutout.width;
  const h = cutout.height;
  const outline = Math.max(2, Math.round(h * 0.018));
  const c = document.createElement("canvas");
  c.width = w + outline * 2;
  c.height = h + outline * 2;
  const g = c.getContext("2d");
  if (!g) return;
  // dilate the silhouette by stamping it around a circle, then tint white
  for (let a = 0; a < 24; a += 1) {
    const t = (a / 24) * Math.PI * 2;
    g.drawImage(cutout, outline + Math.cos(t) * outline, outline + Math.sin(t) * outline);
  }
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "source-over";
  g.drawImage(cutout, outline, outline);
  stickerCanvas = c;
}

type BubbleShadowEntry = { canvas: HTMLCanvasElement; pad: number; scale: number; cw: number };
const bubbleShadows = new Map<string, BubbleShadowEntry>();
function drawBubbleShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  const cw = 320;
  const k = w / cw;
  const qk = Math.max(0.25, Math.round(k * 8) / 8);
  const ratio = Math.round((h / w) * 1000);
  const rRatio = Math.round((radius / w) * 1000);
  const key = `${ratio}:${rRatio}:${qk}`;
  let entry = bubbleShadows.get(key);
  if (entry) {
    bubbleShadows.delete(key);
    bubbleShadows.set(key, entry);
  } else {
    const scale = 3;
    const ch = cw * (h / w);
    const cr = cw * (radius / w);
    const pad = Math.ceil(64 / qk);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil((cw + pad * 2) * scale);
    canvas.height = Math.ceil((ch + pad * 2) * scale);
    const g = canvas.getContext("2d")!;
    g.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);
    squircle(g, 0, 0, cw, ch, cr);
    g.shadowColor = "rgba(0,0,0,0.35)";
    g.shadowBlur = (24 / qk) * scale;
    g.shadowOffsetY = (10 / qk) * scale;
    g.fillStyle = "#000";
    g.fill();
    entry = { canvas, pad, scale, cw };
    bubbleShadows.set(key, entry);
    while (bubbleShadows.size > 12) {
      const oldest = bubbleShadows.keys().next().value!;
      const old = bubbleShadows.get(oldest)!;
      bubbleShadows.delete(oldest);
      old.canvas.width = old.canvas.height = 1;
    }
  }
  ctx.drawImage(
    entry.canvas,
    x - entry.pad * k,
    y - entry.pad * k,
    (entry.canvas.width / entry.scale) * k,
    (entry.canvas.height / entry.scale) * k,
  );
}

let shadowSprite: HTMLCanvasElement | null = null;
let shadowKey = "";
let shadowSource: HTMLImageElement | HTMLCanvasElement | null = null;
let shadowPad = 0;
let shadowW = 0;
let shadowH = 0;

/** The portrait changes at 24fps; retain its soft shadow between decoded frames. */
function drawShadowedPortrait(ctx: CanvasRenderingContext2D, source: HTMLImageElement | HTMLCanvasElement, x: number, y: number, width: number, stickerInset: number) {
  const scale = source.width / width;
  const qScale = Math.max(0.25, Math.round(scale * 8) / 8);
  const pad = Math.ceil(54 * Math.max(3.2, qScale));
  const key = `${decodedFrame}:${qScale}:${source.width}:${source.height}`;
  shadowSprite ??= document.createElement("canvas");
  if (key !== shadowKey || shadowSource !== source) {
    const w = source.width + pad * 2;
    const h = source.height + pad * 2;
    if (shadowSprite.width < w || shadowSprite.height < h) {
      shadowSprite.width = Math.max(shadowSprite.width, w);
      shadowSprite.height = Math.max(shadowSprite.height, h);
    }
    const g = shadowSprite.getContext("2d")!;
    g.clearRect(0, 0, Math.max(shadowW, w), Math.max(shadowH, h));
    g.shadowColor = "rgba(0,0,0,0.35)";
    g.shadowBlur = 22 * qScale;
    g.shadowOffsetY = 10 * qScale;
    g.drawImage(source, pad, pad);
    shadowKey = key;
    shadowSource = source;
    shadowPad = pad;
    shadowW = w;
    shadowH = h;
  }
  ctx.shadowColor = "transparent";
  ctx.drawImage(shadowSprite, 0, 0, shadowW, shadowH, x - stickerInset - shadowPad / scale, y - stickerInset - shadowPad / scale, shadowW / scale, shadowH / scale);
}

/* ---------- overlay ---------- */

const ease = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
};

/** Draws the camera overlay in the bottom-right of `comp` (world units). */
/**
 * The camera state at timeline `time`: which clip is under the playhead, and
 * how long ago removal took effect (the clip boundary, or a live toggle
 * inside the second clip, whichever happened last).
 */
export function cameraAt(cam: CameraSettings, time: number, now: number) {
  if (time < cam.split) return { remove: false, sticker: false, since: 1e9, key: "clip-1" };
  const sinceBoundary = (time - cam.split) * 1000;
  const sinceToggle = now - cam.changedAt;
  const live = sinceToggle >= 0 && sinceToggle < sinceBoundary;
  return {
    remove: cam.remove,
    sticker: cam.sticker,
    since: live ? sinceToggle : sinceBoundary,
    key: live ? `toggle:${cam.changedAt}` : `split:${cam.split}`,
  };
}

export function drawCamera(
  ctx: CanvasRenderingContext2D,
  comp: { x: number; y: number; w: number; h: number },
  settings: CameraSettings,
  time: number,
  now: number,
  reducedMotion = false,
  zoomScale = 1,
) {
  if (!settings.show) return;
  updateVideoFrame();
  if (!original) return;
  const at = cameraAt(settings, time, now);
  const cam = { ...settings, remove: at.remove, sticker: at.sticker };
  // Stage particle extraction in the pre-split frame (before renderDissolve runs)
  // so crossing split never combines GPU readback and particle rendering in one frame.
  const upcomingSplitKey = `split:${settings.split}`;
  if (settings.remove && time >= settings.split - 0.1 && time < settings.split && dissolveKey !== upcomingSplitKey) {
    dissolveKey = upcomingSplitKey;
    particles = null;
    renderedDissolveElapsed = Number.NaN;
    prepareDissolve();
  }
  // particles are taken from the frame where removal starts
  if (cam.remove && at.since < DISSOLVE_MS && at.key !== dissolveKey) {
    dissolveKey = at.key;
    particles = null;
    renderedDissolveElapsed = Number.NaN;
    prepareDissolve();
  }
  if (cam.sticker) prepareSticker();
  const aspect = original.width / original.height;
  const baseH = comp.h * (0.26 + cam.size * 0.2);
  const baseW = baseH * aspect;
  const margin = comp.h * 0.045;
  const since = reducedMotion ? 1e9 : at.since;
  // 0 = framed bubble, 1 = background removed
  const settle = Math.max(0, Math.min(1, springStep(SPRINGS.effect, since / 1000)));
  const removed = !cutout ? 0 : cam.remove ? settle : 1 - settle;
  // position follows the camera clip (right / left), the size shrinks while
  // the screen is zoomed in, anchored on the corner the camera sits in
  const side = sideAt(settings, time);
  const bx = comp.x + comp.w - baseW - margin + (comp.x + margin - (comp.x + comp.w - baseW - margin)) * side;
  const by = comp.y + comp.h - baseH - margin * (1 - removed);
  const scale = cameraAutoScale(zoomScale);
  const ax = bx + baseW * (1 - side);
  const ay = by + baseH;
  const w = baseW * scale;
  const h = baseH * scale;
  const x = ax + (bx - ax) * scale;
  const y = ay + (by - ay) * scale;
  const radius = h * 0.2;

  // framed bubble with its own background, fading as removal takes over
  if (removed < 1) {
    ctx.save();
    ctx.globalAlpha *= 1 - removed;
    drawBubbleShadow(ctx,x,y,w,h,radius);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= cam.remove ? 1 - removed : 1;
    squircle(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.drawImage(original, x, y, w, h);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= 1 - removed;
    squircle(ctx, x, y, w, h, radius);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  if (removed > 0 && cutout) {
    ctx.save();
    ctx.globalAlpha *= removed;
    if (cam.sticker && stickerCanvas) {
      const o=(stickerCanvas.width-cutout.width)/2, k=w/cutout.width;
      drawShadowedPortrait(ctx,stickerCanvas,x,y,stickerCanvas.width*k,o*k);
    } else drawShadowedPortrait(ctx,cutout,x,y,w,0);
    ctx.restore();
  }
  // the dissolve plays once, right after removal is switched on
  if (cam.remove && since < DISSOLVE_MS && particles) {
    const canvas = renderDissolve(since);
    if (canvas) {
      const k = w / dissolveW;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, x - marginX * k, y - marginY * k, canvasW * k, canvasH * k);
      ctx.restore();
    }
  }
}
