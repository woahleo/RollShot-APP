import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { LETTERS, NUTS, VIEWBOX } from "@/components/Logo";

export const OG_SIZE = { width: 1200, height: 630 };

const OBSIDIAN = "#07090c";
const PANEL = "#161b22";
const INK = "#eaf1f6";
const MUTED = "#8f9ba7";
const ICE = "#a6ddf8";
const RED = "#e3241b";

/** A signed-out client: link previews only ever show what anyone can see. */
export function publicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
}

async function fonts() {
  const dir = join(process.cwd(), "src/assets/fonts");
  const [regular, bold, display] = await Promise.all(["Archivo-400.ttf", "Archivo-700.ttf", "ArchivoExpanded-900Italic.ttf"].map((f) => readFile(join(dir, f))));
  return [
    { name: "Archivo", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Archivo", data: bold, weight: 700 as const, style: "normal" as const },
    { name: "Archivo Display", data: display, weight: 900 as const, style: "italic" as const },
  ];
}

const DISPLAY = { fontFamily: "Archivo Display", fontStyle: "italic", fontWeight: 900, textTransform: "uppercase" } as const;

/** The wordmark, with its wheels. */
function Wordmark({ height }: { height: number }) {
  const [, , w, h] = VIEWBOX.split(" ").map(Number);
  return (
    <svg width={Math.round((height * w) / h)} height={height} viewBox={VIEWBOX}>
      <path fill="#ffffff" d={LETTERS} />
      <path fill={RED} d={NUTS} />
    </svg>
  );
}

/** When there's no photo: the first letter as a door number on an ice blue square. */
function Monogram({ letter }: { letter: string }) {
  return (
    <div style={{ display: "flex", width: 400, height: 400, alignItems: "center", justifyContent: "center", background: ICE, color: OBSIDIAN, fontSize: 250, lineHeight: 1, ...DISPLAY }}>
      {letter}
    </div>
  );
}

/** The Rollshot card itself: the wordmark and one line. */
function BrandCard() {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 80px" }}>
      <Wordmark height={110} />
      <div style={{ display: "flex", fontSize: 66, lineHeight: 1, marginTop: 56, color: ICE, ...DISPLAY }}>Get your car shot</div>
      <div style={{ display: "flex", fontSize: 30, color: MUTED, marginTop: 22 }}>Car photo and video creators across the US</div>
    </div>
  );
}

/** A person's photo, square-cornered. */
function PhotoFrame({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={430} height={430} alt="" style={{ width: 430, height: 430, objectFit: "cover", background: PANEL }} />;
}

/**
 * Load a public image for the card as a data URL. The card renderer reads PNG and JPEG reliably,
 * and uploads here are usually WebP, so anything else is turned into a JPEG first.
 * Returns null when there's nothing usable, so the card falls back to the first letter.
 */
export async function loadPhoto(url: string | null | undefined) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    let buf = Buffer.from(await res.arrayBuffer());
    let type = res.headers.get("content-type") ?? "";
    if (!/^image\/(png|jpeg)$/.test(type)) {
      const sharp = (await import("sharp")).default;
      buf = await sharp(buf).rotate().resize(740, 740, { fit: "cover" }).jpeg({ quality: 85 }).toBuffer();
      type = "image/jpeg";
    }
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * The link preview card. With no title it is the Rollshot card itself;
 * with one it is a shoot or a creator, still clearly from Rollshot.
 */
export async function ogCard(opts: { eyebrow?: string; title?: string; lines?: string[]; photo?: string | null } = {}) {
  const brand = !opts.title;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: OBSIDIAN, fontFamily: "Archivo", color: INK }}>
        <div style={{ height: 8, width: "100%", display: "flex", background: ICE }} />
        {brand ? (
          <BrandCard />
        ) : (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 70px" }}>
            <div style={{ display: "flex", flexDirection: "column", maxWidth: 620 }}>
              <div style={{ display: "flex", alignItems: "center", fontSize: 26 }}>
                <Wordmark height={30} />
                {opts.eyebrow && <span style={{ color: MUTED, marginLeft: 18 }}>{opts.eyebrow}</span>}
              </div>
              <div style={{ display: "flex", fontSize: (opts.title ?? "").length > 22 ? 56 : (opts.title ?? "").length > 12 ? 70 : 88, lineHeight: 0.96, marginTop: 30, ...DISPLAY }}>
                {opts.title}
              </div>
              {(opts.lines ?? []).map((l, i) => (
                <div key={i} style={{ display: "flex", fontSize: 31, color: i === 0 ? INK : MUTED, lineHeight: 1.3, marginTop: i === 0 ? 26 : 6 }}>
                  {l}
                </div>
              ))}
            </div>
            {opts.photo ? <PhotoFrame src={opts.photo} /> : <Monogram letter={/^[a-z]/i.test((opts.title ?? "").trim()) ? (opts.title ?? "").trim()[0].toUpperCase() : "R"} />}
          </div>
        )}
      </div>
    ),
    { ...OG_SIZE, fonts: await fonts() },
  );
}
