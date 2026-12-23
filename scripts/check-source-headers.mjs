/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/check-source-headers.mjs
 * Purpose: Checks the mechanical half of the runtime's documentation standard
 *          (u8g2gl-standards, documentation.md §1), so a reviewer's attention
 *          goes to what a script cannot judge. "Every public symbol is
 *          summarised" is a rule nobody can hold across 13k lines by eye, and
 *          a summary that silently stops matching its file is worse than none.
 * Description: For every runtime `.h` and `.cpp` (under `src/`, found
 *              recursively), reports:
 *              1. No header block, or one without SPDX, `Purpose:` or `File:`.
 *              2. A `File:` path that is not the file's own.
 *              3. In a header: a public class, struct, enum, type alias, free
 *                 function, public method, constant or macro that no line of
 *                 the `Exported …:` summary names; a slash shorthand such as
 *                 `get_x/y()`; an `override` whose summary line has no
 *                 `[base]` tag.
 *              4. In a `.cpp`: no `Implements:` summary, or a function, or a
 *                 variable at file scope, that it does not name.
 *              The scan is textual (comments and strings blanked, braces
 *              tracked), not a C++ parse. Constructors, destructors and
 *              operators are not required; struct fields and private and
 *              protected members are not either (documentation.md §1).
 *              Findings print as `file:line: reason`. Exit 1 on any, or 0
 *              with `--report`, for a survey that should not fail. CI runs
 *              it without, so any finding fails the build.
 *              Usage: node scripts/check-source-headers.mjs [--report] [files…]
 *
 * Exports:
 * - headerBlock():     The leading comment block of a file, and the line it ends on
 * - summaryNames():    Every identifier named in the block's summary section
 * - scanCode():        Public declarations of a header, or definitions of a .cpp
 * - checkFile():       Every finding for one file, given its path and text
 * - runtimeFiles():    The runtime's .h and .cpp files, repository-relative
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The runtime's source root, walked recursively ([D-23]: headers sit beside their sources). */
const ROOTS = ['src'];
/** What counts as a runtime source file. */
const SOURCE_FILE = /\.(h|hpp|cpp)$/;
/** Words a declaration scan must never mistake for a symbol's name. */
const KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'return', 'sizeof', 'alignof', 'alignas', 'decltype',
  'static_assert', 'noexcept', 'defined', 'operator', 'template', 'typename', 'catch',
  '__attribute__', 'requires',
]);

// headerBlock
// The `/* … */` or `/** … */` block a file opens with, ignoring leading blank lines.
//   text — the file's contents
export function headerBlock(text) {
  const match = /^\s*\/\*([\s\S]*?)\*\//.exec(text);
  if (!match) return null;
  const endLine = text.slice(0, match.index + match[0].length).split('\n').length;
  return { body: match[1], endLine };
}

// summaryNames
// Every identifier in the summary section of a header block: the lines from the
// first `Exported …:` or `Implements:` heading to the block's end. Returns the
// names, the summary lines themselves (for tag checks), and whether a heading
// of the wanted kind was found.
//   body — the header block's text, from headerBlock()
//   kind — 'header' (wants `Exported …:`) or 'source' (wants `Implements:`)
export function summaryNames(body, kind) {
  const lines = body.split('\n');
  const heading = kind === 'header' ? /^\s*\*?\s*Exported\b[^:]*:/ : /^\s*\*?\s*Implements:/;
  const start = lines.findIndex((line) => heading.test(line));
  if (start < 0) return { found: false, names: new Set(), lines: [] };
  const section = lines.slice(start);
  const names = new Set();
  for (const line of section) {
    for (const word of line.match(/~?[A-Za-z_]\w*/g) ?? []) names.add(word);
  }
  return { found: true, names, lines: section };
}

