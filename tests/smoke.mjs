import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "index.html"), "utf8");
if (!/<title>[^<]+<\/title>/i.test(html)) throw new Error("index.html is missing a title");
const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)].map((m) => m[1]);
const localRefs = refs.filter((ref) => !/^(https?:|data:|#|mailto:)/i.test(ref) && /\.(?:html|css|js|mjs|png|jpe?g|webp|svg|ico|mp3|woff2?)(?:[?#].*)?$/i.test(ref));
const missing = localRefs.filter((ref) => !existsSync(join(root, ref.split(/[?#]/)[0])));
if (missing.length) throw new Error(`Missing local references: ${missing.join(", ")}`);
console.log(`Smoke check passed: title present, ${localRefs.length} local references verified.`);
