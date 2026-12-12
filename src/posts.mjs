// Site config + post index.
// Each post lives in src/content/<id>/ with meta.json, zh.html and en.html.

import fs from 'node:fs';
import path from 'node:path';

export const site = {
  name: 'key10000',
  url: 'https://key10000.github.io',
  description: {
    zh: '红队 · 漏洞挖掘 · LLM 自动化渗透',
    en: 'Red teaming · Vulnerability research · LLM-driven offense',
  },
  github: 'https://github.com/key10000',
};

const contentDir = path.join(import.meta.dirname, 'content');

export const posts = fs
  .readdirSync(contentDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    const metaPath = path.join(contentDir, d.name, 'meta.json');
    if (!fs.existsSync(metaPath)) return null;
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    return {
      ...meta,
      body: {
        zh: `src/content/${d.name}/zh.html`,
        en: `src/content/${d.name}/en.html`,
      },
    };
  })
  .filter(Boolean)
  .sort((a, b) => b.date.localeCompare(a.date));
