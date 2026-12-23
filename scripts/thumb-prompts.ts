// Prints one FLUX.2 Pro prompt per card that has no picture yet (public/thumbs/<id>.jpg); add --all for every card.
// Make each image in Higgsview (Image > FLUX.2 Pro), then save it as JPEG: apps 480px wide 4:3, model-<id> 640px wide 16:9.
import { existsSync } from "node:fs";
import { APPS } from "../lib/apps.ts";
import { MODELS } from "../lib/models.ts";

const person = "a stylish young woman";
const product = "a sleek luxury perfume bottle";
const apps = APPS.filter((a) => !a.hidden).map((a) => {
  const desc = a.desc
    .replace(/your product/gi, product).replace(/your photo|your image|your portrait|any photo|a photo/gi, `a portrait of ${person}`)
    .replace(/\byourself\b|\byou\b/gi, person).replace(/\byour\b/gi, "the").replace(/The subject/g, person);
  const subject = a.cat === "ads" ? product : person;
  return { id: a.id, aspect: "4:3", prompt: `Striking social-media thumbnail that shows the "${a.name}" AI effect: ${desc} Subject: ${subject}. Vivid, cinematic lighting, high detail, no text, no watermark.` };
});
const models = MODELS.filter((m) => m.mode === "create").map((m) => (
  { id: `model-${m.id}`, aspect: "16:9", prompt: `Cinematic wide film still that sells an AI video model: ${m.desc} One striking scene with motion, vivid lighting, high detail, no text, no watermark.` }));
console.log(JSON.stringify([...apps, ...models].filter((t) => process.argv.includes("--all") || !existsSync(`public/thumbs/${t.id}.jpg`)), null, 1));
