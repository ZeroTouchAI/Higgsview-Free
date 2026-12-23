// Sanity check for the model catalog: `npm run check`
import assert from "node:assert";
import { MODELS } from "../lib/models.ts";

const ids = new Set<string>();
for (const m of MODELS) {
  if (m.output === "text") continue; // text-AI tools run server-side (lib/run.ts TOOLS), not via build()
  assert(!ids.has(m.id), `duplicate id ${m.id}`);
  ids.add(m.id);
  assert(m.name && m.aspects.length && m.resolutions.length, `${m.id}: missing options`);
  const p = { prompt: "test", duration: m.durations[0] ?? 0, aspect: m.aspects[0], resolution: m.resolutions[0], audio: true, start: "https://x/a.png", end: "https://x/b.png", video: "https://x/v.mp4", taskId: "t1" };
  const out = m.build(p);
  if ("url" in out) assert(out.url.startsWith("https://"), `${m.id}: bad url`);
  else {
    assert(out.model, `${m.id}: no kie model`);
    assert(JSON.stringify(out.input).includes("test") || m.promptOptional, `${m.id}: prompt not passed`);
  }
}
console.log(`ok — ${MODELS.length} models`);

// Every App step must resolve to a real model and produce a valid request.
import { APPS, appStep, stepsOf } from "../lib/apps.ts";
const appIds = new Set<string>();
for (const app of APPS) {
  assert(!appIds.has(app.id), `duplicate app ${app.id}`);
  appIds.add(app.id);
  const input = { start: "https://x/a.png", end: "https://x/b.png", product: "https://x/p.png", video: "https://x/v.mp4", audioUrl: "https://x/a.mp3", text: "hello", choice: app.choice?.options[0], tier: "draft" as const };
  stepsOf(app, input).forEach((_, n) => {
    const { m, params } = appStep(app, n, input, n ? "https://x/prev.png" : undefined);
    const out = m.build(params);
    assert("url" in out || out.model, `${app.id} step ${n + 1}: no model`);
    for (const need of m.needs ?? []) assert(params[need], `${app.id} step ${n + 1}: ${m.id} missing ${need}`);
  });
}
console.log(`ok — ${APPS.length} apps`);

// The price shown before paying must cover every job a storyboard app starts.
for (const app of APPS.filter((a) => a.jobs)) {
  const scenes = JSON.stringify({ scenes: Array(9).fill({ shot: "s" }) });
  const clips = app.fanout!({ text: "x" }, scenes).filter((k) => k.appId !== "narration").length;
  assert.equal(clips, app.jobs, `${app.id}: starts ${clips} jobs but is priced for ${app.jobs}`);
}

// AI-written code: fences stripped, one doctype, network blocked.
import { codeOf, playableHtml } from "../lib/apps.ts";
assert.equal(codeOf("Sure!\n```lua\nprint(1)\n```"), "print(1)");
assert.equal(playableHtml("```html\n<!DOCTYPE html>\n<p>x</p>\n```").match(/<!doctype/gi)!.length, 1);
assert(playableHtml("<p>x</p>").includes("default-src 'none'"));

