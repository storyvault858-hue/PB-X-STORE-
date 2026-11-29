import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const outDir = path.join(rootDir, 'infinityfree');

if (!fs.existsSync(distIndexPath)) {
  console.error('dist/index.html not found. Run "vite build" first.');
  process.exit(1);
}

let html = fs.readFileSync(distIndexPath, 'utf8');

function resolveDistAsset(href) {
  const clean = href.replace(/^\.?\//, '').split('?')[0].split('#')[0];
  return path.join(distDir, clean);
}

// 1. Inline favicon SVG as data URI so uploading ONLY index.html keeps the black PB icon
const pbIconPath = path.join(distDir, 'pb-icon.svg');
if (fs.existsSync(pbIconPath)) {
  const svgBase64 = fs.readFileSync(pbIconPath).toString('base64');
  const dataUri = `data:image/svg+xml;base64,${svgBase64}`;
  html = html.replace(/href="\/?pb-icon\.svg"/g, `href="${dataUri}"`);
}

// 2. Inline all local built stylesheets (<link rel="stylesheet" ... href="/assets/...">)
html = html.replace(
  /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*\/?>/gi,
  (fullMatch, href) => {
    if (/^https?:\/\//i.test(href) || href.startsWith('//')) {
      return fullMatch;
    }
    const cssPath = resolveDistAsset(href);
    if (!fs.existsSync(cssPath)) {
      return fullMatch;
    }
    const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style>${css}</style>`;
  }
);

// Also catch <link href="..." rel="stylesheet"> attribute ordering
html = html.replace(
  /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']stylesheet["'][^>]*\/?>/gi,
  (fullMatch, href) => {
    if (/^https?:\/\//i.test(href) || href.startsWith('//')) {
      return fullMatch;
    }
    const cssPath = resolveDistAsset(href);
    if (!fs.existsSync(cssPath)) {
      return fullMatch;
    }
    const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style>${css}</style>`;
  }
);

// 3. Remove modulepreload links for local chunks (since JS is inlined directly)
html = html.replace(
  /<link\b[^>]*\brel=["']modulepreload["'][^>]*\bhref=["'](?!https?:\/\/)[^"']+["'][^>]*\/?>\s*/gi,
  ''
);

// 4. Inline all local built JS bundles (<script type="module" ... src="/assets/..."></script>)
html = html.replace(
  /<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi,
  (fullMatch, beforeSrc, src, afterSrc) => {
    if (/^https?:\/\//i.test(src) || src.startsWith('//')) {
      return fullMatch;
    }
    const jsPath = resolveDistAsset(src);
    if (!fs.existsSync(jsPath)) {
      return fullMatch;
    }
    const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
    const isModule = /type=["']module["']/i.test(beforeSrc + afterSrc);
    return isModule
      ? `<script type="module">${js}</script>`
      : `<script>${js}</script>`;
  }
);

// 5. Write self-contained single-file InfinityFree bundle into /infinityfree/
fs.mkdirSync(outDir, { recursive: true });
const outIndexPath = path.join(outDir, 'index.html');
fs.writeFileSync(outIndexPath, html, 'utf8');

// Write helpful .htaccess for InfinityFree Apache hosting (clean cache & UTF-8)
const htaccess = `AddDefaultCharset UTF-8
DirectoryIndex index.html

<IfModule mod_headers.c>
  <FilesMatch "\\.(html)$">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
    Header set Pragma "no-cache"
    Header set Expires "0"
  </FilesMatch>
</IfModule>
`;
fs.writeFileSync(path.join(outDir, '.htaccess'), htaccess, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built self-contained InfinityFree website -> infinityfree/index.html (${sizeKb} KB)`);
