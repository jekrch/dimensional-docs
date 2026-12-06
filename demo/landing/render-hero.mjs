// Renders the landing page's hero animation.
//
// The animation lives in hero.dc.html, the Design canvas artboard it was drawn
// in (a pixel-art scene: a robot fills a whiteboard, a desk lamp dims the room
// and spotlights one box at a time). That file is the source to rework; this
// script runs its Component class in headless Chromium with a stand-in for the
// canvas runtime, steps it one frame at a time and writes:
//
//   hero.webm        one 25.4 s loop at 30 fps, VP9, the 320×180 scene at 4× with hard pixel edges
//   hero-still.png   one frame at 4×: the video's poster, and the picture for reduced motion
//
// A video rather than an animated WebP or GIF: the scene changes a few pixels
// all over every frame, which image formats store as near-whole frames (a
// lossless WebP of the loop is over 8 MB). The page plays it muted and looped,
// like an image.
//
//   node demo/landing/render-hero.mjs
//
// Needs Playwright's Chromium. ffmpeg comes from $FFMPEG, then PATH, then the
// copy Playwright installs beside its browsers (`bunx playwright install ffmpeg`).

import { execFileSync, spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname;
const FPS = 30;
const LOOP = 25.4; // the scene's own loop length (Component.LOOP)
const STILL_AT = 18.6; // seconds into the loop: the lamp on Rollout's "why" box, its header lit
const SCALE = 4;
const W = 320;
const H = 180;

function ffmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return "ffmpeg";
  } catch {}
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), ".cache", "ms-playwright");
  const dirs = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith("ffmpeg-")).sort().reverse() : [];
  for (const d of dirs) {
    const bin = join(cache, d, process.platform === "darwin" ? "ffmpeg-mac" : process.platform === "win32" ? "ffmpeg-win64.exe" : "ffmpeg-linux");
    if (existsSync(bin)) return bin;
  }
  throw new Error("No ffmpeg: set FFMPEG, put one on PATH, or run `bunx playwright install ffmpeg`.");
}

const source = readFileSync(join(here, "hero.dc.html"), "utf8");
const m = /<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/.exec(source);
if (!m) throw new Error("hero.dc.html: no x-dc script block");

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(`<!doctype html><canvas id="ddcanvas" width="${W}" height="${H}"></canvas>`);
await page.evaluate(
  ({ src, seed, scale }) => {
    // The same particles every render.
    let a = seed;
    Math.random = () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    // Frames are stepped by hand below, not by the browser.
    window.requestAnimationFrame = () => 0;
    class DCLogic {
      constructor(props) {
        this.props = props || {};
        this.state = {};
      }
      setState(o) {
        Object.assign(this.state, o);
      }
    }
    const Component = new Function("DCLogic", `${src}\nreturn Component;`)(DCLogic);
    const hero = new Component({});
    hero.canvas = document.getElementById("ddcanvas");
    hero.boot();
    window.hero = hero;
    // The frame at full size, for the still.
    const big = document.createElement("canvas");
    big.width = hero.canvas.width * scale;
    big.height = hero.canvas.height * scale;
    const g = big.getContext("2d");
    g.imageSmoothingEnabled = false;
    window.bigFrame = (type) => {
      g.drawImage(hero.canvas, 0, 0, big.width, big.height);
      return big.toDataURL(type, 1);
    };
  },
  { src: m[1], seed: 20261206, scale: SCALE },
);

const dt = 1 / FPS;
const total = Math.round(LOOP * FPS);
const still = Math.round(STILL_AT * FPS);
// One loop to settle, so the captured loop starts where the last one ends.
await page.evaluate(
  ({ n, dt }) => {
    for (let i = 0; i < n; i++) window.hero.update(dt, false);
  },
  { n: total, dt },
);

const enc = spawn(
  ffmpeg(),
  [
    ...["-hide_banner", "-loglevel", "error", "-y"],
    // Frames come in already at 4× as top-quality JPEG: the one image format Playwright's
    // ffmpeg reads. Each scene pixel is a 4×4 block, so 4:2:0 colour never straddles two.
    ...["-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "pipe:0"],
    ...["-vf", "format=yuv420p"],
    ...["-c:v", "libvpx-vp9", "-crf", "30", "-b:v", "0", "-deadline", "good", "-cpu-used", "2", "-row-mt", "1", "-g", String(total), "-an"],
    join(here, "hero.webm"),
  ],
  { stdio: ["pipe", "inherit", "inherit"] },
);
const encoded = new Promise((resolve, reject) => enc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)))));

for (let i = 0; i < total; i++) {
  const { frame, big } = await page.evaluate(
    ({ dt, keep }) => {
      window.hero.update(dt, false);
      window.hero.render();
      return { frame: window.bigFrame("image/jpeg"), big: keep ? window.bigFrame("image/png") : null };
    },
    { dt, keep: i === still },
  );
  if (big) writeFileSync(join(here, "hero-still.png"), Buffer.from(big.split(",")[1], "base64"));
  if (!enc.stdin.write(Buffer.from(frame.split(",")[1], "base64"))) await new Promise((r) => enc.stdin.once("drain", r));
}
enc.stdin.end();
await encoded;
await browser.close();
console.log(`${total} frames, ${(total / FPS).toFixed(2)} s → hero.webm, hero-still.png`);
