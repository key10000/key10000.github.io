// Generate English article bodies and metadata with GitHub Models.
//
// Usage:
//   node tools/translate.mjs                 # translate posts missing English
//   node tools/translate.mjs --post mac-llm  # one post
//   node tools/translate.mjs --force         # overwrite existing English
//
// Auth: GITHUB_TOKEN (in Actions this is automatic; locally use a token with
// the `models: read` permission). No other API key is required.
//
// Env overrides (also used by tests):
//   TRANSLATE_API_URL       default https://models.github.ai/inference/chat/completions
//   TRANSLATE_MODEL         default openai/gpt-4o-mini
//   TRANSLATE_CONTENT_DIR   default src/content

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const contentDir = path.resolve(root, process.env.TRANSLATE_CONTENT_DIR || 'src/content');
const apiUrl = process.env.TRANSLATE_API_URL || 'https://models.github.ai/inference/chat/completions';
const model = process.env.TRANSLATE_MODEL || 'openai/gpt-4o-mini';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

const args = process.argv.slice(2);
const force = args.includes('--force');
const dryRun = args.includes('--dry-run');
const requested = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--post' && args[i + 1]) requested.push(args[++i]);
}

if (!dryRun && !token) {
  console.error('Missing GITHUB_TOKEN (needs the models: read permission).');
  process.exit(1);
}

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const write = (file, text) => fs.writeFileSync(file, text);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function chat(messages, { maxTokens = 8192, temperature = 0.2 } = {}) {
  if (dryRun) return '';
  const payload = { model, messages, temperature, max_tokens: maxTokens };

  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (attempt === 3) throw err;
      await sleep([2000, 5000, 10000][attempt]);
      continue;
    }

    if (!res.ok) {
      // Do not echo the response body: it can contain prompt text in logs.
      const err = new Error(`GitHub Models request failed (HTTP ${res.status})`);
      if ([429, 500, 502, 503, 504].includes(res.status) && attempt < 3) {
        await sleep([2000, 5000, 10000][attempt]);
        continue;
      }
      throw err;
    }

    const data = await res.json();
    return data?.choices?.[0]?.message?.content || '';
  }
  throw new Error('GitHub Models request failed after retries');
}

function stripFences(text) {
  let s = text.trim();
  s = s.replace(/^```(?:html|json)?\s*/i, '').replace(/\s*```$/i, '');
  const body = s.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (body) s = body[1];
  s = s.replace(/<!doctype[^>]*>/gi, '').replace(/<\/?html[^>]*>/gi, '');
  return s.trim();
}

function codeBlocks(html) {
  const re = /<figure[^>]*class="[^"]*\bcode\b[^"]*"[^>]*>[\s\S]*?<\/figure>/g;
  return [...html.matchAll(re)].map((m) => m[0]);
}

function imageSrcs(html) {
  return [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
}

// Code blocks must stay byte-for-byte identical. If the model altered one,
// put the original block back in the same position.
function restoreCodeBlocks(source, output) {
  const sourceBlocks = codeBlocks(source);
  const outputBlocks = codeBlocks(output);
  if (sourceBlocks.length !== outputBlocks.length) {
    throw new Error(`code block count changed: ${sourceBlocks.length} -> ${outputBlocks.length}`);
  }
  let i = 0;
  return output.replace(/<figure[^>]*class="[^"]*\bcode\b[^"]*"[^>]*>[\s\S]*?<\/figure>/g, () => sourceBlocks[i++]);
}

// Both languages live in the same document, so English heading ids need a
// prefix to avoid duplicate ids (and to keep the TOC working).
function prefixHeadingIds(html) {
  const ids = new Map();
  let auto = 0;
  const withIds = html.replace(/<h([2-4])([^>]*)>/g, (match, tag, attrs) => {
    const idMatch = attrs.match(/\bid="([^"]+)"/);
    if (idMatch) {
      const oldId = idMatch[1];
      const newId = oldId.startsWith('en-') ? oldId : `en-${oldId}`;
      ids.set(oldId, newId);
      ids.set(newId, newId);
      if (newId !== oldId) attrs = attrs.replace(idMatch[0], `id="${newId}"`);
    } else {
      const newId = `en-auto-${++auto}`;
      attrs = `${attrs} id="${newId}"`;
    }
    return `<h${tag}${attrs}>`;
  });
  return withIds.replace(/href="#([^"]+)"/g, (match, id) => {
    const mapped = ids.get(id) || (id.startsWith('en-') ? id : `en-${id}`);
    return `href="#${mapped}"`;
  });
}

