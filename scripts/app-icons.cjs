// Draws every icon and the iPhone splash from the SVGs in brand/.
// Needs Playwright (npx playwright install chromium). Run from the repo root: node scripts/app-icons.cjs
// The favicon is the 48 px wheel saved as .ico (any image tool does this).
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const OBSIDIAN = "#07090c", ICE = "#a6ddf8";
const svg = (f) => "data:image/svg+xml;base64," + readFileSync("brand/" + f).toString("base64");
const ice = (f) => "data:image/svg+xml;base64," + Buffer.from(readFileSync("brand/" + f, "utf8").replace(/#ffffff/g, ICE)).toString("base64");
const page = (bg, img, pct) => `<body style="margin:0;height:100vh;display:grid;place-items:center;background:${bg}"><img src="${img}" style="width:${pct}%">`;

(async () => {
  const b = await chromium.launch();
  const shot = async (out, size, html, transparent = false) => {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(html);
    await p.screenshot({ path: out, omitBackground: transparent });
    await p.close();
  };
  const icon = page(OBSIDIAN, svg("icon.svg"), 100);
  await shot("public/apple-touch-icon.png", 180, icon);
  await shot("public/icon-192.png", 192, icon);
  await shot("public/icon-512.png", 512, icon);
  await shot("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", 1024, icon);
  // Maskable: Android may crop to a circle, so the lockup sits inside the middle 80%.
  await shot("public/icon-maskable-512.png", 512, page(OBSIDIAN, svg("icon.svg"), 80));
  // Notification badge: the wheel alone, on nothing.
  await shot("public/badge-96.png", 96, page("transparent", svg("mark-white.svg"), 84), true);
  await shot("brand/favicon-48.png", 48, page(OBSIDIAN, ice("mark-white.svg"), 78));
  const splash = page(OBSIDIAN, ice("lockup-stacked-white.svg"), 24);
  for (const f of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) await shot("ios/App/App/Assets.xcassets/Splash.imageset/" + f, 2732, splash);
  await b.close();
})();
