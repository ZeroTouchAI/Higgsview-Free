// The studio adds sentences to what the user typed (camera preset, "keep the references", brand spelling).
// unpackPrompt takes them off again, so "Edit & retry" shows the user's own words and settings.
import { PRESETS } from "./models.ts";

const FAITHFUL = "Use the reference images faithfully: keep their exact colors, logos, text, products and people.";
const NO_TEXT = "Do not show any written text, letters, numbers, words, captions or logos anywhere in the video.";
const spelling = (b: string) => `The brand name is "${b}", spelled exactly ${b.toUpperCase().split("").filter((c) => c !== " ").join("-")}. Any on-screen text must match this spelling letter for letter: never add, drop, swap or change letters. Keep on-screen text short, large and simple.`;

export const packPrompt = (o: { prompt: string; preset: string; faithful: boolean; brand: string; noText: boolean }) =>
  [o.prompt.trim(), o.preset, o.faithful && FAITHFUL, o.noText ? NO_TEXT : o.brand.trim() && spelling(o.brand.trim())].filter(Boolean).join(" ");

export function unpackPrompt(full: string) {
  let prompt = full.trim();
  const cut = (tail: string) => { const hit = prompt.endsWith(tail); if (hit) prompt = prompt.slice(0, -tail.length).trimEnd(); return hit; };
  const noText = cut(NO_TEXT);
  const named = /The brand name is "(.+?)", spelled exactly /.exec(prompt)?.[1] ?? "";
  const brand = named && cut(spelling(named)) ? named : "";
  cut(FAITHFUL);
  const preset = PRESETS.find((p) => p.prompt && cut(p.prompt)) ?? PRESETS[0];
  return { prompt, preset, brand, noText };
}