function validate(source, output) {
  if (!output || output.length < source.length * 0.3) {
    throw new Error('translation is suspiciously short');
  }
  if (!/<(p|h[2-4]|ul|ol|table)\b/i.test(output)) {
    throw new Error('translation does not look like an HTML fragment');
  }
  const srcImages = imageSrcs(source);
  const outImages = imageSrcs(output);
  if (srcImages.length !== outImages.length || srcImages.some((src, i) => src !== outImages[i])) {
    throw new Error(`image tags changed: ${srcImages.length} -> ${outImages.length}`);
  }
}

const HTML_SYSTEM = `You are a professional Simplified Chinese to English technical translator and careful HTML editor.
Translate the article HTML fragment into natural, concise technical English, keeping the author's first-person voice.

Hard rules:
- Output ONLY the translated HTML fragment. No markdown fences, no commentary, no <html>/<body> wrapper.
- Preserve every HTML tag, attribute, class, id, href, src, data-* value and the overall structure exactly.
- Never translate or modify anything inside <pre>, <code>, <script>, <style>, or <figure class="code"> blocks. Code, commands, SQL, paths and identifiers stay byte-for-byte as they are.
- Never translate URLs, image paths, file names, or HTML attribute values (including alt).
- Keep heading ids exactly as provided. The pipeline will prefix them.
- Translate only visible prose, headings, list items, table cells and figcaption text.
- Do not add or remove sections, images, tables or code blocks.`;

const META_SYSTEM = `Translate the given Chinese blog title and summary into concise, idiomatic English.
Return strict JSON only: {"title": "...", "summary": "..."}.
No markdown, no extra keys, no commentary.`;

async function translatePost(dir) {
  const metaPath = path.join(dir, 'meta.json');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const zhPath = path.join(dir, 'zh.html');
  const enPath = path.join(dir, 'en.html');
  const zh = read(zhPath).trim();
  const en = read(enPath).trim();

  const needsBody = zh.length > 0 && (force || !en);
  const needsMeta = force || !meta.title?.en?.trim() || !meta.summary?.en?.trim();

  if (!needsBody && !needsMeta) {
    console.log(`- ${meta.id}: up to date, skipped`);
    return false;
  }

  let body = en;
  if (needsBody) {
    if (dryRun) {
      console.log(`- ${meta.id}: would translate body (${zh.length} chars)`);
    } else {
      console.log(`- ${meta.id}: translating body (${zh.length} chars)`);
      const raw = await chat([
        { role: 'system', content: HTML_SYSTEM },
        { role: 'user', content: `Translate this HTML fragment:\n\n${zh}` },
      ]);
      body = restoreCodeBlocks(zh, stripFences(raw));
      body = prefixHeadingIds(body);
      validate(zh, body);
      write(enPath, body.trim() + '\n');
      console.log(`  wrote ${path.relative(root, enPath)}`);
    }
  }

  if (needsMeta) {
    if (dryRun) {
      console.log(`- ${meta.id}: would translate title/summary`);
    } else {
      console.log(`- ${meta.id}: translating title/summary`);
      const raw = await chat(
        [
          { role: 'system', content: META_SYSTEM },
          { role: 'user', content: JSON.stringify({ title: meta.title.zh, summary: meta.summary.zh }) },
        ],
        { maxTokens: 1000 }
      );
      const cleaned = stripFences(raw);
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start < 0 || end < start) throw new Error('metadata translation is not JSON');
      const parsed = JSON.parse(cleaned.slice(start, end + 1));
      if (!parsed.title || !parsed.summary) throw new Error('metadata translation is missing fields');
      meta.title.en = String(parsed.title).trim();
      meta.summary.en = String(parsed.summary).trim();
      write(metaPath, JSON.stringify(meta, null, 2) + '\n');
      console.log(`  wrote ${path.relative(root, metaPath)}`);
    }
  }

  return true;
}

// ---- main -----------------------------------------------------------------

const dirs = fs
  .readdirSync(contentDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => path.join(contentDir, d.name))
  .filter((dir) => fs.existsSync(path.join(dir, 'meta.json')));

const targets = requested.length
  ? dirs.filter((dir) => {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
      return requested.includes(meta.id);
    })
  : dirs;

if (!targets.length) {
  console.error(requested.length ? `No posts matched: ${requested.join(', ')}` : 'No posts found.');
  process.exit(1);
}

let changed = 0;
let failed = 0;
for (const dir of targets) {
  try {
    if (await translatePost(dir)) changed++;
  } catch (err) {
    failed++;
    console.error(`! ${path.basename(dir)}: ${err.message}`);
  }
}

console.log(`Done. ${changed} changed, ${failed} failed, ${targets.length - changed - failed} skipped.`);
if (failed) process.exit(1);
