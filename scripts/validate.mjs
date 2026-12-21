/**
 * Repository hygiene checks, run in CI. Zero dependencies.
 *
 * - every .json file parses
 * - no byte order marks, no em dashes
 * - no GUIDs or secret-looking strings
 * - email addresses are @contoso.com or use the reserved .example / .invalid TLDs
 *   (tests may also contain deliberate look-alike addresses, so tests/ is exempt from the email rule)
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', '__pycache__']);
const TEXT_EXT = new Set(['.js', '.mjs', '.json', '.md', '.yml', '.yaml', '.html', '.css', '.py', '.ps1', '.txt', '.sample', '']);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

const GUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const SECRETS = [
  /AccountKey=[A-Za-z0-9+/=]{20,}/,
  /\b(sk|pk)-[A-Za-z0-9]{20,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bxox[abp]-[A-Za-z0-9-]{10,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const emailAllowed = (e) => /@contoso\.com$/i.test(e) || /\.(example|invalid)$/i.test(e) || /@users\.noreply\.github\.com$/i.test(e);

const problems = [];
let files = 0;
for (const p of walk(ROOT)) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  const ext = extname(p).toLowerCase();
  if (!TEXT_EXT.has(ext) || rel === 'LICENSE') continue;
  files += 1;
  const buf = readFileSync(p);
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) problems.push(`${rel}: byte order mark`);
  const text = buf.toString('utf8');
  if (ext === '.json') {
    try {
      JSON.parse(text);
    } catch (e) {
      problems.push(`${rel}: invalid JSON (${e.message})`);
    }
  }
  if (text.includes('\u2014')) problems.push(`${rel}: em dash`);
  if (GUID.test(text)) problems.push(`${rel}: GUID ${text.match(GUID)[0]}`);
  for (const re of SECRETS) if (re.test(text)) problems.push(`${rel}: secret-looking string (${re.source.slice(0, 20)})`);
  if (!rel.startsWith('tests/') && rel !== 'scripts/validate.mjs') {
    for (const e of text.match(EMAIL) ?? []) if (!emailAllowed(e)) problems.push(`${rel}: email address outside the allow-list: ${e}`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) in ${files} files.`);
  process.exit(1);
}
console.log(`validate: ${files} files checked, no problems.`);
