#!/usr/bin/env node
// PreToolUse hook (Bash) for Claude Code: every gh command that posts prose to
// GitHub gets a slop-mop Detect pass on Opus before it runs. The reviewer reads
// SKILL.md and personal.md next to this file as they are now, so the rules
// live only in the skill. check.mjs runs first and blocks the countable
// misses without a model. FAIL blocks the call (exit 2) and hands the
// findings to the agent.
//
// Set SLOP_MOP_GH_FOOTER to a line every comment must end with, such as
// "Posted by Claude, assisting @", to have the hook require it.

import { readFileSync, writeFileSync, appendFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from './check.mjs';

const POSTS = /\bgh\s+(?:(?:issue|pr)\s+(?:comment|create|edit|review|close|merge)|api\b)/;
const HAS_BODY = /--body\b|\s-b\s|--body-file\b|\s-[fF]\s+body=|--(?:raw-)?field\s+body=|--input\b|--comment\b|\s-c\s/;
const API_WRITE = /\s-X\s*(?:POST|PATCH|PUT)\b|\s-[fF]\s|--(?:raw-)?field\b|--input\b/;
const COMMENT = /\bgh\s+(?:(?:issue|pr)\s+(?:comment|review|close)|api\b[^\n]*\/comments\b)/;

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const command = input.tool_input?.command ?? '';
const isApi = /\bgh\s+api\b/.test(command);
if (!POSTS.test(command) || !HAS_BODY.test(command)) process.exit(0);
if (isApi && !(API_WRITE.test(command) && /\/(?:comments|issues|pulls)\b/.test(command))) process.exit(0);

// --body-file <path> hides the prose from the reviewer. Read it, so a body
// passed by file is reviewed exactly like one passed inline or by heredoc.
// `--body-file -` is stdin, which for a heredoc is already inside `command`.
let bodyFile = '';
const bodyFileMatch = command.match(/--body-file[\s=]+(?!-(?:[\s'"<]|$))(['"]?)([^'"\s]+)\1/);
if (bodyFileMatch) {
  const path = bodyFileMatch[2].replace(/^~(?=\/)/, homedir());
  try {
    bodyFile = readFileSync(path, 'utf8');
  } catch (error) {
    process.stderr.write(`--body-file points at ${path}, which could not be read (${error.code ?? error.message}). An unreadable body cannot be reviewed, so this post is blocked.\n`);
    process.exit(2);
  }
}
const prose = bodyFile ? `${command}\n\n${bodyFile}` : command;

// A project rule, not a style rule, and only when the user sets one. It is
// reported with the prose findings, so it does not cost a round of its own.
const footer = process.env.SLOP_MOP_GH_FOOTER ?? '';
const footerNote = footer && COMMENT.test(command) && !prose.includes(footer)
  ? `Comment is missing the footer line "${footer}...". Add it as the last line.\n` : '';

// The countable rules first: no model, no round used, and the agent fixes
// all of them before the slow review sees the text.
// The gh line itself is a command, not prose: a heredoc body starts on the
// next line. An inline --body "..." is left to the model review.
const mechanical = check(bodyFile || command.split('\n').slice(1).join('\n'));
if (mechanical.length) {
  process.stderr.write(`slop-mop check.mjs failed this post. Fix each, then post again:\n${mechanical.join('\n')}\n${footerNote}`);
  process.exit(2);
}

// The reviewer is an LLM and finds something new in every rewrite, so the
// rounds do not converge by themselves. After MAX_FAILS failed reviews the
// next post goes out unreviewed.
// ponytail: one counter per session, not per post. Key it by issue or PR
// number if an abandoned post starts to eat the next post's rounds.
const MAX_FAILS = 2;
const countFile = join(tmpdir(), `gh-prose-gate-${input.session_id ?? 'nosession'}`);
const logFile = join(homedir(), '.claude/gh-prose-gate.log');
let fails = 0;
try { fails = Number(readFileSync(countFile, 'utf8')) || 0; } catch { /* no failed round yet */ }
const log = (text) => appendFileSync(logFile, `${new Date().toISOString()} round ${fails + 1}: ${text}\n\n`);
if (fails >= MAX_FAILS) {
  if (footerNote) { process.stderr.write(footerNote); process.exit(2); }
  rmSync(countFile, { force: true });
  log('passed unreviewed after the round limit');
  process.exit(0);
}

const skillDir = dirname(fileURLToPath(import.meta.url));
const system = [readFileSync(join(skillDir, 'SKILL.md'), 'utf8'), readFileSync(join(skillDir, 'personal.md'), 'utf8')].join('\n\n');

// A PR body follows the repo's template, whose headings CI may require. Without
// it the reviewer applies "no headers" to them and blocks every PR.
let template = '';
if (/\bgh\s+pr\s+(?:create|edit)\b/.test(command)) {
  try {
    const root = execFileSync('git', ['-C', input.cwd ?? '.', 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
    template = readFileSync(join(root, '.github/pull_request_template.md'), 'utf8');
  } catch { /* no repo or no template */ }
}
const templateNote = template ? `

This is a PR body for a repo with the template below. Its headings, and content the template asks for (such as quoted issue lines), are required structure: do not flag them as headers, restatement, or summary. Review the prose under them.

<template>
${template}
</template>` : '';

const bodyFileNote = bodyFile ? `

The command passes its body with --body-file. That file's contents follow the command below, inside <body-file>. Review that text; it is what gets posted.` : '';

const prompt = `Detect job. The shell command below posts text to GitHub. Review only the prose it posts, against the skill's rules and the personal rules (which win over sections C to F), including "Check before sending". Ignore code, commands, commit hashes, file paths${footer ? `, and the "${footer}..." footer` : ''}.${templateNote}${bodyFileNote}

An issue or PR body is a document, not a reply. The personal rule "No bold, no headers... in any reply" governs chat replies, so do not flag a heading, a bold run-in, or a list label in this text on that rule alone. Flag those only where they are decoration: a heading over two sentences, a bold label on every list item, a heading the next sentence restates.

The samples in the personal rules show the voice this text should have. Anything the samples do is allowed: contractions, spaced hyphens, "-->", a long sentence joined by dashes, a dropped capital. Do not flag those under section F or any other section.

FAIL only for a finding the skill acts on at one sighting: a section B boast, a section D staging pattern, a word from the cut list, an em dash, or a section F sentence that is more than 5 words over its limit. A section E tell fails the text only when the passage has several together, as the skill says. If all you have is smaller than that, reply PASS.

On FAIL the author sends again, and each round trip is slow. Read the text through once for sense, then again against "Check before sending", and list every failing finding in this one reply. Do not stop at the first few.

Reply with PASS or FAIL on the first line and nothing else on it. On FAIL, list each finding as: quoted line, rule broken, fix in a few words. Then give the whole corrected text of the post inside <rewrite> tags, with the same facts and nothing added, written so that you would pass it. The author posts that text as it is.

<command>
${command}
</command>${bodyFile ? `

<body-file>
${bodyFile}
</body-file>` : ''}`;

let verdict;
try {
  verdict = execFileSync('claude', ['-p', '--model', 'opus', '--tools', '', '--setting-sources', '', '--no-session-persistence', '--system-prompt', system], {
    input: prompt, encoding: 'utf8', timeout: 170_000,
  }).trim();
} catch (error) {
  // Fail closed: an unreviewed post does not go out.
  process.stderr.write(`slop-mop review could not run (${error.message.split('\n')[0]}). Fix the reviewer or post by hand.\n`);
  process.exit(2);
}

log(verdict);
const passed = /^PASS\b/.test(verdict);
if (passed && !footerNote) { rmSync(countFile, { force: true }); process.exit(0); }
if (!passed) writeFileSync(countFile, String(fails + 1));
process.stderr.write(passed ? footerNote : `slop-mop review failed this post (round ${fails + 1} of ${MAX_FAILS}). Post the text inside <rewrite> as it is${footerNote ? ', with the footer line added' : ''}. Do not write a new version.\n${footerNote}${verdict.replace(/^FAIL\s*/, '')}\n`);
process.exit(2);
