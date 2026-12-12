# 开发与维护

纯静态站点，构建脚本零依赖，构建产物直接放在仓库根目录，由 GitHub Pages 原样提供。

## 目录

```
src/
  posts.mjs                    # 站点信息 + 扫描 content/ 生成文章索引
  content/<id>/meta.json       # 标题、摘要（中/英）、日期、URL
  content/<id>/zh.html         # 文章正文（中文）
  content/<id>/en.html         # 文章正文（英文，可自动生成）
tools/build.mjs                # 构建脚本
tools/translate.mjs            # 调 GitHub Models 生成英文
.github/workflows/translate.yml# 推送中文正文后自动翻译并重建
assets/site.css                # 全站样式
assets/site.js                 # 交互：语言切换、点阵光效、目录高亮、图片灯箱等
images/                        # 图标与社交预览图
index.html  en/  archives/  about/  2025/.../    # 构建产物（勿手改）
```

文章正文是 HTML 片段（不含 `<html>`/`<body>`），常规的 `h2`、`h3`、`p`、`ul`、`table` 都可以直接写。代码块用：

```html
<figure class="code" data-lang="bash"><pre><code>echo hello</code></pre></figure>
```

截图用：

```html
<figure class="shot"><img src="./assets/xxx.png" alt="说明" loading="lazy"></figure>
```

## 构建

需要 Node 20.11+（构建脚本用到 `import.meta.dirname`）。

```bash
npm run build        # 等同于 node tools/build.mjs
```

脚本会生成：

- `/index.html`、`/archives/index.html`、`/about/index.html`
- 每篇文章对应的旧 URL，例如 `/2025/12/07/mac微调llm/`
- `/404.html`、`/sitemap.xml`、`/.nojekyll`

构建是幂等的，可以随时重跑。改样式只需编辑 `assets/site.css`。

## 新增文章

1. 在 `src/content/` 下新建目录，例如 `my-post/`。
2. 写 `meta.json`，至少填中文标题和摘要；英文可以留空，Actions 会补：
   ```json
   {
     "id": "my-post",
     "url": "/2026/01/01/my-post/",
     "date": "2026-01-01T00:00:00.000Z",
     "title": { "zh": "标题", "en": "" },
     "summary": { "zh": "摘要", "en": "" }
   }
   ```
3. 写 `zh.html` 正文；`en.html` 可以不存在。
4. 提交并推送 `zh.html`，`Translate posts` workflow 会自动生成英文、重建静态页并提交回 `main`。
5. 也可以本地运行：

   ```bash
   GITHUB_TOKEN=$(gh auth token) node tools/translate.mjs --post my-post
   npm run build
   ```

建议保持 `url` 与日期目录一致；已发布文章的 `url` 不要改，以免旧链接失效。

## 自动翻译（GitHub Actions）

[.github/workflows/translate.yml](.github/workflows/translate.yml) 在 `src/content/**/zh.html` 有推送时运行：

- 用仓库自带的 `GITHUB_TOKEN` 调用 [GitHub Models](https://docs.github.com/en/github-models)，**不需要申请额外的 API key**；
- 生成英文正文和英文标题/摘要，保留代码块、图片路径和标题锚点；
- 重新运行 `tools/build.mjs`，把生成结果提交回 `main`；
- 默认**不覆盖已存在的 `en.html`**，避免冲掉手工润色的译文；需要重新生成时，在 Actions 页面手动运行 workflow 并勾选 `force`，或指定 `post` 只翻某篇。

本地直接调用 GitHub Models 时，token 需要 `models: read` 权限：

```bash
gh auth refresh -s models:read
GITHUB_TOKEN=$(gh auth token) node tools/translate.mjs --force
```

模型默认 `openai/gpt-4o-mini`，可用 `TRANSLATE_MODEL` 环境变量覆盖。GitHub Models 有免费额度与频率限制，失败会自动重试。

> 如果 `main` 启用了分支保护，默认的 `GITHUB_TOKEN` 可能无法直接 push；需要在分支规则里允许 GitHub Actions 推送，或把最后一步改成开 PR。

## 设计说明

- 浅灰“展墙”底色 + 近黑文字 + 信号橙强调色，深色模式跟随系统。
- 全站中/英双语，中文在 `/`，英文在 `/en/`；右上角切换会跳转到对应语言的同一页面。
- 中文页在浏览器语言为英文（或之前选过 EN）时会自动跳到对应的 `/en/` 地址；爬虫不做跳转。选择记录在 `localStorage`。
- 首页点阵背景会跟随鼠标点亮；文章页有目录高亮、阅读进度条、图片灯箱。
- 字体使用系统字体，不加载外部资源。
- 尊重 `prefers-reduced-motion`：关闭滚动动效与文字解码动画。

## SEO

构建时自动生成：

- 每页独立的 title/description/canonical、OG/Twitter 卡片、`robots` meta
- JSON-LD：WebSite、Person、BlogPosting、CollectionPage
- 中文页与 `/en/` 英文页互相声明 `hreflang`，`x-default` 指向中文
- `robots.txt` 与带 hreflang 的 `sitemap.xml`
- 文章图片自动写入 `width`/`height` 和 `decoding="async"`，减少 CLS
- 文章截图使用 WebP（约 2.3MB），原 PNG 保留作回退和尺寸来源
- 爬虫 UA 固定中文视图，避免 Googlebot 被自动跳转到英文

还需要手动完成：

- 在 Google Search Console / Bing Webmaster 验证站点，提交 `https://key10000.github.io/sitemap.xml`
- 可选：为截图生成多尺寸 `srcset`，进一步改善慢速网络下的 LCP

## 部署

当前仓库根目录就是发布目录（`main` 分支）。构建后提交并推送即可：

```bash
npm run build
git add -A
git commit -m "Update site"
git push
```

旧的 Hexo 主题资源（`css/`、`js/`、`lib/`、`fancybox/`）已移除；历史版本仍保留在 git 历史中。
