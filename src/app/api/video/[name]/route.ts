import { get } from "@vercel/blob";
import { auth } from "@/auth";
import { isUserActive } from "@/lib/auth-helpers";

export const runtime = "nodejs";

/**
 * Видеата към сценариите за среща. Пазят се в частно хранилище на Vercel Blob
 * (Франкфурт) и се отдават само на влезли потребители — без Google Drive и без
 * бисквитки на трети лица. Заявките с Range се препращат, за да работи превъртането.
 */
const VIDEOS = new Set([
  "scene-1-nov-klient.mp4",
  "scene-2-poreden-kredit.mp4",
  "scene-3-refinans.mp4",
]);

/** Заглавки от хранилището, които браузърът ползва за видео. */
const PASS_HEADERS = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"];

export async function GET(
  req: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const session = await auth();
  if (!session?.user?.id || !(await isUserActive(session.user.id))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { name } = await params;
  if (!VIDEOS.has(name)) return new Response("Not found", { status: 404 });

  const range = req.headers.get("range");
  const result = await get(`videos/${name}`, {
    access: "private",
    headers: range ? { range } : undefined,
  });
  if (!result || result.statusCode !== 200) return new Response("Not found", { status: 404 });

  const headers = new Headers({ "cache-control": "private, max-age=3600" });
  for (const h of PASS_HEADERS) {
    const v = result.headers.get(h);
    if (v) headers.set(h, v);
  }
  if (!headers.has("accept-ranges")) headers.set("accept-ranges", "bytes");

  return new Response(result.stream, {
    status: headers.has("content-range") ? 206 : 200,
    headers,
  });
}
