#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SOFT_CAP = 300;
const HARD_CAP = 350;

const SCAN_ROOTS = [
  'src',
  'core/aerobackup-core/src',
  'android/app/src/main/java',
];

const EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.rs', '.kt', '.java']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'target', 'build', '.git']);

const warnings = [];
const failures = [];
let scannedCount = 0;

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile() && EXTENSIONS.has(path.extname(entry.name))) {
      scannedCount += 1;
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/).length;
      if (lines > HARD_CAP) {
        failures.push({ file: full, lines });
      } else if (lines > SOFT_CAP) {
        warnings.push({ file: full, lines });
      }
    }
  }
}

for (const root of SCAN_ROOTS) {
  walk(root);
}

console.log(`[check:lines] Scanned ${scannedCount} source files (soft <= ${SOFT_CAP}, hard <= ${HARD_CAP}).`);

if (warnings.length > 0) {
  console.warn('[check:lines] Soft-cap warnings (> 300 lines):');
  for (const w of warnings) {
    console.warn(`  WARN  ${w.file}: ${w.lines} lines`);
  }
}

if (failures.length > 0) {
  console.error('[check:lines] HARD-CAP VIOLATIONS (> 350 lines):');
  for (const f of failures) {
    console.error(`  FAIL  ${f.file}: ${f.lines} lines`);
  }
  process.exit(1);
}

console.log('[check:lines] PASS — all files within hard cap.');
