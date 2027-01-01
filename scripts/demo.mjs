import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const bundle = await build({
  entryPoints: ['demo/main.tsx'], bundle: true, write: false, minify: true,
  outfile: 'demo-dist/app.js', platform: 'browser', target: 'es2020', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'inline',
});
const script = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
const css = bundle.outputFiles.find(file => file.path.endsWith('.css')).text;
let fonts = '';
let licenses = '';
for (const [family, slug, weight] of [['Manrope', 'manrope', '200 800'], ['JetBrains Mono', 'jetbrains-mono', '100 800']]) {
  const root = 'node_modules/@fontsource-variable/' + slug;
  for (const subset of ['latin', 'cyrillic']) {
    const font = await readFile(root + '/files/' + slug + '-' + subset + '-wght-normal.woff2');
    const range = subset === 'latin' ? 'U+0000-024F,U+1E00-1EFF,U+2000-2BFF,U+FEFF,U+FFFD' : 'U+0400-052F,U+2116';
    fonts += `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${font.toString('base64')}) format("woff2");unicode-range:${range}}`;
  }
  licenses += await readFile(root + '/LICENSE', 'utf8') + '\n';
}
for (const name of ['react', 'react-dom', 'scheduler']) {
  licenses += await readFile('node_modules/' + name + '/LICENSE', 'utf8') + '\n';
}
licenses += await readFile('LICENSE', 'utf8');
const hosted = process.argv.includes('--hosted');
const published = process.argv.includes('--published');
const github = process.argv.includes('--github');
const flags = [
  hosted && '<meta name="hosted" content="true">',
  published && '<meta name="npm-published" content="true">',
  github && '<meta name="repository" content="https://github.com/AntonRychagov/form-rebase">',
].filter(Boolean).join('');
const html = `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8">${flags}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Form Rebase · Синхронизация по ID</title>
<meta name="description" content="Проверьте, как Form Rebase сохраняет локальные правки при сортировке, обновлении и удалении строк на сервере.">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23245942'/%3E%3Cpath d='M9 10h14M9 16h14M9 22h14' stroke='white' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E">
<style>${fonts}${css}</style></head>
<body><div id="root"></div><noscript>Для демо нужен JavaScript. Enable JavaScript for the demo.</noscript>
<script>${script.replace(/<\/script/gi, '<\\/script')}</script></body></html>
<!--${licenses.replaceAll('--', '- -')}-->`;
await mkdir('demo-dist', { recursive: true });
await writeFile('demo-dist/index.html', html);
if (process.argv.includes('--serve')) {
  const port = Number(process.env.PORT || 4173);
  createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
  }).listen(port, '127.0.0.1', () => console.log('Demo at http://127.0.0.1:' + port));
}
