#!/usr/bin/env node
'use strict';

/**
 * Synchronize the single-source Python region-unlock core
 * (`payload/dist/region-unlock-core.py`) into standalone single-file Python scripts:
 *   - unlock/agy-cli/agy-patch.py
 *   - linux/hakimi-linux.py
 *
 * Usage:
 *   node scripts/sync-python-patchers.js          # rewrite synced blocks in-place
 *   node scripts/sync-python-patchers.js --check  # fail if any target drifted
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CORE_PATH = path.join(ROOT, 'payload', 'dist', 'region-unlock-core.py');
const BEGIN_MARKER = '# === BEGIN REGION_UNLOCK_CORE (auto-synced from payload/dist/region-unlock-core.py) ===';
const END_MARKER = '# === END REGION_UNLOCK_CORE ===';

const TARGETS = [
  path.join(ROOT, 'unlock', 'agy-cli', 'agy-patch.py'),
  path.join(ROOT, 'linux', 'hakimi-linux.py'),
];

function buildSyncedBlock(coreSource) {
  return `${BEGIN_MARKER}\n${coreSource.trimEnd()}\n${END_MARKER}`;
}

function syncTargetContent(targetSource, coreSource, label) {
  const start = targetSource.indexOf(BEGIN_MARKER);
  const end = targetSource.indexOf(END_MARKER);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`Missing REGION_UNLOCK_CORE markers in ${label}`);
  }
  const block = buildSyncedBlock(coreSource);
  return targetSource.slice(0, start) + block + targetSource.slice(end + END_MARKER.length);
}

function syncPythonPatchers(options = {}) {
  const checkOnly = options.check === true;
  const coreSource = fs.readFileSync(CORE_PATH, 'utf8');
  const changed = [];
  const drifted = [];

  for (const targetPath of TARGETS) {
    const rel = path.relative(ROOT, targetPath);
    const current = fs.readFileSync(targetPath, 'utf8');
    const next = syncTargetContent(current, coreSource, rel);
    if (next !== current) {
      if (checkOnly) {
        drifted.push(rel);
      } else {
        fs.writeFileSync(targetPath, next, 'utf8');
        changed.push(rel);
      }
    }
  }

  return { ok: drifted.length === 0, changed, drifted, corePath: CORE_PATH, targets: TARGETS };
}

if (require.main === module) {
  const checkOnly = process.argv.includes('--check');
  const res = syncPythonPatchers({ check: checkOnly });
  if (!res.ok) {
    console.error(`Python region-unlock core drifted in: ${res.drifted.join(', ')}. Run: npm run sync:py`);
    process.exit(1);
  }
  if (!checkOnly) {
    const msg = res.changed.length > 0 ? `Synced ${res.changed.join(', ')}` : 'Python patchers already in sync';
    console.log(msg);
  }
}

module.exports = {
  CORE_PATH,
  BEGIN_MARKER,
  END_MARKER,
  TARGETS,
  syncTargetContent,
  syncPythonPatchers,
};
