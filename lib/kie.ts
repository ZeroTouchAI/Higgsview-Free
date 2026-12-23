// Server-only Kie.ai client. Each user's Kie key lives only in their browser and comes with every request as
// the x-kie-key header; it's used for that request and never stored. The owner (OWNER_EMAIL) may fall back to env KIE_API_KEY.
import { currentUser, isOwner } from "@/lib/auth";
import { chatWith } from "@/lib/chat";
const BASE = "https://api.kie.ai";

async function apiKey() {
  const { headers } = await import("next/headers");
  const k = (await headers()).get("x-kie-key")?.trim();
  if (k) return k;
  if (process.env.KIE_API_KEY && isOwner(await currentUser())) return process.env.KIE_API_KEY;
  throw new Error("Add your Kie.ai API key first (account menu → Kie.ai API key).");
}

export async function kie(path: string, init: RequestInit = {}) {
  const key = await apiKey();
  const res = await fetch((path.startsWith("http") ? "" : BASE) + path, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...init.headers },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({ code: res.status, msg: res.statusText }));
  if (json.code !== 200) throw new Error(json.msg || `Kie error ${json.code}`);
  return json.data;
}

// Text/vision AI with the user's key (models and backups: lib/chat.ts).
export const chat = async (prompt: string, media: string[] = []) => chatWith(await apiKey(), prompt, media);
