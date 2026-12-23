"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { refreshHistory, unavailable, useHistory, type Item } from "@/lib/history";
import { GOOGLE_CLIENT_ID, autoSave, connectDrive, driveConnected, driveMinutesLeft, disconnectDrive, loadGoogle, onDriveChange, saveToDrive, setAutoSave } from "@/lib/google";
import { KIE_KEEP_DAYS } from "@/lib/history";
import { ask, tell } from "@/components/Dialog";
import { kieBlob } from "@/lib/kieFile";
import { makeThumb } from "@/components/Controls";
import { codeOf, playableHtml, readable } from "@/lib/apps";

// Has a file to download or save: a result Kie still keeps, or something made from text (a game, a script, an answer).
export const hasFile = (i: Item) => i.state === "success" && (i.kind === "text" ? !!i.text : !!i.url && !unavailable(i));

// The result as a named file (used by Download and by Google Drive).
export async function itemFile(i: Item): Promise<{ blob: Blob; name: string }> {
  const app = i.app?.id;
  const [ext, made, type] = i.kind !== "text" ? [i.url!.match(/\.(\w{3,4})(\?|$)/)?.[1] ?? (i.kind === "video" ? "mp4" : i.kind === "audio" ? "mp3" : "png")]
    : app === "playable" ? ["html", playableHtml(i.text), "text/html"]
    : app === "roblox-studio" ? ["lua", codeOf(i.text), "text/plain"]
    : ["txt", readable(i.text), "text/plain"];
  const when = new Date(i.createdAt).toISOString().slice(0, 19).replace(/:/g, "-");
  return { blob: made == null ? await kieBlob(i.url!) : new Blob([made], { type }), name: `higgsview-${app ?? i.modelId}-${when}-${i.id.slice(0, 4)}.${ext}` };
}

// Saves one result to the user's Google Drive and records the link (+ a small still for when Kie deletes the file).
export async function saveItemToDrive(item: Item) {
  const { blob, name } = await itemFile(item);
  const saved = await saveToDrive(blob, name);
  const thumb = item.kind === "video" || item.kind === "image" ? await makeThumb(blob) : undefined;
  const r = await fetch("/api/export", { method: "POST", body: JSON.stringify({ id: item.id, link: saved.link, folder: saved.folder, folderName: saved.folderName, thumb }) });
  if (!r.ok) throw new Error("It's in your Drive, but Higgsview couldn't remember that. Check your connection.");
  await refreshHistory();
}

// Asked right after the user approves a generation (studio, Cinema, apps, Regenerate). Skipped when auto-save is on
// and Drive is connected. Yes = connect Google (the click still counts as a user action, so Google's popup isn't
// blocked) and switch auto-save on, so the result goes to Drive when it finishes. No = it stays on Kie, with a note.
export async function askDriveSave(kind: string) {
  if (kind === "text" || !GOOGLE_CLIENT_ID) return;
  const a = autoSave();
  if (a.on && driveConnected()) return;
  const yes = await ask({
    title: a.on ? "Reconnect Google Drive?" : "Save to Google Drive when it's done?",
    message: a.on
      ? "Your Google Drive connection has lapsed (Google asks again about every hour). Reconnect so this result is saved to your Drive automatically when it finishes."
      : "Higgsview can put this result in your Google Drive automatically when it finishes, so you keep it for good. This turns on auto-save for new results (you can switch it off in Profile).",
    confirm: "▲ Yes, save to Drive", cancel: "No, keep it on Kie",
  });
  const keep = `It will be kept on Kie.ai for about ${KIE_KEEP_DAYS} days. Download it or save it to Google Drive before then: the card shows how many days are left.`;
  if (!yes) return tell(`Kept on Kie.ai for about ${KIE_KEEP_DAYS} days`, keep);
  try {
    await connectDrive();
    if (!a.on) setAutoSave(true);
  } catch (e) {
    await tell("Google Drive didn't connect", `${(e as Error).message}. ${keep}`);
  }
}

// Re-render on connect / disconnect / setting changes, and every 30 s so an expiring connection shows up.
const subscribe = (cb: () => void) => {
  const off = onDriveChange(cb);
  const t = setInterval(cb, 30_000);
  return () => { off(); clearInterval(t); };
};
export function useDrive() {
  const connected = useSyncExternalStore(subscribe, driveConnected, () => false);
  const minutes = useSyncExternalStore(subscribe, driveMinutesLeft, () => 0);
  const auto = useSyncExternalStore(subscribe, () => JSON.stringify(autoSave()), () => "{}");
  const queued = useSyncExternalStore(subscribe, () => sweep, () => undefined);
  return { connected, minutes, sweep: queued, auto: JSON.parse(auto) as { on?: boolean; since?: number } };
}

// "Save everything to Drive" (History page): the ids still to send. The queue below works through them.
let sweep: string[] | undefined;
const setSweep = (ids?: string[]) => { sweep = ids; dispatchEvent(new Event("hv_drive")); };
const tried = new Set<string>(); // sent or failed since this page loaded: never uploaded twice by the queue
const canSave = (i: Item) => hasFile(i) && !i.driveLink;

