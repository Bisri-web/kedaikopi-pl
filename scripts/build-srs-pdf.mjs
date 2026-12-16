#!/usr/bin/env node
// Membangun docs/SRS.pdf dari docs/SRS.md tanpa dependensi npm.
// Alur: Markdown -> HTML cetak (docs/SRS.html) -> PDF melalui Chrome/Edge headless.
// Jalankan: npm run pdf   (atau: node scripts/build-srs-pdf.mjs)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MD_PATH = path.join(ROOT, 'docs', 'SRS.md');
const HTML_PATH = path.join(ROOT, 'docs', 'SRS.html');
const PDF_PATH = path.join(ROOT, 'docs', 'SRS.pdf');

const escapeHtml = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function inline(src) {
  const codes = [];
  let s = String(src).replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = escapeHtml(s);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escapeHtml(codes[Number(i)])}</code>`);
  return s;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((c) => c.trim());
}

const BLOCK_START = [
  /^#{1,4}\s+/,
  /^```/,
  /^\|/,
  /^!\[[^\]]*\]\([^)]+\)\s*$/,
  /^[-*]\s+/,
  /^\d+\.\s+/
];

function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  let justH1 = false;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }

    // Blok kode berpagar
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim().toLowerCase() || 'text';
      const buf = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1; // lewati pagar penutup
      justH1 = false;
      out.push(`<pre class="code lang-${escapeHtml(lang)}"><code>${escapeHtml(buf.join('\n'))}</code></pre>`);
      continue;
    }

    // Judul
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = inline(heading[2]);
      if (level === 1) {
        out.push(`<h1 class="doc-title">${text}</h1>`);
        justH1 = true;
      } else {
        out.push(`<h${level}>${text}</h${level}>`);
        justH1 = false;
      }
      i += 1;
      continue;
    }

    // Gambar
    const image = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (image) {
      out.push(`<figure><img src="${escapeHtml(image[2])}" alt="${escapeHtml(image[1])}"></figure>`);
      justH1 = false;
      i += 1;
      continue;
    }

    // Tabel
    if (line.trim().startsWith('|') && i + 1 < lines.length && /^\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1].trim())) {
      const header = splitTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const cols = header.length;
      const html = [`<div class="table-wrap"><table class="cols-${cols}"><thead><tr>${header.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>`];
      for (const row of rows) {
        const cells = [];
        for (let c = 0; c < cols; c += 1) cells.push(`<td>${inline(row[c] ?? '')}</td>`);
        html.push(`<tr>${cells.join('')}</tr>`);
      }
      html.push('</tbody></table></div>');
      out.push(html.join(''));
      justH1 = false;
      continue;
    }

    // Daftar berpoin
    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^[-*]\s+/, ''))}</li>`);
        i += 1;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      justH1 = false;
      continue;
    }

    // Daftar bernomor
    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      justH1 = false;
      continue;
    }

    // Paragraf
    const buf = [line.trim()];
    i += 1;
    while (i < lines.length && lines[i].trim() && !BLOCK_START.some((re) => re.test(lines[i]))) {
      buf.push(lines[i].trim());
      i += 1;
    }
    const text = buf.join(' ');
    if (justH1) {
      out.push(`<p class="doc-meta">${inline(text)}</p>`);
      justH1 = false;
    } else if (/^Gambar\s+\d+\./.test(text)) {
      out.push(`<p class="caption">${inline(text)}</p>`);
    } else {
      out.push(`<p>${inline(text)}</p>`);
    }
  }
  return out.join('\n');
}

const CSS = `
@page { size: A4; margin: 17mm 15mm 18mm 15mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Segoe UI', Arial, Helvetica, sans-serif; font-size: 9.7pt; line-height: 1.5; color: #1f1f1f; margin: 0; }
h1.doc-title { font-size: 21pt; line-height: 1.2; margin: 0 0 3mm; color: #151515; letter-spacing: -0.2pt; }
p.doc-meta { font-size: 8.8pt; color: #555; margin: 0 0 7mm; padding-bottom: 4mm; border-bottom: 2.2px solid #2f2f2f; line-height: 1.5; }
h2 { font-size: 14.5pt; margin: 7mm 0 2.6mm; padding-bottom: 1.4mm; border-bottom: 1.3px solid #2f2f2f; color: #151515; break-after: avoid; }
h3 { font-size: 11.6pt; margin: 4.6mm 0 1.8mm; color: #222; break-after: avoid; }
h4 { font-size: 10.2pt; margin: 3.5mm 0 1.5mm; break-after: avoid; }
p { margin: 0 0 2.4mm; text-align: justify; }
ul, ol { margin: 0 0 2.8mm; padding-left: 5.5mm; }
li { margin: 0 0 1.1mm; }
strong { font-weight: 650; color: #111; }
code { font-family: Consolas, 'Cascadia Mono', 'Courier New', monospace; font-size: 0.9em; background: #f2f2ef; border-radius: 2px; padding: 0 1px; overflow-wrap: anywhere; }
a { color: #1f4d7a; text-decoration: none; }
figure { margin: 3mm 0 1.5mm; text-align: center; break-inside: avoid; }
figure img { max-width: 100%; max-height: 196mm; width: auto; height: auto; }
p.caption { text-align: center; font-size: 8.6pt; color: #4a4a4a; margin: 0 0 5mm; }
.table-wrap { margin: 1.5mm 0 4mm; }
table { width: 100%; border-collapse: collapse; font-size: 8.6pt; line-height: 1.38; margin: 0; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th, td { border: 0.6px solid #b9b9b3; padding: 1.3mm 1.7mm; vertical-align: top; text-align: left; }
th { background: #efefea; font-weight: 650; color: #1b1b1b; }
tbody tr:nth-child(even) td { background: #fafaf8; }
table.cols-4 { font-size: 8.3pt; }
table.cols-5 { font-size: 7.9pt; }
table.cols-6, table.cols-7 { font-size: 7.15pt; line-height: 1.33; }
table.cols-6 th, table.cols-6 td, table.cols-7 th, table.cols-7 td { padding: 1mm 1.2mm; }
pre.code { font-family: Consolas, 'Cascadia Mono', 'Courier New', monospace; font-size: 8pt; line-height: 1.42; background: #f6f6f3; border: 0.6px solid #d5d5cf; border-left: 3px solid #7a7a72; border-radius: 3px; padding: 2.4mm 3mm; margin: 1.8mm 0 3.6mm; white-space: pre-wrap; overflow-wrap: anywhere; break-inside: avoid; }
pre.code code { background: transparent; padding: 0; font-size: 1em; }
pre.lang-gherkin { border-left-color: #3e5c99; }
pre.lang-json, pre.lang-http { border-left-color: #2f6f4e; }
`;

function buildHtml() {
  const md = fs.readFileSync(MD_PATH, 'utf8');
  const body = markdownToHtml(md);
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SRS KedaiKopi PL — Kelompok 5</title>
<style>${CSS}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

function findBrowser() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  if (process.platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  }
  return candidates.find((p) => p && fs.existsSync(p));
}

function main() {
  if (!fs.existsSync(MD_PATH)) {
    console.error(`Berkas sumber tidak ditemukan: ${MD_PATH}`);
    process.exit(1);
  }
  fs.writeFileSync(HTML_PATH, buildHtml(), 'utf8');
  console.log(`HTML ditulis: ${path.relative(ROOT, HTML_PATH)}`);

  const browser = findBrowser();
  if (!browser) {
    console.error('Chrome/Edge tidak ditemukan. Pasang Chrome atau Edge, atau setel CHROME_PATH ke executable peramban.');
    console.error(`Buka ${HTML_PATH} di peramban lalu cetak ke PDF sebagai alternatif.`);
    process.exit(1);
  }
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-srs-pdf-'));
  try {
    const result = spawnSync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      '--no-pdf-header-footer',
      '--run-all-compositor-stages-before-draw',
      '--virtual-time-budget=8000',
      `--user-data-dir=${profileDir}`,
      `--print-to-pdf=${PDF_PATH}`,
      pathToFileURL(HTML_PATH).href
    ], { encoding: 'utf8', timeout: 120000, windowsHide: true });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      console.error(result.stderr || result.stdout || `Peramban keluar dengan kode ${result.status}`);
      process.exit(1);
    }
    if (!fs.existsSync(PDF_PATH)) {
      console.error('PDF tidak dihasilkan oleh peramban.');
      process.exit(1);
    }
    const size = fs.statSync(PDF_PATH).size;
    console.log(`PDF ditulis: ${path.relative(ROOT, PDF_PATH)} (${(size / 1024).toFixed(0)} KB)`);
  } finally {
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch { /* abaikan */ }
  }
}

main();
