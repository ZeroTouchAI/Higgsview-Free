// Text/vision AI through Kie (Gemini, OpenAI-compatible). `media` = image, video, audio or PDF URLs, which Gemini
// reads directly (all sent as `image_url` parts, per Kie's docs). Models go down or get retired without notice
// (3.7 and 3.8 Flash both did in Dec 2026), so the next one takes over. 3.6 costs the same as 3.8; Hydrogen about 3x.
export const TEXT_MODELS = ["gemini-3-8-flash", "gemini-3-6-flash", "gemini-4-hydrogen"];

export async function chatWith(key: string, prompt: string, media: string[] = []): Promise<string> {
  let error = "Text AI returned nothing";
  for (const model of TEXT_MODELS) {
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
    if (typeof text === "string" && text.trim()) return text.trim();
    error = json.error?.message || json.msg || error;
    if ([401, 402].includes(json.code ?? res.status)) break; // bad key or no credit: another model won't help
  }
  throw new Error(error);
}
