// Text/vision AI through Kie (Gemini, OpenAI-compatible). `media` = image, video, audio or PDF URLs, which Gemini
// reads directly (all sent as `image_url` parts, per Kie's docs). Models go down or get retired without notice
// (3.7 and 3.8 Flash both did in Dec 2026), so the next one takes over. 3.6 costs the same as 3.8; Hydrogen about 3x.
export const TEXT_MODELS = ["gemini-3-8-flash", "gemini-3-6-flash", "gemini-4-hydrogen"];

// A model that just failed is skipped for 5 minutes (each dead one costs about 10 seconds), unless all of them failed.
const failedAt: Record<string, number> = {};

// `usd` is what Kie really charged (1 credit = $0.005).
export async function chatWith(key: string, prompt: string, media: string[] = []): Promise<{ text: string; usd: number }> {
  const up = TEXT_MODELS.filter((m) => Date.now() - (failedAt[m] ?? 0) > 5 * 60_000);
  let error = "Text AI returned nothing";
  for (const model of up.length ? up : TEXT_MODELS) {
    const res = await fetch(`https://api.kie.ai/${model}-openai/v1/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        stream: false,
        reasoning_effort: "low",
        messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...media.map((url) => ({ type: "image_url", image_url: { url } }))] }],
      }),
      cache: "no-store",
    });
    const raw = await res.text();
    let json;
    try { json = JSON.parse(raw); } catch { json = { code: res.status, msg: `${res.status} ${raw.slice(0, 200)}` }; }
    const text = json.choices?.[0]?.message?.content;
    if (typeof text === "string" && text.trim()) return { text: text.trim(), usd: (Number(json.credits_consumed) || 0) * 0.005 };
    error = json.error?.message || json.msg || error;
    if ([401, 402].includes(json.code ?? res.status)) break; // bad key or no credit: another model won't help
    failedAt[model] = Date.now();
  }
  throw new Error(error);
}
