"use client";
import { ask, askToPay, tell } from "@/components/Dialog";
import { useEffect, useState } from "react";
import { lastFrame, uploadFile } from "@/components/Controls";
import { connectDrive, loadGoogle, savedFolder } from "@/lib/google";
import { askDriveSave, hasFile, itemFile, saveItemToDrive, useDrive } from "@/components/DriveSync";
import { msLeft, refreshHistory, removeItem, unavailable, type Item } from "@/lib/history";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { appById, appCost, codeOf, playableHtml, readable, stepsOf } from "@/lib/apps";
import { byId, estimateUsd } from "@/lib/models";

type Act = ((i: Item) => void) | undefined;
// Split videos: when a part finishes, grab its last frame and start the next part with it (once per tab;
// the server makes sure only one tab wins).
const continued = new Set<string>();
async function continuePart(i: Item) {
  let frame = "";
  try { frame = await uploadFile(await lastFrame(i.url!)); } catch {} // no frame: the next part still runs, just without it
  await fetch("/api/generate", { method: "POST", body: JSON.stringify({ continueFrom: i.id, frame }) });
  await refreshHistory();
}

export default function Feed({ items, kind, onContinue, onExtend }: { items: Item[]; kind: "video" | "image" | "audio"; onContinue?: Act; onExtend?: Act }) {
  useEffect(() => {
    for (const i of items) if (i.next && i.state === "success" && i.url && !continued.has(i.id)) { continued.add(i.id); continuePart(i); }
  }, [items]);
  const [viewing, setViewing] = useState<Item>();
  if (!items.length) return <HowItWorks kind={kind} />;
  return (
    <>
    {viewing && <Viewer item={viewing} onClose={() => setViewing(undefined)} />}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      {items.map((i) => (
        <figure key={i.id} className="flex flex-col overflow-hidden rounded-xl bg-panel">
          <div className="relative grid aspect-video place-items-center overflow-hidden bg-black">
            {i.state === "success" && i.app?.id === "playable" ? (
              <button onClick={() => setViewing(i)} className="absolute inset-0 grid place-items-center [background-image:url(/thumbs/playable.jpg)] bg-cover bg-center">
                <span className="rounded-xl bg-lime px-5 py-3 font-bold text-black shadow-lg">▶ Play the game</span>
              </button>
            ) : i.state === "success" && i.app?.id === "roblox-studio" ? (
              // The script itself never shows: it goes to Roblox Studio through the clipboard.
              <div className="absolute inset-0 grid place-items-center [background-image:linear-gradient(#0006,#0009),url(/thumbs/roblox-studio.jpg)] bg-cover bg-center">
                <span className="flex flex-col items-center gap-2 px-4 text-center">
                  <CopyButton text={codeOf(i.text)} label="⧉ Copy the game script" className="rounded-xl bg-lime px-5 py-3 font-bold text-black shadow-lg" />
                  <span className="text-xs font-semibold text-white">In Roblox Studio: ServerScriptService → + → Script, paste, press Play</span>
                </span>
              </div>
            ) : i.state === "success" && i.kind === "text" ? (
              <div className="absolute inset-0 overflow-y-auto p-3 text-left text-[13px] leading-relaxed whitespace-pre-wrap text-fg/90">{readable(i.text) || "(no answer)"}</div>
            ) : i.state === "success" && i.url && !unavailable(i) ? (
              i.kind === "audio" ? <audio src={i.url} controls className="w-11/12" onError={() => markIfGone(i)} />
              : (
                <button onClick={() => setViewing(i)} aria-label="Open full view" className="group absolute inset-0 cursor-zoom-in">
                  {i.kind === "video"
                    ? <video src={`${i.url}#t=0.1`} muted playsInline preload="metadata" className="size-full object-contain" onError={() => markIfGone(i)}
                        onMouseEnter={(e) => e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} />
                    : <RetryImg src={i.url} alt={i.prompt} onFail={() => markIfGone(i)} />}
                  <span className="absolute right-2 bottom-2 rounded-md bg-black/60 px-2 py-1 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                    {i.kind === "video" ? "▶ Play" : "⤢ View"}
                  </span>
                </button>
              )
            ) : i.state === "success" && i.driveLink ? (
              <a href={i.driveLink} target="_blank" rel="noreferrer" title="Open in Google Drive" className="group absolute inset-0 grid place-items-center">
                {i.thumb
                  ? <img src={i.thumb} alt={i.prompt} className="size-full object-contain opacity-90 group-hover:opacity-100" />
                  : <span className="text-sm text-muted">▲ Saved in your Google Drive</span>}
                <span className="absolute right-2 bottom-2 rounded-md bg-black/70 px-2 py-1 text-[11px] font-semibold text-white">▲ In Drive{i.kind === "video" ? " · play there" : ""}</span>
              </a>
            ) : i.state === "pending" ? (
              <div className="flex flex-col items-center gap-2 text-sm text-muted">
                <span className="size-8 animate-spin rounded-full border-2 border-line border-t-lime" />
                Generating…{i.app && appById(i.app.id) && stepsOf(appById(i.app.id)!, i.app.input).length > 1 && ` step ${i.app.step + 1} of ${stepsOf(appById(i.app.id)!, i.app.input).length}`}
                {i.next && <span className="px-4 text-center text-xs">{i.next.label.replace("/", " of ")} starts after this one, using its last frame so faces match. Keep Higgsview open.</span>}
              </div>
            ) : (
              <p className="p-4 text-center text-sm text-red-300">{i.error}</p>
            )}
          </div>
          <figcaption className="flex flex-1 flex-col gap-2 p-3 text-xs">
            <div className="flex flex-wrap items-start justify-end gap-2">
              <p className="line-clamp-2 min-w-[45%] flex-1 text-fg/80" title={i.prompt}>{i.prompt}</p>
              {i.kind === "text" && i.text && !["playable", "roblox-studio"].includes(i.app?.id ?? "") ? <CopyButton text={readable(i.text)} title="Copy text" /> : <CopyButton text={i.prompt} title="Copy prompt" />}
              <EditButton item={i} />
              {(i.params || i.app) && <RegenButton item={i} />}
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2 text-muted">
              <span className="rounded bg-chip px-1.5 py-0.5">{i.modelName}</span>
              {i.usd != null && <span className="rounded bg-chip px-1.5 py-0.5">${i.usd.toFixed(2)}</span>}
              <span>{new Date(i.createdAt).toLocaleString()}</span>
              <Expiry i={i} />
              <span className="ml-auto flex flex-wrap justify-end gap-1">
                {onContinue && i.lastFrame && <button onClick={() => onContinue(i)} title="Start a new clip from this clip's last frame" className="rounded bg-chip px-2 py-1 hover:text-fg">Continue →</button>}
                {onExtend && i.state === "success" && i.modelId.startsWith("grok") && <button onClick={() => onExtend(i)} title="Add 6-10s to this video" className="rounded bg-chip px-2 py-1 hover:text-fg">Extend +</button>}
                {i.group && i.group === i.id && (!i.app || appById(appById(i.app.id)?.fanoutApp ?? "scene-shot")?.out === "video") && <Link href={`/join?group=${i.group}`} className="rounded-md bg-lime px-2 py-1 font-semibold text-black hover:brightness-110">⧉ Join scenes</Link>}
                {i.group && i.group !== i.id && i.kind === "video" && (/ · Part \d/.test(i.modelName)
                  ? <Link href={`/join?group=${i.group}`} className="rounded-md bg-lime px-2 py-1 font-semibold text-black hover:brightness-110">⧉ Join both parts into one video</Link>
                  : <Link href={`/join?group=${i.group}`} className="rounded bg-chip px-2 py-1 hover:text-fg">⧉ Join</Link>)}
                {i.kind === "video" && i.url && !unavailable(i) && <Link href={`/brand?id=${i.id}`} title="Put your exact brand name, tagline or logo on this video (always spelled right)" className="rounded-md bg-chip px-2 py-1 font-semibold hover:text-fg">✎ Add text</Link>}
                {hasFile(i) && <DownloadButton item={i} />}
                {hasFile(i) && (i.kind !== "text" || i.app?.id === "playable") && <button onClick={() => setViewing(i)} title="Open the file here, full size" className={`${ACTION} ${GREEN}`}>⤢ Open file</button>}
                {(hasFile(i) || i.driveLink) && <DriveButton item={i} />}
                <button onClick={async () => (await ask({ title: "Delete from History?", message: "It disappears from your History. Its cost still counts on the Spending page.", confirm: "Delete", tone: "danger" })) && removeItem(i.id)} aria-label="Delete" className="rounded bg-chip px-2 py-1 hover:text-red-300">✕</button>
              </span>
            </div>
          </figcaption>
        </figure>
      ))}
    </div>
    </>
  );
}

