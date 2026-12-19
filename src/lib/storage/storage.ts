// Where files are stored. If R2_* values are set in .env, files go to Cloudflare R2.
// If not (local development without R2), files go to the .storage/ folder in the project.
// The rest of the app doesn't know the difference: it only uses putObject, readObject, getObjectBytes and deleteObject.
import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const READ_URL_SECONDS = 5 * 60; // read link is valid for 5 minutes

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
  // R2 speaks the same API as Amazon S3, so we use the AWS library with the R2 URL.
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  return client;
}

/** Local folder: development only. On Render the disk is wiped on every deploy, so R2 is required there. */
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
 * How the browser gets a file: for R2 a short-lived signed link (valid for 5 minutes),
 * and locally the file content itself.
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

/** File content on the server (e.g. an SVG drawing we put straight into the page). */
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
