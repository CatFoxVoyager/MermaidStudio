#!/usr/bin/env node
/**
 * Idempotent installer for mermaid 12.4.1 used by the v12 -> v13 render
 * benchmark (VER-05, Phase 52).
 *
 * Installs ONLY under node_modules/.cache/mermaid12 — ignored by git and
 * outside the project dependency graph. package.json and the lockfile are
 * never touched (--no-save --no-package-lock).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED_VERSION = '12.4.1';
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PREFIX = join(REPO_ROOT, 'node_modules', '.cache', 'mermaid12');
const MERMAID_PKG = join(PREFIX, 'node_modules', 'mermaid', 'package.json');

function readInstalledVersion() {
  if (!existsSync(MERMAID_PKG)) return null;
  try {
    return JSON.parse(readFileSync(MERMAID_PKG, 'utf8')).version ?? null;
  } catch {
    return null;
  }
}

const installed = readInstalledVersion();
if (installed === EXPECTED_VERSION) {
  console.log(`[install-mermaid12] mermaid@${installed} already present at ${PREFIX}`);
  process.exit(0);
}

mkdirSync(PREFIX, { recursive: true });

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const command =
  `${npm} install --silent --no-save --no-package-lock ` +
  `--prefix "${PREFIX}" mermaid@${EXPECTED_VERSION}`;

console.log(`[install-mermaid12] installing mermaid@${EXPECTED_VERSION} into ${PREFIX}`);
const result = spawnSync(command, {
  cwd: REPO_ROOT,
  stdio: 'inherit',
  shell: true,
});

if (result.error) {
  console.error(`[install-mermaid12] failed to launch npm: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`[install-mermaid12] npm install exited with status ${result.status}`);
  process.exit(1);
}

const after = readInstalledVersion();
if (after !== EXPECTED_VERSION) {
  console.error(
    `[install-mermaid12] version mismatch after install: expected ${EXPECTED_VERSION}, resolved ${after ?? 'missing'}`,
  );
  process.exit(1);
}
console.log(`[install-mermaid12] installed mermaid@${after} into ${PREFIX}`);
