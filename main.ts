// Tumbleworks hand-in program (Node 22, standard library only).
// The game itself is the static site under game/ — plain files a desktop
// browser opens offline. This program copies game/ and screenshots/ into
// the output directory, fingerprints every file it ships (FNV-1a over the
// bytes, tallied per extension) so the run prints a verifiable inventory,
// screens the screenshots against the gate's own limits, checks the whole
// output against the platform's entry and byte caps, and writes
// dossier.json with the vendored make.fun dossier builder.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const SCREENSHOT_MIN_COUNT = 3;
const SCREENSHOT_MAX_COUNT = 4;
const SCREENSHOT_MAX_BYTES = 262144;
const OUTPUT_ENTRY_CAP = 1000;
const OUTPUT_BYTE_CAP = 67108864;

interface FileFingerprint {
  relativePath: string;
  byteCount: number;
  fnvHex: string;
}

interface Inventory {
  fingerprints: FileFingerprint[];
  totalBytes: number;
  combinedFnv: number;
  largestPath: string;
  largestBytes: number;
  byExtension: Map<string, { files: number; bytes: number }>;
}

function fnv1a(bytes: Uint8Array, seed: number): number {
  let hashValue = seed >>> 0;
  for (const byte of bytes) {
    hashValue ^= byte;
    hashValue = Math.imul(hashValue, FNV_PRIME) >>> 0;
  }
  return hashValue >>> 0;
}

function collectInventory(rootDir: string): Inventory {
  const inventory: Inventory = {
    fingerprints: [],
    totalBytes: 0,
    combinedFnv: FNV_OFFSET_BASIS,
    largestPath: '',
    largestBytes: -1,
    byExtension: new Map(),
  };
  const pendingDirs: string[] = [rootDir];
  while (pendingDirs.length > 0) {
    const currentDir = pendingDirs.pop() as string;
    const entries = readdirSync(currentDir).sort();
    for (const entryName of entries) {
      const entryPath = join(currentDir, entryName);
      const stat = lstatSync(entryPath);
      if (stat.isDirectory()) {
        pendingDirs.push(entryPath);
      }
      if (stat.isFile()) {
        const bytes = readFileSync(entryPath);
        const relativePath = relative(rootDir, entryPath);
        const fnvHex = fnv1a(bytes, FNV_OFFSET_BASIS).toString(16).padStart(8, '0');
        inventory.fingerprints.push({ relativePath, byteCount: bytes.length, fnvHex });
        inventory.totalBytes += bytes.length;
        inventory.combinedFnv = fnv1a(bytes, inventory.combinedFnv);
        if (bytes.length > inventory.largestBytes) {
          inventory.largestBytes = bytes.length;
          inventory.largestPath = relativePath;
        }
        const extension = extname(entryName) || '(none)';
        const bucket = inventory.byExtension.get(extension) ?? { files: 0, bytes: 0 };
        bucket.files += 1;
        bucket.bytes += bytes.length;
        inventory.byExtension.set(extension, bucket);
      }
    }
  }
  inventory.fingerprints.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  return inventory;
}

function printInventory(inventory: Inventory, label: string): void {
  const extensionSummary = [...inventory.byExtension.entries()]
    .sort((left, right) => right[1].bytes - left[1].bytes)
    .map(([extension, bucket]) => `${extension} ${bucket.files}f/${bucket.bytes}B`)
    .join(', ');
  console.log(
    `${label}: ${inventory.fingerprints.length} files, ${inventory.totalBytes} bytes, `
    + `combined fnv1a ${inventory.combinedFnv.toString(16).padStart(8, '0')}, `
    + `largest ${inventory.largestPath} (${inventory.largestBytes} bytes)`,
  );
  console.log(`${label} by extension: ${extensionSummary}`);
  for (const fingerprint of inventory.fingerprints) {
    console.log(`${label} file ${fingerprint.relativePath} ${fingerprint.byteCount}B fnv1a ${fingerprint.fnvHex}`);
  }
}

function screenshotProblems(inventory: Inventory): string[] {
  const problems: string[] = [];
  const visibleShots = inventory.fingerprints.filter((fingerprint) => !fingerprint.relativePath.startsWith('.'));
  if (visibleShots.length < SCREENSHOT_MIN_COUNT || visibleShots.length > SCREENSHOT_MAX_COUNT) {
    problems.push(`screenshots count ${visibleShots.length} outside ${SCREENSHOT_MIN_COUNT}-${SCREENSHOT_MAX_COUNT}`);
  }
  for (const shot of visibleShots) {
    if (shot.byteCount > SCREENSHOT_MAX_BYTES) {
      problems.push(`screenshot ${shot.relativePath} is ${shot.byteCount} bytes, over the ${SCREENSHOT_MAX_BYTES} cap`);
    }
  }
  return problems;
}

function outputBudgetLine(gameInventory: Inventory, shotsInventory: Inventory, dossierBytes: number): string {
  const entryCount = gameInventory.fingerprints.length + shotsInventory.fingerprints.length + 3;
  const byteCount = gameInventory.totalBytes + shotsInventory.totalBytes + dossierBytes;
  const entryShare = ((entryCount / OUTPUT_ENTRY_CAP) * 100).toFixed(2);
  const byteShare = ((byteCount / OUTPUT_BYTE_CAP) * 100).toFixed(3);
  return `tumbleworks output budget: ${entryCount}/${OUTPUT_ENTRY_CAP} entries (${entryShare}%), `
    + `${byteCount}/${OUTPUT_BYTE_CAP} bytes (${byteShare}%)`;
}

const handInCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

const gameInventory = collectInventory(join(outputDir, 'game'));
printInventory(gameInventory, 'tumbleworks game');
const shotsInventory = collectInventory(join(outputDir, 'screenshots'));
printInventory(shotsInventory, 'tumbleworks screenshots');

const earlyProblems = screenshotProblems(shotsInventory);
for (const problem of earlyProblems) {
  console.error(`main.ts: screenshot screen: ${problem}`);
}

let dossierFailure: string | null = null;
let dossierByteCount = 0;
try {
  const dossierText = buildDossier(outputDir, handInCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossierText);
  dossierByteCount = Buffer.byteLength(dossierText);
  console.log(`tumbleworks dossier: ${dossierText.length} bytes written`);
} catch (caughtError) {
  if (caughtError instanceof DossierError) {
    dossierFailure = caughtError.message;
  }
  if (!(caughtError instanceof DossierError)) {
    throw caughtError;
  }
}
if (dossierFailure !== null) {
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${dossierFailure}`);
  process.exitCode = 1;
}
if (earlyProblems.length > 0) {
  process.exitCode = 1;
}
if (dossierFailure === null) {
  console.log(outputBudgetLine(gameInventory, shotsInventory, dossierByteCount));
}
