#!/usr/bin/env node
// The countable rules, checked without a model: em dashes, words from the
// cut list, and sentences far over section F's length. A writer runs it
// before posting, and gh-prose-gate.mjs runs it before the slower model
// review, so a mechanical miss costs one fast round instead of a slow one.
//
//   node check.mjs <file>      or      node check.mjs < text
//
// Prints one finding per line and exits 1 when there is any; exits 0 when
// clean. The cut list comes from SKILL.md next to this file, and personal.md
// can switch the dash check off with [overrides: No dashes] unless it also
// bans em dashes.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => { try { return readFileSync(join(dir, name), 'utf8'); } catch { return ''; } };

// Section F allows 25 words; the review fails a sentence only past 5 more.
const MAX_WORDS = 30;

/** Plain cut-list entries; an entry with a qualifier such as "(figurative)"
 *  depends on meaning, so the model review keeps it. */
export function cutWords(skill = read('SKILL.md')) {
  const section = skill.split('## Words and phrases to cut')[1]?.split('\n## ')[0] ?? '';
  return section.split('\n')
    .filter((line) => line.startsWith('|') && !/^\|\s*(Cut|-)/.test(line))
    .flatMap((line) => line.split('|').slice(1, -1).flatMap((cell) => cell.split(',')))
    .map((word) => word.trim())
    .filter((word) => word && !word.includes('('));
}

/** The prose a reader sees: no code blocks, inline code, or URLs. */
const prose = (text) => text
  .replace(/```[\s\S]*?```/g, '')
  .replace(/`[^`\n]*`/g, 'X')
  .replace(/https?:\/\/\S+/g, 'X');

export function check(text, { skill = read('SKILL.md'), personal = read('personal.md') } = {}) {
  const findings = [];
  const body = prose(text);
  const dashesAllowed = /\[overrides: No dashes\]/.test(personal) && !/never use an em dash/i.test(personal);
  if (!dashesAllowed && body.includes('—')) findings.push('em dash: use a spaced hyphen, a comma, or two sentences');
  for (const word of cutWords(skill)) {
    const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}\\b`, 'i');
    const hit = body.match(re);
    if (hit) findings.push(`cut-list word "${hit[0]}"`);
  }
  // A sentence ends at . ! ? before a space or line end; a line break ends a
  // list item or heading too.
  for (const sentence of body.split(/(?<=[.!?])\s+|\n+/)) {
    const words = sentence.split(/\s+/).filter((word) => /\w/.test(word));
    if (words.length > MAX_WORDS) {
      findings.push(`${words.length}-word sentence: "${words.slice(0, 8).join(' ')} ..." (split it)`);
    }
  }
  return findings;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = readFileSync(process.argv[2] ?? 0, 'utf8');
  const findings = check(text);
  for (const finding of findings) console.log(finding);
  process.exit(findings.length ? 1 : 0);
}
