/**
 * Качва 3-те видеа на сценариите (компресирани до 720p) в частното хранилище Vercel Blob
 * (`videos/<име>`), откъдето ги отдава /api/video/[name]. Изисква BLOB_READ_WRITE_TOKEN в .env.
 * Изходните файлове: Easy Credit Files/videos/web (компресирани с ffmpeg, 720p, ~2 Mbit/s).
 *
 * Пускане:  npx tsx scripts/one-off/2026-12-01-upload-videos.ts
 */
import "dotenv/config";
import fs from "fs";
import path from "path";
import { put } from "@vercel/blob";

const DIR = "C:/Users/Work Account/Desktop/CURSOR/Easy Credit Files/videos/web";
const FILES = ["scene-1-nov-klient.mp4", "scene-2-poreden-kredit.mp4", "scene-3-refinans.mp4"];

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Липсва BLOB_READ_WRITE_TOKEN");
  for (const f of FILES) {
    const file = path.join(DIR, f);
    const size = fs.statSync(file).size;
    const res = await put(`videos/${f}`, fs.createReadStream(file), {
      access: "private",
      contentType: "video/mp4",
      addRandomSuffix: false,
      allowOverwrite: true,
      multipart: true,
    });
    console.log(`${f} (${(size / 1e6).toFixed(1)} MB) → ${res.pathname}`);
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