// blankComments
// The text with comments, string literals and character literals replaced by
// spaces, newlines kept, so every later offset still maps to the same line.
//   text — the file's contents
function blankComments(text) {
  let out = '';
  let i = 0;
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  while (i < text.length) {
    const two = text.slice(i, i + 2);
    if (two === '//') {
      const end = text.indexOf('\n', i);
      const stop = end < 0 ? text.length : end;
      out += blank(text.slice(i, stop));
      i = stop;
    } else if (two === '/*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += blank(text.slice(i, stop));
      i = stop;
    } else if (text[i] === '"' || (text[i] === "'" && !/\w/.test(text[i - 1] ?? ''))) {
      // A quote after a word character is a digit separator (1'000), not a literal.
      const quote = text[i];
      let j = i + 1;
      while (j < text.length && text[j] !== quote && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      out += quote + blank(text.slice(i + 1, j)) + (text[j] === quote ? quote : '');
      i = text[j] === quote ? j + 1 : j;
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out;
}

// splitPreprocessor
// Separates preprocessor lines (with their continuations) from code: returns the
// code with those lines blanked, and every `#define` with its line, except a
// header's include guard.
//   code — comment-free text from blankComments()
function splitPreprocessor(code) {
  const lines = code.split('\n');
  const defines = [];
  let guard = null;
  let inDirective = false;
  for (let n = 0; n < lines.length; n += 1) {
    const line = lines[n];
    if (inDirective || /^\s*#/.test(line)) {
      const ifndef = /^\s*#\s*ifndef\s+(\w+)/.exec(line);
      if (ifndef && guard === null) guard = ifndef[1];
      const define = /^\s*#\s*define\s+(\w+)/.exec(line);
      if (define && define[1] !== guard && !/_(H|HPP)$/.test(define[1])) {
        defines.push({ name: define[1], line: n + 1, kind: 'macro' });
      }
      inDirective = /\\\s*$/.test(line);
      lines[n] = line.replace(/[^\n]/g, ' ');
    }
  }
  return { code: lines.join('\n'), defines };
}

// stripTemplates
// Removes `template <…>` parameter lists, balancing nested angle brackets, so a
// declaration's head reads as if it were not a template.
//   head — the text of one declaration
function stripTemplates(head) {
  let out = head;
  for (;;) {
    const at = out.search(/\btemplate\s*</);
    if (at < 0) return out;
    let depth = 0;
    let j = out.indexOf('<', at);
    for (; j < out.length; j += 1) {
      if (out[j] === '<') depth += 1;
      if (out[j] === '>' && --depth === 0) break;
    }
    out = out.slice(0, at) + ' ' + out.slice(j + 1);
  }
}

// functionName
// The name of the function a declaration head declares or defines, or null when
// the head declares no function (or one the standard does not require: a
// constructor, a destructor, an operator).
//   head      — one declaration, templates stripped, access labels removed
//   className — the enclosing class, if any, to recognise constructors
function functionName(head, className) {
  // The first parenthesis outside template arguments starts the parameter list.
  let depth = 0;
  let paren = -1;
  for (let j = 0; j < head.length; j += 1) {
    if (head[j] === '<') depth += 1;
    else if (head[j] === '>') depth = Math.max(0, depth - 1);
    else if (head[j] === '(' && depth === 0) { paren = j; break; }
  }
  if (paren < 0) return null;
  const before = head.slice(0, paren);
  if (/\boperator\b/.test(before)) return null;
  const match = /(~?[A-Za-z_]\w*)\s*$/.exec(before);
  if (!match) return null;
  const qualified = /([A-Za-z_]\w*)\s*::\s*~?[A-Za-z_]\w*\s*$/.exec(before);
  const name = match[1];
  if (KEYWORDS.has(name) || name.startsWith('~')) return null;
  if (name === className || (qualified && qualified[1] === name)) return null;
  // A bare call such as `U8G2GL_SOMETHING(x)` with no return type is a macro use.
  if (!/[\w>*&\]]\s+[*&]*\s*(?:[\w:]+::)?~?\w+\s*$/.test(before) && !qualified) return { macroUse: name };
  return { name };
}

// scanCode
// Walks a file's code tracking braces and returns what it declares: in a header
// (kind 'header'), every public symbol; in a .cpp (kind 'source'), every function
// definition and every variable at file or namespace scope. Each entry is
// { name, line, kind, override? }; `unclassified` lists heads the scan could not
// read, so a gap is reported rather than silently passed.
//   text — the file's contents
//   kind — 'header' or 'source'
export function scanCode(text, kind) {
  const { code, defines } = splitPreprocessor(blankComments(text));
  const symbols = kind === 'header' ? [...defines] : [];
  const unclassified = [];
  // Scope stack: each frame is { type: 'ns'|'class'|'skip', name, access }.
  const stack = [{ type: 'ns', name: null, access: 'public' }];
  let head = '';
  let headStart = 0;
  const lineAt = (offset) => code.slice(0, offset).split('\n').length;
  const top = () => stack[stack.length - 1];
  const visible = () => stack.every((f) => f.type !== 'skip' && (f.type === 'ns' || f.access === 'public'));

  // Consume access labels (`public:`), updating the current class frame.
  const takeAccess = () => {
    for (;;) {
      const label = /^\s*(public|private|protected)\s*:(?!:)/.exec(head);
      if (!label) return;
      if (top().type === 'class') top().access = label[1];
      headStart += label[0].length;
      head = head.slice(label[0].length);
    }
  };

  const record = (name, offset, symbolKind, extra = {}) => {
    symbols.push({ name, line: lineAt(offset), kind: symbolKind, ...extra });
  };

  // classify — one finished declaration (ended by `;`) in the current scope.
  const declaration = (raw, offset) => {
    const decl = stripTemplates(raw).replace(/\s+/g, ' ').trim();
    if (!decl || /^(friend|using namespace|extern "C")\b/.test(decl)) return;
    if (/^(class|struct|union|enum)( class| struct)? [\w:]+$/.test(decl)) return; // forward declaration
    const frame = top();
    const inClass = frame.type === 'class';
    if (kind === 'header' && !visible()) return;
    const alias = /^using (\w+) =/.exec(decl) ?? /^typedef .*?\b(\w+)\s*(\[[^\]]*\])?$/.exec(decl)
      ?? /^typedef .*\(\s*\*\s*(\w+)\s*\)/.exec(decl);
    if (alias) {
      if (kind === 'header') record(alias[1], offset, 'type');
      return;
    }
    if (/^using [\w:]+::\w+$/.test(decl)) return; // using-declaration, e.g. `using base::set_x;`
    const fn = functionName(decl, inClass ? frame.name : null);
    if (fn && fn.name) {
      if (kind === 'header') record(fn.name, offset, 'function', { override: /\boverride\b/.test(decl) });
      return;
    }
    if (fn && fn.macroUse) return; // a macro invocation statement
    if (/\(/.test(decl) && !/=/.test(decl.split('(')[0])) {
      if (!fn) return; // constructor, destructor or operator: not required
    }
    // A variable or constant.
    if (inClass) return; // struct fields and data members: documented in place
    const variable = /([A-Za-z_]\w*)\s*(\[[^\]]*\])*\s*(=.*)?$/.exec(decl.split('=')[0].trim() + (decl.includes('=') ? ' =' : ''));
    if (variable && !KEYWORDS.has(variable[1])) {
      record(variable[1], offset, kind === 'header' ? 'constant' : 'variable');
      return;
    }
    unclassified.push({ line: lineAt(offset), text: decl.slice(0, 60) });
  };

  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i];
    if (ch === '{' && top().type === 'skip') {
      // Inside a body: braces only nest; nothing in here is a declaration.
      stack.push({ type: 'skip' });
      head = '';
      headStart = i + 1;
    } else if (ch === '{') {
      takeAccess();
      const raw = stripTemplates(head).replace(/\s+/g, ' ').trim();
      const offset = headStart + (head.length - head.trimStart().length);
      const cls = /(?:^|\s)(class|struct|union)\s+(?:alignas\([^)]*\)\s*)?(\w+)\b(?![^:]*\()/.exec(raw);
      const enm = /\benum\b(?:\s+(?:class|struct))?(?:\s+(\w+))?/.exec(raw);
      if (enm) {
        // An anonymous enum names no type; its enumerators are constants a header must list.
        if (kind === 'header' && visible() && enm[1]) record(enm[1], offset, 'type');
        stack.push({ type: 'skip' });
      } else if (cls && !/\(/.test(raw.slice(0, cls.index))) {
        if (kind === 'header' && visible()) record(cls[2], offset, 'type');
        stack.push({ type: 'class', name: cls[2], access: cls[1] === 'class' ? 'private' : 'public' });
      } else if (/^(inline\s+)?namespace\b/.test(raw) || /^extern "C"$/.test(raw)) {
        stack.push({ type: 'ns', name: null, access: 'public' });
      } else if (/=\s*$/.test(raw) || /^[^()]*\w\s*(\[[^\]]*\])*$/.test(raw) && !/\)\s*(const|override|final|noexcept|\s)*$/.test(raw)) {
        // An initialiser (`= {…}` or brace-init): skip it and keep the declaration open.
        let depth = 1;
        let j = i + 1;
        for (; j < code.length && depth > 0; j += 1) {
          if (code[j] === '{') depth += 1;
          else if (code[j] === '}') depth -= 1;
        }
        head += ' {} ';
        i = j - 1;
        continue;
      } else {
        // A function body, or something else with a body.
        const frame = top();
        const fn = functionName(raw, frame.type === 'class' ? frame.name : null);
        if (fn && fn.name) {
          if (kind === 'source' && frame.type === 'ns') record(fn.name, offset, 'function');
          if (kind === 'header' && visible()) {
            record(fn.name, offset, 'function', { override: /\boverride\b/.test(raw) });
          }
        } else if (!fn && raw && !/\(/.test(raw)) {
          unclassified.push({ line: lineAt(offset), text: raw.slice(0, 60) });
        }
        stack.push({ type: 'skip' });
      }
      head = '';
      headStart = i + 1;
    } else if (ch === '}') {
      if (stack.length > 1) stack.pop();
      head = '';
      headStart = i + 1;
    } else if (ch === ';') {
      takeAccess();
      if (top().type !== 'skip') {
        declaration(head, headStart + (head.length - head.trimStart().length));
      }
      head = '';
      headStart = i + 1;
    } else {
      head += ch;
      if (ch === ':' ) takeAccess();
    }
  }
  return { symbols, unclassified };
}

