import { issueSignedToken, presignUrl } from "@vercel/blob";
import { currentUser } from "@/lib/auth";

const MAX = 500 * 1024 * 1024;

// Returns presigned URLs: the browser PUTs the file straight to our private Blob store (no Vercel body-size cap),
// and the GET URL is what we hand to Kie as the input image/video. It lasts as long as the file is kept (7 days, see
// api/cleanup; also Vercel's maximum), so "Edit & retry" can use the same picture again.
export async function POST(req: Request) {
  if (!(await currentUser())) return Response.json({ error: "Please sign in again" }, { status: 401 });
  const { name, type, size } = await req.json();
  // What the browser sends after conversion (other image types are turned into JPG first).
  if (!/^(image\/(jpeg|png)|video\/(mp4|quicktime|webm)|audio\/(mpeg|mp3|wav|x-wav|wave|mp4|x-m4a|m4a|aac))$/.test(type ?? ""))
    return Response.json({ error: "Unsupported file type. Use JPG/PNG, MP4/MOV/WebM or MP3/WAV/M4A." }, { status: 400 });
  if (!(size <= MAX)) return Response.json({ error: "Max 500 MB" }, { status: 400 });
  const pathname = `uploads/${Date.now()}-${String(name).replace(/[^\w.-]/g, "_").slice(-100)}`;
  const validUntil = Date.now() + 7 * 864e5 - 5 * 60_000; // 5 min under the maximum, in case the clocks differ
  try {
    const token = await issueSignedToken({ pathname, operations: ["put", "get"], validUntil, maximumSizeInBytes: MAX });
    const [{ presignedUrl: putUrl }, { presignedUrl: getUrl }] = await Promise.all([
      presignUrl(token, { access: "private", operation: "put", pathname, validUntil: Date.now() + 864e5, allowedContentTypes: [type], addRandomSuffix: false }),
      presignUrl(token, { access: "private", operation: "get", pathname, validUntil }),
    ]);
    return Response.json({ putUrl, getUrl });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
