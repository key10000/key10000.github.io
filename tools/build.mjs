// Static site builder for key10000.github.io
// Usage: node tools/build.mjs  (or `npm run build`)
//
// Sources live in src/, generated HTML is written to the repository root so
// GitHub Pages can serve it directly. No dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { site, posts } from '../src/posts.mjs';

const root = path.resolve(import.meta.dirname, '..');

const read = (rel) => {
  const abs = path.join(root, rel);
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8').trim() : '';
};

const write = (rel, contents) => {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, contents);
  console.log('  wrote', rel);
};

const esc = (s = '') =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const stripTags = (s = '') =>
  s
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const fmtDate = (iso) => iso.slice(0, 10).replaceAll('-', '.');

const readingMinutes = (html, lang) => {
  const text = stripTags(html);
  if (!text) return 1;
  if (lang === 'zh') {
    const han = (text.match(/[一-鿿]/g) || []).length;
    const latinWords = (text.replace(/[一-鿿]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
    return Math.max(1, Math.round(han / 400 + latinWords / 200));
  }
  const words = (text.match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(1, Math.round(words / 220));
};

const headingsOf = (html) => {
  const out = [];
  const re = /<h([23])\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;
  for (const m of html.matchAll(re)) {
    out.push({ level: Number(m[1]), id: m[2], text: stripTags(m[3]) });
  }
  return out;
};

const tocList = (headings, label) => {
  if (!headings.length) return '';
  const items = headings
    .map((h) => `<li class="lvl-${h.level}"><a href="#${h.id}">${esc(h.text)}</a></li>`)
    .join('\n');
  return `<p class="toc-k">${label}</p>
  <ol>${items}</ol>`;
};

const tocHtml = (zhHeadings, enHeadings) => {
  if (!zhHeadings.length && !enHeadings.length) return '';
  return `<nav class="toc" aria-label="本页目录 / On this page">
  <div class="zh-only">${tocList(zhHeadings, '本页目录')}</div>
  <div class="en-only">${tocList(enHeadings, 'On this page')}</div>
</nav>`;
};

const LANG_EARLY = `try{var s=localStorage.getItem('lang');var n=(navigator.language||'zh').toLowerCase();var l=s||(n.indexOf('zh')===0?'zh':'en');if(l==='en')document.documentElement.lang='en';}catch(e){}`;

const GITHUB_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`;

const ARROW_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M5 12h13M13 6l6 6-6 6"/></svg>`;

function header() {
  return `<header class="top wrap">
  <a class="mark" href="/">key10000</a>
  <nav aria-label="主导航 / Main">
    <a href="/archives/"><span class="zh-only">文章</span><span class="en-only">Writing</span></a>
    <a href="/about/"><span class="zh-only">关于</span><span class="en-only">About</span></a>
    <a class="ico" href="${site.github}" target="_blank" rel="noopener" aria-label="GitHub">${GITHUB_ICON}</a>
    <span class="lang" role="group" aria-label="语言 / Language">
      <button type="button" data-l="zh" aria-pressed="true">中</button><button type="button" data-l="en" aria-pressed="false">EN</button>
    </span>
  </nav>
</header>`;
}

function footer() {
  return `<footer class="foot">
  <div class="wrap">
    <div class="foot-in">
      <span>© 2026 key10000</span>
      <nav aria-label="页脚 / Footer">
        <a href="/archives/"><span class="zh-only">文章</span><span class="en-only">Writing</span></a>
        <a href="/about/"><span class="zh-only">关于</span><span class="en-only">About</span></a>
        <a href="${site.github}" target="_blank" rel="noopener">GitHub</a>
      </nav>
    </div>
  </div>
</footer>`;
}

const lightbox = `<dialog id="lightbox" aria-label="图片预览 / Image preview">
  <button type="button" class="lb-close" aria-label="关闭 / Close">×</button>
  <img alt="">
</dialog>`;

function layout({ pageTitleZh, pageTitleEn, descZh, descEn, canonicalPath, bodyClass = '', content }) {
  const canonical = site.url + encodeURI(canonicalPath);
  const title = pageTitleZh;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(descZh)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(descZh)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:site_name" content="${site.name}">
<meta property="og:locale" content="zh_CN">
<meta property="og:image" content="${site.url}/images/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="key10000 — 红队 · 漏洞挖掘 · LLM 自动化渗透">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/images/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/images/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="/images/icon-180.png">
<link rel="stylesheet" href="/assets/site.css">
<script>${LANG_EARLY}</script>
</head>
<body class="${bodyClass}" data-title-zh="${esc(pageTitleZh)}" data-title-en="${esc(pageTitleEn)}">
<a class="skip" href="#main"><span class="zh-only">跳到主内容</span><span class="en-only">Skip to content</span></a>
<div class="fx" aria-hidden="true"></div>
${header()}
<main id="main" class="wrap">
${content}
</main>
${footer()}
${lightbox}
<script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

const postRows = (list) =>
  list
    .map(
      (p) => `<li class="post-item">
  <a class="post-row" href="${p.url}">
    <time datetime="${p.date}">${fmtDate(p.date)}</time>
    <span class="pr-title"><span class="zh-only">${esc(p.title.zh)}</span><span class="en-only">${esc(p.title.en)}</span></span>
    <span class="pr-sum"><span class="zh-only">${esc(p.summary.zh)}</span><span class="en-only">${esc(p.summary.en)}</span></span>
    <span class="pr-arrow">${ARROW_ICON}</span>
  </a>
</li>`
    )
    .join('\n');

function homePage() {
  const sorted = [...posts].sort((a, b) => b.date.localeCompare(a.date));
  const content = `<nav class="spy" aria-label="页面位置 / Sections">
  <a href="#top" aria-label="顶部 / Top"></a>
  <a href="#writing" aria-label="文章 / Writing"></a>
  <a href="#about" aria-label="关于 / About"></a>
</nav>

<section class="hero" id="top">
  <div class="poem">
    <h1 class="state">
      <span class="zh-only">红队 · 漏洞挖掘<br>LLM 自动化渗透</span>
      <span class="en-only">Red teaming · Vulnerability research<br>LLM-driven offense</span>
    </h1>
    <p class="cite"><span class="zh-only">自我探索，无限进步</span><span class="en-only">Self-exploring. Boundless. Infinite progress.</span></p>
  </div>
  <p class="lede">
    <span class="zh-only">研究 AI 增强的红队攻防。记录红队、漏洞挖掘与 LLM 自动化渗透的实践。常用 Go、Java、Python、C#。</span>
    <span class="en-only">Research on AI-enhanced red team attack and defense. Notes on red teaming, vulnerability research, and LLM-driven offense. Mostly Go, Java, Python, and C#.</span>
  </p>
  <div class="focus">
    <div class="focus-item">
      <b><span class="zh-only">红队</span><span class="en-only">Red team</span></b>
      <span><span class="zh-only">从攻击者视角审视系统</span><span class="en-only">Seeing systems through an attacker's eyes</span></span>
    </div>
    <div class="focus-item">
      <b><span class="zh-only">漏洞挖掘</span><span class="en-only">Vulnerability research</span></b>
      <span><span class="zh-only">在代码与配置中寻找薄弱点</span><span class="en-only">Finding weak points in code and configuration</span></span>
    </div>
    <div class="focus-item">
      <b><span class="zh-only">LLM 自动化渗透</span><span class="en-only">LLM-driven offense</span></b>
      <span><span class="zh-only">编写并打磨渗透测试智能体</span><span class="en-only">Building and refining pentest agents</span></span>
    </div>
  </div>
</section>

<section class="sec" id="writing">
  <div class="sec-h">
    <h2><span class="zh-only">文章</span><span class="en-only">Writing</span></h2>
    <p><span class="zh-only">${sorted.length} 篇 · 2025 至今</span><span class="en-only">${sorted.length} posts · since 2025</span></p>
  </div>
  <ul class="post-list">
${postRows(sorted)}
  </ul>
  <p class="more"><a href="/archives/"><span class="zh-only">查看全部文章</span><span class="en-only">All writing</span> <span class="arrow">→</span></a></p>
</section>

<section class="sec" id="about">
  <div class="sec-h">
    <h2><span class="zh-only">关于</span><span class="en-only">About</span></h2>
    <p>key10000</p>
  </div>
  <div class="about">
    <div class="about-txt">
      <p class="zh-only">key10000。关注红队、漏洞挖掘与 LLM 自动化渗透，日常用 Go、Java、Python 和 C# 写东西。</p>
      <p class="en-only">key10000. Focused on red teaming, vulnerability research, and LLM-driven offense; writes mostly in Go, Java, Python, and C#.</p>
      <p class="zh-only muted">这里放一些工作记录与踩坑笔记，写给自己，也希望对别人有用。</p>
      <p class="en-only muted">A place for working notes and lessons learned — written for myself, useful to others if it happens to be.</p>
    </div>
    <dl class="links">
      <dt>GitHub</dt><dd><a href="${site.github}" target="_blank" rel="noopener">key10000 ${ARROW_ICON}</a></dd>
      <dt><span class="zh-only">文章</span><span class="en-only">Writing</span></dt><dd><a href="/archives/"><span class="zh-only">全部文章</span><span class="en-only">All posts</span> ${ARROW_ICON}</a></dd>
    </dl>
  </div>
</section>`;

  return layout({
    pageTitleZh: 'key10000 — 红队 · 漏洞挖掘 · LLM 自动化渗透',
    pageTitleEn: 'key10000 — Red teaming, vulnerability research, LLM-driven offense',
    descZh: site.description.zh,
    descEn: site.description.en,
    canonicalPath: '/',
    bodyClass: 'page-home',
    content,
  });
}

function archivesPage() {
  const sorted = [...posts].sort((a, b) => b.date.localeCompare(a.date));
  const years = [...new Set(sorted.map((p) => p.date.slice(0, 4)))];
  const groups = years
    .map(
      (year) => `<div class="year-group">
  <h2 class="year">${year}</h2>
  <ul class="post-list">
${postRows(sorted.filter((p) => p.date.startsWith(year)))}
  </ul>
</div>`
    )
    .join('\n');

  const content = `<section class="page-head">
  <p class="kicker"><span class="zh-only">归档</span><span class="en-only">Archive</span></p>
  <h1><span class="zh-only">全部文章</span><span class="en-only">All writing</span></h1>
  <p class="page-lede"><span class="zh-only">共 ${sorted.length} 篇，按年份排列。</span><span class="en-only">${sorted.length} posts, grouped by year.</span></p>
</section>
${groups}`;

  return layout({
    pageTitleZh: '文章归档 — key10000',
    pageTitleEn: 'Archive — key10000',
    descZh: 'key10000 的全部文章：红队、漏洞挖掘、LLM 自动化渗透。',
    descEn: 'All posts by key10000 on red teaming, vulnerability research, and LLM-driven offense.',
    canonicalPath: '/archives/',
    bodyClass: 'page-archives',
    content,
  });
}

function aboutPage() {
  const content = `<section class="page-head">
  <p class="kicker"><span class="zh-only">关于</span><span class="en-only">About</span></p>
  <h1>key10000</h1>
  <p class="page-lede">
    <span class="zh-only">红队、漏洞挖掘、LLM 自动化渗透。</span>
    <span class="en-only">Red teaming, vulnerability research, and LLM-driven offense.</span>
  </p>
</section>

<blockquote class="manifesto">
  <p class="mf-zh">自我探索，无限进步</p>
  <p class="mf-en">Self-exploring. Boundless. Infinite progress.</p>
  <p class="mf-research">Research on AI-enhanced red team attack and defense.</p>
</blockquote>

<div class="prose about-page">
  <p class="zh-only">这是 key10000。工作集中在红队与漏洞挖掘，也做自动化渗透测试智能体的开发，因此开始接触并微调 LLM。</p>
  <p class="en-only">This is key10000. My work centers on red teaming and vulnerability research; I also build automated penetration-testing agents, which is how I got into fine-tuning LLMs.</p>
  <p class="zh-only">平时常用的语言是 Go、Java、Python 和 C#。这个站点用来记录过程中的实践、踩坑和复盘。</p>
  <p class="en-only">The languages I use most are Go, Java, Python, and C#. This site is where I record the practice, pitfalls, and post-mortems along the way.</p>
  <h2 id="links"><span class="zh-only">链接</span><span class="en-only">Links</span></h2>
  <ul class="link-list">
    <li><span>GitHub</span><a href="${site.github}" target="_blank" rel="noopener">github.com/key10000</a></li>
  </ul>
</div>`;

  return layout({
    pageTitleZh: '关于 — key10000',
    pageTitleEn: 'About — key10000',
    descZh: '关于 key10000：红队、漏洞挖掘、LLM 自动化渗透。',
    descEn: 'About key10000: red teaming, vulnerability research, and LLM-driven offense.',
    canonicalPath: '/about/',
    bodyClass: 'page-about',
    content,
  });
}

function postPage(post, index, sorted) {
  const zh = read(post.body.zh);
  const en = read(post.body.en);
  const newer = sorted[index - 1];
  const older = sorted[index + 1];
  const zhMinutes = readingMinutes(zh, 'zh');
  const enMinutes = readingMinutes(en, 'en');

  const pagerLink = (p, dir) => {
    if (!p) return '<span class="pager-empty"></span>';
    const label =
      dir === 'newer'
        ? '<span class="zh-only">较新一篇</span><span class="en-only">Newer</span>'
        : '<span class="zh-only">较早一篇</span><span class="en-only">Older</span>';
    return `<a class="pager-link ${dir}" href="${p.url}">
  <span class="pager-label">${label}</span>
  <span class="pager-title"><span class="zh-only">${esc(p.title.zh)}</span><span class="en-only">${esc(p.title.en)}</span></span>
</a>`;
  };

  const content = `<div class="progress" aria-hidden="true"></div>
<article class="article">
  <header class="article-head">
    <a class="back" href="/archives/">← <span class="zh-only">全部文章</span><span class="en-only">All writing</span></a>
    <p class="kicker"><span class="zh-only">笔记</span><span class="en-only">Notes</span></p>
    <h1><span class="zh-only">${esc(post.title.zh)}</span><span class="en-only">${esc(post.title.en)}</span></h1>
    <p class="standfirst"><span class="zh-only">${esc(post.summary.zh)}</span><span class="en-only">${esc(post.summary.en)}</span></p>
    <div class="art-meta">
      <time datetime="${post.date}">${fmtDate(post.date)}</time>${
        zh || en
          ? `
      <span aria-hidden="true">·</span>
      <span class="zh-only">约 ${zhMinutes} 分钟</span><span class="en-only">${enMinutes} min read</span>`
          : ''
      }
    </div>
  </header>
  <div class="article-wrap">
    <div class="prose">
      <div class="zh-only">${zh || '<p class="empty-note">（这篇文章没有正文。）</p>'}</div>
      <div class="en-only">${en || '<p class="empty-note">(This post has no body.)</p>'}</div>
    </div>
    <aside class="toc-col">
      ${tocHtml(headingsOf(zh), headingsOf(en))}
    </aside>
  </div>
  <nav class="pager" aria-label="文章导航 / Post navigation">
    ${pagerLink(older, 'older')}
    ${pagerLink(newer, 'newer')}
  </nav>
</article>`;

  return layout({
    pageTitleZh: `${post.title.zh} — key10000`,
    pageTitleEn: `${post.title.en} — key10000`,
    descZh: post.summary.zh,
    descEn: post.summary.en,
    canonicalPath: post.url,
    bodyClass: 'page-post',
    content,
  });
}

function notFoundPage() {
  const content = `<section class="page-head notfound">
  <p class="kicker">404</p>
  <h1><span class="zh-only">页面不存在</span><span class="en-only">Page not found</span></h1>
  <p class="page-lede"><span class="zh-only">这个地址没有对应的内容，可能已经移动或被删除。</span><span class="en-only">Nothing lives at this address — it may have moved or been removed.</span></p>
  <p class="more"><a href="/"><span class="zh-only">返回首页</span><span class="en-only">Back home</span> <span class="arrow">→</span></a></p>
</section>`;

  return layout({
    pageTitleZh: '页面不存在 — key10000',
    pageTitleEn: 'Page not found — key10000',
    descZh: '404 — 页面不存在。',
    descEn: '404 — page not found.',
    canonicalPath: '/404.html',
    bodyClass: 'page-404',
    content,
  });
}

function sitemap(sorted) {
  const urls = [
    { loc: '/', lastmod: sorted[0]?.date.slice(0, 10) },
    { loc: '/archives/', lastmod: sorted[0]?.date.slice(0, 10) },
    { loc: '/about/', lastmod: sorted[0]?.date.slice(0, 10) },
    ...sorted.map((p) => ({ loc: p.url, lastmod: p.date.slice(0, 10) })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url><loc>${esc(site.url + encodeURI(u.loc))}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`
  )
  .join('\n')}
</urlset>
`;
}

// ---- build ----------------------------------------------------------------

console.log('Building site…');

const sorted = [...posts].sort((a, b) => b.date.localeCompare(a.date));

// Validate content before touching output. English may be absent until the
// translation workflow runs; it renders as an empty page in the meantime.
for (const p of sorted) {
  if (!fs.existsSync(path.join(root, p.body.zh))) {
    throw new Error(`Missing Chinese body for ${p.id}: ${p.body.zh}`);
  }
  if (!fs.existsSync(path.join(root, p.body.en))) {
    console.warn(`  warning: no English body for ${p.id}; run tools/translate.mjs`);
  }
}

write('index.html', homePage());
write('archives/index.html', archivesPage());
write('about/index.html', aboutPage());
sorted.forEach((p, i) => write(path.join(p.url, 'index.html'), postPage(p, i, sorted)));
write('404.html', notFoundPage());
write('sitemap.xml', sitemap(sorted));
write('.nojekyll', '');

console.log('Done.');
