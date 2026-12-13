// Gde stoje fajlovi. Ako su u .env upisani R2_* podaci, fajlovi idu na Cloudflare R2.
// Ako nisu (lokalni razvoj bez R2), fajlovi idu u folder .storage/ u projektu.
// Ostatak aplikacije ne zna razliku: koristi samo putObject, readObject, getObjectBytes i deleteObject.
import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const READ_URL_SECONDS = 5 * 60; // link za čitanje važi 5 minuta

type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

function r2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  if (accountId && accessKeyId && secretAccessKey && bucket) {
    return { accountId, accessKeyId, secretAccessKey, bucket };
  }
  return null;
}

let client: S3Client | null = null;
function r2(config: R2Config): S3Client {
  // R2 govori isti jezik kao Amazon S3, pa koristimo AWS biblioteku sa R2 adresom.
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  return client;
}

/** Lokalni folder: samo za razvoj. Na Renderu disk se briše pri svakom deployu, zato tamo mora R2. */
const LOCAL_DIR = path.join(process.cwd(), ".storage");

function localPath(key: string): string {
  const full = path.join(LOCAL_DIR, key);
  if (!full.startsWith(LOCAL_DIR + path.sep)) throw new Error("Invalid storage key");
  return full;
}

function assertStorageAvailable() {
  if (!r2Config() && process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_STORAGE) {
    throw new Error("File storage is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.");
  }
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  assertStorageAvailable();
  const config = r2Config();
  if (config) {
    await r2(config).send(
      new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType }),
    );
    return;
  }
  const file = localPath(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}

/**
 * Kako browser dobija fajl: za R2 kratkotrajni potpisan link (važi 5 minuta),
 * a lokalno sam sadržaj fajla.
 */
export async function readObject(
  key: string,
  options: { fileName: string; contentType: string; download?: boolean },
): Promise<{ redirectUrl: string } | { body: Buffer }> {
  const config = r2Config();
  if (config) {
    const disposition = `${options.download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(options.fileName)}`;
    const redirectUrl = await getSignedUrl(
      r2(config),
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ResponseContentType: options.contentType,
        ResponseContentDisposition: disposition,
      }),
      { expiresIn: READ_URL_SECONDS },
    );
    return { redirectUrl };
  }
  return { body: await readFile(localPath(key)) };
}

/** Sadržaj fajla na serveru (npr. SVG crtež koji ubacujemo direktno u stranicu). */
export async function getObjectBytes(key: string): Promise<Buffer> {
  const config = r2Config();
  if (config) {
    const result = await r2(config).send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
    if (!result.Body) throw new Error("Empty object");
    return Buffer.from(await result.Body.transformToByteArray());
  }
  return readFile(localPath(key));
}

export async function deleteObject(key: string): Promise<void> {
  const config = r2Config();
  if (config) {
    await r2(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    return;
  }
  await rm(localPath(key), { force: true });
}

export function storageMode(): "r2" | "local" {
  return r2Config() ? "r2" : "local";
}