// checkFile
// Every finding for one runtime file. Each is { line, reason }.
//   path — repository-relative, with forward slashes, as `File:` states it
//   text — the file's contents
export function checkFile(path, text) {
  const findings = [];
  const kind = /\.cpp$/.test(path) ? 'source' : 'header';

  // --- Step 1: The block exists, with its mandatory fields ---
  const block = headerBlock(text);
  if (!block) return [{ line: 1, reason: 'no header block (documentation.md §1)' }];
  if (!/SPDX-License-Identifier:\s*MIT\b/.test(block.body)) findings.push({ line: 1, reason: 'header block has no SPDX-License-Identifier: MIT' });
  if (!/^\s*\*?\s*Purpose:/m.test(block.body)) findings.push({ line: 1, reason: 'header block has no Purpose:' });
  const file = /^\s*\*?\s*File:\s*(\S+)/m.exec(block.body);
  if (!file) findings.push({ line: 1, reason: 'header block has no File:' });
  else if (file[1] !== path) findings.push({ line: 1, reason: `File: says ${file[1]}, but the file is ${path}` });

  // --- Step 2: The summary section exists ---
  const summary = summaryNames(block.body, kind);
  if (!summary.found) {
    findings.push({ line: 1, reason: kind === 'header' ? 'no Exported …: summary' : 'no Implements: summary' });
  }
  for (const line of summary.lines) {
    const shorthand = /\b\w+\/\w+(\/\w+)*\s*\(/.exec(line);
    if (shorthand) findings.push({ line: 1, reason: `summary shorthand "${shorthand[0]})" — name each symbol in full` });
  }

  // --- Step 3: Every symbol the code declares is named in the summary ---
  const { symbols, unclassified } = scanCode(text, kind);
  const seen = new Set();
  for (const symbol of symbols) {
    const key = `${symbol.kind}:${symbol.name}`;
    if (seen.has(key)) continue; // overloads and repeated definitions: one finding
    seen.add(key);
    if (summary.found && !summary.names.has(symbol.name)) {
      findings.push({ line: symbol.line, reason: `${symbol.kind} ${symbol.name} is not in the ${kind === 'header' ? 'Exported' : 'Implements:'} summary` });
    } else if (summary.found && symbol.override) {
      const call = new RegExp(`\\b${symbol.name}\\s*\\(`);
      const tagged = summary.lines.some((line) => call.test(line) && /\[\w+\]/.test(line));
      if (!tagged) findings.push({ line: symbol.line, reason: `override ${symbol.name}() has no [base] tag in the summary` });
    }
  }
  for (const item of unclassified) {
    findings.push({ line: item.line, reason: `could not classify "${item.text}" — check it by hand` });
  }
  return findings.sort((a, b) => a.line - b.line);
}

// runtimeFiles
// The runtime's sources under src/, repository-relative with forward slashes, sorted.
//   root — the repository root (a parameter so tests can plant a tree)
export function runtimeFiles(root = REPO) {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (SOURCE_FILE.test(entry.name)) out.push(relative(root, full).split(sep).join('/'));
    }
  };
  for (const name of ROOTS) {
    const dir = join(root, name);
    if (existsSync(dir) && statSync(dir).isDirectory()) walk(dir);
  }
  return out.sort();
}

// main
// Checks the named files, or the whole runtime, and prints every finding.
function main(argv) {
  const report = argv.includes('--report');
  const named = argv.filter((arg) => arg !== '--report');
  const files = named.length > 0
    ? named.map((arg) => relative(REPO, resolve(arg)).split(sep).join('/'))
    : runtimeFiles();
  let total = 0;
  const dirty = new Set();
  for (const path of files) {
    for (const finding of checkFile(path, readFileSync(join(REPO, path), 'utf8'))) {
      process.stdout.write(`${path}:${finding.line}: ${finding.reason}\n`);
      total += 1;
      dirty.add(path);
    }
  }
  process.stdout.write(`check-source-headers: ${total} finding(s) in ${dirty.size} of ${files.length} file(s)${report && total ? ' (report only)' : ''}\n`);
  return total > 0 && !report ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main(process.argv.slice(2));
}
