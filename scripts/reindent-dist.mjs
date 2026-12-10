#!/usr/bin/env node
/**
 * tsc always pretty-prints with 4-space indent. Rewrite those files to 2 spaces.
 * Skips files that already use 2-space indent (indent lengths congruent to 2 mod 4).
 * Ignores block-comment lead-ins like ` *` so JSDoc does not block conversion.
 */
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

async function walk(dir, files = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === 'ENOENT') return files;
    throw err;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(path, files);
      continue;
    }
    if (/\.(js|cjs|mjs|d\.ts)$/.test(entry.name)) files.push(path);
  }
  return files;
}

function isBlockCommentLead(line) {
  return line.startsWith('/**') || /^ \*(?:\/|$| )/.test(line);
}

function codeIndents(text) {
  const indents = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('\t') || isBlockCommentLead(line)) continue;
    const match = /^( +)/.exec(line);
    if (match) indents.push(match[1].length);
  }
  return indents;
}

function shouldConvert(text) {
  const indents = codeIndents(text);
  if (indents.length === 0) return false;
  // Already 2-space (or mixed): leave alone.
  if (indents.some((n) => n % 4 === 2)) return false;
  return indents.some((n) => n >= 4 && n % 4 === 0);
}

function toTwoSpace(text) {
  return text
    .split('\n')
    .map((line) => {
      if (isBlockCommentLead(line)) return line;
      const match = /^( +)/.exec(line);
      if (!match) return line;
      const n = match[1].length;
      if (n % 4 !== 0) return line;
      return ' '.repeat(n / 2) + line.slice(n);
    })
    .join('\n');
}

const roots = process.argv.slice(2);
if (roots.length === 0) {
  console.error('Usage: node scripts/reindent-dist.mjs <dist-dir>...');
  process.exit(1);
}

let changed = 0;
for (const root of roots) {
  const info = await stat(root).catch(() => null);
  if (!info) continue;
  const files = info.isDirectory() ? await walk(root) : [root];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    if (!shouldConvert(text)) continue;
    const next = toTwoSpace(text);
    if (next === text) continue;
    await writeFile(file, next);
    changed += 1;
  }
}

if (changed > 0) {
  console.log(`reindent-dist: updated ${changed} file(s) to 2-space indent`);
}
