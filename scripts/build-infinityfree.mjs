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

// 2. Inline all local built stylesheets inside <head>
const inlineStyles = [];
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
    inlineStyles.push(`<style>${css}</style>`);
    return '';
  }
);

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
    inlineStyles.push(`<style>${css}</style>`);
    return '';
  }
);

// 3. Remove modulepreload links for local chunks
html = html.replace(
  /<link\b[^>]*\brel=["']modulepreload["'][^>]*\bhref=["'](?!https?:\/\/)[^"']+["'][^>]*\/?>\s*/gi,
  ''
);

// 4. Extract all local built JS bundles so we inject them AFTER <div id="root"></div> before </body>
const inlineScripts = [];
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
    inlineScripts.push(
      isModule ? `<script type="module">${js}</script>` : `<script>${js}</script>`
    );
    return '';
  }
);

// Inject styles cleanly right before </head>
if (inlineStyles.length > 0) {
  html = html.replace('</head>', () => `${inlineStyles.join('\n')}\n  </head>`);
}

// Inject module script cleanly right before </body> (strictly AFTER <div id="root"></div>)
if (inlineScripts.length > 0) {
  html = html.replace('</body>', () => `    ${inlineScripts.join('\n')}\n  </body>`);
}

// 5. Write clean InfinityFree hosting files into /infinityfree/
fs.mkdirSync(outDir, { recursive: true });
const outIndexPath = path.join(outDir, 'index.html');
fs.writeFileSync(outIndexPath, html, 'utf8');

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