// Full view of a result at its real shape (the History cards crop previews so every card is the same size).
function Viewer({ item, onClose }: { item: Item; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/85 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-full max-w-full flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
        {item.app?.id === "playable"
          // sandbox without allow-same-origin: the AI-written game can't touch Higgsview, its storage or the Kie key
          ? <iframe srcDoc={playableHtml(item.text)} sandbox="allow-scripts" title={item.prompt} className="h-[78vh] w-[92vw] max-w-3xl rounded-xl bg-black" />
          : item.kind === "video"
          ? <video src={item.url} controls autoPlay loop playsInline className="max-h-[82vh] max-w-[92vw] rounded-xl bg-black" />
          : item.kind === "audio"
          ? <audio src={item.url} controls autoPlay className="w-[92vw] max-w-xl" />
          : <img src={item.url} alt={item.prompt} className="max-h-[82vh] max-w-[92vw] rounded-xl object-contain" />}
        <div className="flex max-w-[92vw] items-center gap-3 text-sm">
          <p className="line-clamp-2 text-fg/80">{item.prompt}</p>
          <button onClick={onClose} className="shrink-0 rounded-xl bg-chip px-4 py-2 font-semibold hover:bg-line">Close</button>
        </div>
      </div>
    </div>
  );
}

function HowItWorks({ kind }: { kind: "video" | "image" | "audio" }) {
  const steps = kind === "audio"
    ? [["Pick a tool", "Voiceover, music or sound effects"], ["Describe it", "Type the words, or describe the sound or song"], ["Get audio", "Play, download or export to Drive"]]
    : kind === "video"
    ? [["Add images", "Add images (your logo, product, people) — or just write a prompt"], ["Choose preset", "Pick a camera move or commercial look"], ["Get video", "Click generate to create your final video"]]
    : [["Describe", "Write what you want to see"], ["Add reference", "Optionally upload a product or style image"], ["Get image", "Click generate"]];
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 py-10">
      <h1 className="text-4xl font-black tracking-tight uppercase md:text-5xl">Make {kind}s in one click</h1>
      <p className="text-muted">Every top model in one workspace — pick a cheap model for drafts, a premium one for the final cut.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {steps.map(([t, d], n) => (
          <div key={t} className="rounded-2xl bg-panel p-5">
            <span className="text-sm font-bold text-lime">0{n + 1}</span>
            <h3 className="mt-6 font-black uppercase">{t}</h3>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// One color per place: Download = pink, the file itself = green, Google Drive = blue.
const GREEN = "text-white [background-image:radial-gradient(39.71%_136.54%_at_51.64%_117.31%,#4ADE80_0%,#15803D_100%)]";
const PINK = "text-white [background-image:radial-gradient(39.71%_136.54%_at_51.64%_117.31%,#F920D1_0%,#ED1572_100%)]";
const BLUE = "text-white [background-image:radial-gradient(39.71%_136.54%_at_51.64%_117.31%,#22D3EE_0%,#1f3f99_100%)]"; // dark blue with a cyan glow (matches PINK)
const GOLD = "bg-[linear-gradient(180deg,#F6A43C_0%,#D97A1E_100%)] text-black"; // orange-gold: Regenerate costs money
const ACTION = "rounded-md px-2 py-1 font-semibold transition hover:brightness-110 disabled:opacity-60";

function CopyButton({ text, title, label = "⧉ Copy", className = "shrink-0 rounded bg-chip px-2 py-1 hover:text-fg" }: { text: string; title?: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button title={title} aria-label={title} className={className}
      onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? "✓ Copied" : label}
    </button>
  );
}

// Opens the page a result was made on with everything filled in again (prompt, model, pictures, style), ready to tweak.
function editUrl(i: Item) {
  if (i.app) return appById(i.app.id) && `/apps/${i.app.id}?`;
  const mode = byId(i.modelId)?.mode;
  if (!mode || mode === "tool") return;
  if (/Shot on .+ lens at /.test(i.prompt)) return "/cinema?";
  return mode === "image" || mode === "audio" ? `/${mode}?` : `/video?tab=${mode === "extend" ? "create" : mode}&`;
}
function EditButton({ item }: { item: Item }) {
  const router = useRouter();
  const url = editUrl(item);
  // `n` makes every click start over, also when this result is already open.
  return url ? <button onClick={() => router.push(`${url}edit=${item.id}&n=${Date.now()}`)} title="Open this again with the same prompt, pictures and settings, so you can change something first" className={`shrink-0 ${ACTION} bg-fg text-black`}>✎ Edit &amp; retry</button> : null;
}

// Runs the exact same generation again (same model/app, settings and inputs).
// What running it again will cost: the real charge from last time if there was one, else the estimate.
function regenCost(item: Item) {
  if (item.usd) return item.usd;
  const app = item.app && appById(item.app.id);
  if (app) return appCost(app, item.app!.input);
  const m = byId(item.modelId);
  const p = item.params;
  return m && p ? estimateUsd(m, p.duration > 0 ? p.duration : 10, p.resolution, p.audio) : 0;
}

function RegenButton({ item }: { item: Item }) {
  const [busy, setBusy] = useState(false);
  const cost = regenCost(item);
  async function regen() {
    // Regenerating is a new paid job: always say what it costs and ask first (free jobs skip the question).
    if (cost > 0 && !(await askToPay(cost, "Regenerating this"))) return;
    await askDriveSave(item.kind);
    setBusy(true);
    const body = item.app ? { appId: item.app.id, input: item.app.input } : { modelId: item.modelId, params: item.params };
    const d = await fetch("/api/generate", { method: "POST", body: JSON.stringify(body) }).then((r) => r.json()).catch((e) => ({ error: String(e) }));
    setBusy(false);
    if (d.error) await tell("Couldn't regenerate", d.error);
    else await refreshHistory();
  }
  return (
    <button onClick={regen} disabled={busy} title={`Generate again with the same prompt and settings (≈$${cost.toFixed(2)}, asks before charging)`}
      className={`shrink-0 ${ACTION} ${GOLD}`}>
      {busy ? "…" : `↻ Regenerate${cost > 0 ? ` · $${cost.toFixed(2)}` : ""}`}
    </button>
  );
}

// Saves the file itself (Kie's file host allows cross-origin fetches); falls back to opening it.
function DownloadButton({ item }: { item: Item }) {
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const { blob, name } = await itemFile(item);
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch {
      window.open(item.url, "_blank");
    } finally {
      setBusy(false);
    }
  }
  return <button onClick={save} disabled={busy} className={`${ACTION} ${PINK}`}>{busy ? "Saving…" : "↓ Download"}</button>;
}

// Free providers render on request and can time out the first load; remount to retry.
function RetryImg({ src, alt, onFail }: { src: string; alt: string; onFail: () => void }) {
  const [tries, setTries] = useState(0);
  return <img key={tries} src={src} alt={alt} className="size-full object-contain"
    onError={() => { onFail(); if (tries < 5) setTimeout(() => setTries(tries + 1), 4000); }} />;
}

// A Kie result that won't load: ask Kie's file host directly. If the file is really gone, the item leaves History.
const checkedGone = new Set<string>();
async function markIfGone(i: Item) {
  if (checkedGone.has(i.id) || msLeft(i) === Infinity) return; // only Kie-hosted files, once per page load
  checkedGone.add(i.id);
  const r = await fetch(i.url!, { method: "HEAD", cache: "no-store" }).catch(() => undefined);
  if (r && [403, 404, 410].includes(r.status)) {
    await fetch(`/api/history?id=${i.id}&gone=1`, { method: "DELETE" });
    await refreshHistory();
  }
}

// Countdown until Kie deletes the file (~14 days). Hidden once it's saved to Google Drive.
function Expiry({ i }: { i: Item }) {
  const { connected, auto } = useDrive();
  const ms = msLeft(i);
  // Hidden when it's already in Drive, or auto-save is on and connected (it's about to be saved).
  if (ms === Infinity || i.driveLink || i.state !== "success" || (auto.on && connected && i.createdAt >= (auto.since ?? 0))) return null;
  const h = ms / 36e5;
  const label = h >= 48 ? `${Math.floor(h / 24)} days left` : h >= 1 ? `${Math.floor(h)}h left` : "< 1h left";
  return <span title="Kie.ai deletes results after about 14 days. Download it or save it to Google Drive to keep it." className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300">⏳ {label}</span>;
}

function DriveButton({ item }: { item: Item }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [err, setErr] = useState("");
  useEffect(() => { loadGoogle().catch(() => {}); }, []); // loaded before the click, so Google's popup isn't blocked
  if (item.driveLink)
    return (
      <span className="flex gap-1">
        <a href={item.driveLink} target="_blank" rel="noreferrer" title="Open the saved file in Google Drive" className={`${ACTION} ${BLUE}`}>▲ Open in Drive</a>
        {item.driveFolder && <a href={item.driveFolder.link} target="_blank" rel="noreferrer" title={`Saved in ${item.driveFolder.name}: open the folder`} className={`${ACTION} ${BLUE}`}>📁</a>}
      </span>
    );
  async function exportIt() {
    setState("busy");
    try {
      await connectDrive(); // first, while the click still counts (Google blocks the popup later)
      await saveItemToDrive(item);
    } catch (e) {
      setErr((e as Error).message);
      setState("error");
      await tell("Couldn't save to Google Drive", (e as Error).message);
    }
  }
  return (
    <button onClick={exportIt} disabled={state === "busy"} title={err || `Save to your Google Drive → ${savedFolder()?.name ?? "My Drive › Higgsview"} (you choose the folder when you connect Google Drive)`}
      className={`${ACTION} ${state === "error" ? "bg-red-500/20 text-red-300" : BLUE}`}>
      {state === "busy" ? "Saving…" : state === "error" ? "Retry Drive" : "▲ Save to Drive"}
    </button>
  );
}