// Mounted once (root layout), so it keeps going while the user moves around the site. Sends results to Drive one at
// a time: everything in the sweep, and new results while auto-save is on. Google's Drive permission lasts about an
// hour; when it lapses, results wait until the user presses Reconnect.
export function DriveAutoSave() {
  const items = useHistory();
  const { connected, auto, sweep } = useDrive();
  const busy = useRef(false);
  useEffect(() => {
    if (!connected || busy.current) return;
    // Oldest first: Kie deletes those soonest.
    const next = items.findLast((i) => canSave(i) && !tried.has(i.id) && (sweep?.includes(i.id) || (auto.on && i.kind !== "text" && i.createdAt >= (auto.since ?? 0))));
    if (!next) return;
    busy.current = true;
    saveItemToDrive(next)
      .then(() => tried.add(next.id), () => { if (driveConnected()) tried.add(next.id); }) // a lapsed connection isn't a failure: retry after Reconnect
      .finally(() => { busy.current = false; refreshHistory(); });
  }, [items, connected, auto.on, auto.since, sweep]);
  return null;
}

const DRIVE_BLUE = "rounded-xl px-3 py-2 text-sm font-semibold text-white [background-image:radial-gradient(39.71%_136.54%_at_51.64%_117.31%,#22D3EE_0%,#1f3f99_100%)] hover:brightness-110 disabled:opacity-60";

// History page: sends everything that is still available to Google Drive. Pressing it again skips what is already there.
export function SaveAllToDrive() {
  const items = useHistory();
  const { connected, sweep } = useDrive();
  useEffect(() => { loadGoogle().catch(() => {}); }, []); // loaded before the click, so Google's popup isn't blocked
  if (!GOOGLE_CLIENT_ID || !items.length) return null;
  const open = items.filter(canSave);
  const left = open.filter((i) => sweep?.includes(i.id) && !tried.has(i.id)).length;
  const failed = open.filter((i) => sweep?.includes(i.id) && tried.has(i.id)).length;
  const connect = async () => {
    try { await connectDrive(); return true; } catch (e) { await tell("Google Drive didn't connect", (e as Error).message); return false; }
  };
  async function start() {
    const n = open.length;
    if (!(await ask({ title: `Save ${n} ${n === 1 ? "result" : "results"} to Google Drive?`, message: "Everything in your History that isn't in your Drive yet is copied there, one by one. It's free. You can keep using Higgsview, just leave it open until it's done.", confirm: "▲ Save everything" }))) return;
    if (!(await connect())) return;
    open.forEach((i) => tried.delete(i.id));
    setSweep(open.map((i) => i.id));
  }
  if (left)
    return (
      <span className="flex items-center gap-2" role="status">
        {connected
          ? <span className="text-sm text-fg/90">▲ Saving {sweep!.length - left + 1} of {sweep!.length} to Drive…</span>
          : <button onClick={connect} className={DRIVE_BLUE}>▲ Reconnect Drive to finish ({left} left)</button>}
        <button onClick={() => setSweep()} className="rounded-xl bg-chip px-3 py-2 text-sm hover:text-fg">Stop</button>
      </span>
    );
  return (
    <span className="flex items-center gap-2">
      {failed > 0 && <span role="alert" className="text-sm text-red-300">{failed} couldn&apos;t be saved</span>}
      <button onClick={start} disabled={!open.length} className={DRIVE_BLUE}>{open.length ? `▲ ${failed ? "Try again" : "Save everything to Google Drive"} (${open.length})` : "✓ Everything is in Google Drive"}</button>
    </span>
  );
}

// Profile: connection status, connect/reconnect, and the auto-save switch.
export function DriveConnection() {
  const { connected, minutes, auto } = useDrive();
  const [err, setErr] = useState("");
  const connect = () => connectDrive(true).then(() => setErr(""), (e) => setErr(e.message));
  const disconnect = () => disconnectDrive().then(() => setErr(""));
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-white/[.04] p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`size-2.5 rounded-full ${connected ? "bg-lime" : "bg-amber-400"}`} />
        <span className="font-semibold">{connected ? "Connected" : "Not connected"}</span>
        <span className="text-xs text-muted">{connected ? `Google's permission lasts about ${minutes} more min` : "Connect, then pick the Drive folder your files go to (Google asks again about every hour)."}</span>
        {connected ? (
          <button onClick={disconnect} className="ml-auto rounded-xl bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-500">✕ Disconnect</button>
        ) : (
          <button onClick={connect} className="ml-auto rounded-xl px-3 py-1.5 text-sm font-semibold text-white [background-image:radial-gradient(39.71%_136.54%_at_51.64%_117.31%,#22D3EE_0%,#1f3f99_100%)] hover:brightness-110">▲ Reconnect</button>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!auto.on} className="accent-lime"
          onChange={(e) => { setAutoSave(e.target.checked); if (e.target.checked && !connected) connect(); }} />
        Save every new result to Google Drive automatically
      </label>
      <p className="text-xs text-muted">While Higgsview is open and connected, finished videos, images and audio go to your Drive folder on their own. If the connection lapses (Google asks about every hour), press Reconnect here; anything that finished meanwhile is then saved, and results waiting to be saved show how long Kie keeps them.</p>
      {err && <p role="alert" className="text-xs text-red-300">{err}</p>}
    </div>
  );
}
