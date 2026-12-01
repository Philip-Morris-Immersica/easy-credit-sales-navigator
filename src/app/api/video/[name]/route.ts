import { issueSignedToken, presignUrl } from "@vercel/blob";
import { auth } from "@/auth";
import { isUserActive } from "@/lib/auth-helpers";

export const runtime = "nodejs";

/**
 * Видеата към сценариите за среща. Пазят се в частно хранилище на Vercel Blob
 * (Франкфурт) — без Google Drive и без бисквитки на трети лица. Само влязъл и
 * активен потребител получава пренасочване към подписан адрес, валиден 2 часа;
 * браузърът тегли видеото директно от CDN-а (с превъртане), не през функцията.
 */
const VIDEOS = new Set([
  "scene-1-nov-klient.mp4",
  "scene-2-poreden-kredit.mp4",
  "scene-3-refinans.mp4",
]);

const VALID_MS = 2 * 60 * 60 * 1000;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const session = await auth();
  if (!session?.user?.id || !(await isUserActive(session.user.id))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { name } = await params;
  if (!VIDEOS.has(name)) return new Response("Not found", { status: 404 });

  const pathname = `videos/${name}`;
  const token = await issueSignedToken({
    pathname,
    operations: ["get"],
    validUntil: Date.now() + VALID_MS,
  });
  const { presignedUrl } = await presignUrl(token, { operation: "get", pathname, access: "private" });

  return new Response(null, {
    status: 302,
    headers: { location: presignedUrl, "cache-control": "private, no-store" },
  });
}