// Page reader must refuse private addresses, also when written as IPv6.
import { fetchPage, isPrivateAddress } from "../lib/safeFetch.ts";
for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.20.0.1", "192.168.1.1", "::1", "fd00::1", "::ffff:127.0.0.1"]) assert(isPrivateAddress(ip), ip);
for (const ip of ["8.8.8.8", "2606:4700:4700::1111"]) assert(!isPrivateAddress(ip), ip);
for (const u of ["http://127.0.0.1/", "http://[::1]/", "http://2130706433/", "http://localhost/", "file:///etc/passwd", "http://example.com:8080/"]) await assert.rejects(fetchPage(u), /can't be read/, u);
console.log("ok — page reader refuses private addresses");

// Storyboard parsing: AI answers often wrap JSON in prose/code fences.
import { jsonOf, appById, readable } from "../lib/apps.ts";
assert.deepEqual(jsonOf('Sure!\n```json\n{"scenes":[{"shot":"a","line":""}]}\n```'), { scenes: [{ shot: "a", line: "" }] });
assert.deepEqual(jsonOf("no json here"), {});
// Text answers never show as code.
assert.equal(readable("Just words."), "Just words.");
assert.equal(readable('```json\n{"title":"T","scenes":[{"shot":"a","line":"hi"},"b"],"pageImage":"https://x/y.png"}\n```'), "Title: T\n\nScenes:\n1. a · hi\n2. b");
const kids = appById("script-to-video")!.fanout!({ tier: "draft" }, '{"scenes":[{"shot":"s1","line":"hi"},{"shot":"s2","line":""}]}');
assert.equal(kids.length, 2);
assert.ok(kids[0].input.text!.includes('"hi"') && kids.every((k) => appById(k.appId)));
const url = appById("url-to-video")!.fanout!({}, '{"narration":"n","scenes":["a","b","c"]}');
assert.deepEqual(url.map((k) => k.appId), ["scene-shot", "scene-shot", "scene-shot", "narration"]);
console.log("ok — storyboard fan-out");

// Every card people see needs a picture (run book: "New feature = new image").
import { existsSync } from "node:fs";
const noThumb = [...APPS.filter((a) => !a.hidden).map((a) => a.id), ...MODELS.filter((m) => m.mode === "create").map((m) => `model-${m.id}`)]
  .filter((id) => !existsSync(`public/thumbs/${id}.jpg`));
assert(!noThumb.length, `missing public/thumbs/<id>.jpg for: ${noThumb.join(", ")} (prompts: node scripts/thumb-prompts.ts)`);
console.log("ok — every card has an image");

// Text AI: a model that is down hands over to the next one; a bad key or empty balance stops at once.
import { chatWith, TEXT_MODELS } from "../lib/chat.ts";
const realFetch = globalThis.fetch;
let calls: string[] = [];
const fake = (answer: (n: number) => unknown) => { calls = []; globalThis.fetch = (async (u: string) => { calls.push(u); return new Response(JSON.stringify(answer(calls.length))); }) as typeof fetch; };
fake((n) => (n === 1 ? { code: 500, msg: "down" } : { choices: [{ message: { content: " hi " } }], credits_consumed: 2 }));
assert.deepEqual(await chatWith("k", "p"), { text: "hi", usd: 0.01 });
assert(calls.length === 2 && calls[1].includes(TEXT_MODELS[1]));
fake(() => ({ choices: [{ message: { content: "hi" } }] }));
await chatWith("k", "p");
assert(calls.length === 1 && calls[0].includes(TEXT_MODELS[1])); // the one that just failed is skipped
fake(() => ({ code: 402, msg: "no credit" }));
await assert.rejects(chatWith("k", "p"), /no credit/);
assert.equal(calls.length, 1);
fake(() => ({ code: 500, msg: "down" }));
await assert.rejects(chatWith("k", "p"), /down/);
assert.equal(calls.length, TEXT_MODELS.length - 1);
await assert.rejects(chatWith("k", "p"), /down/); // all failed: try every one again
assert.equal(calls.length, TEXT_MODELS.length * 2 - 1);
globalThis.fetch = realFetch;
console.log("ok — text AI falls back");

// "Edit & retry": what the studio adds to a prompt comes off again, for every preset.
import { packPrompt, unpackPrompt } from "../lib/prompt.ts";
import { PRESETS } from "../lib/models.ts";
for (const preset of PRESETS) for (const faithful of [true, false]) for (const [brand, noText] of [["", false], ["", true], ["Ann's Café 2", false]] as const) {
  const back = unpackPrompt(packPrompt({ prompt: "A cat. It jumps.", preset: preset.prompt, faithful, brand, noText }));
  assert.deepEqual(back, { prompt: "A cat. It jumps.", preset, brand, noText });
}
console.log("ok — Edit & retry restores the prompt");
