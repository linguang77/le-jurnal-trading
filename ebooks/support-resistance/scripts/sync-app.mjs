/**
 * Sinkronkan e-book ke aplikasi LE JURNAL TRADING:
 *  1. generates apps/web/src/lib/education/content.ts dari content.json
 *  2. menyalin PDF ke apps/web/public/ebooks/
 *  3. menyalin chart ke apps/web/public/ebooks/sr/
 *
 * File yang dihasilkan sengaja polos (plain text) supaya aman dirender React
 * tanpa dangerouslySetInnerHTML.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const WORKSPACE = path.resolve(ROOT, '..', '..');
const WEB = path.join(WORKSPACE, 'apps', 'web');

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'content.json'), 'utf8'));

function strip(s) {
  return String(s ?? '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

function toPlainText(chapter) {
  const blocks = [...chapter.blocks];
  if (chapter.figure) {
    const at = Math.min(chapter.figure.after ?? blocks.length, blocks.length);
    blocks.splice(at, 0, { type: 'figure', caption: chapter.figure.caption });
  }
  const lines = [];
  for (const b of blocks) {
    if (b.type === 'h3') {
      lines.push('', strip(b.text).toUpperCase());
    } else if (b.type === 'p') {
      lines.push('', strip(b.text));
    } else if (b.type === 'list' || b.type === 'steps') {
      lines.push('');
      b.items.forEach((item, i) => lines.push(`${b.type === 'steps' ? `${i + 1}.` : '•'} ${strip(item)}`));
    } else if (b.type === 'quote') {
      lines.push('', `“${strip(b.text)}”`);
    } else if (b.type === 'note' || b.type === 'warning') {
      lines.push('', `${b.label}: ${strip(b.text)}`);
    } else if (b.type === 'table') {
      lines.push('', b.rows.map((r) => r.map(strip).join(' | ')).join('\n'));
    } else if (b.type === 'figure') {
      lines.push('', `[GAMBAR] ${strip(b.caption)}`);
    }
  }
  lines.push('', 'YANG PERLU DIINGAT');
  chapter.takeaways.forEach((t) => lines.push(`• ${strip(t)}`));
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const lessons = content.chapters.map((c) => ({
  id: `support-resistance-${c.id}`,
  title: `Bab ${c.id} — ${c.title}`,
  summary: c.deck,
  durationMinutes: c.minutes,
  level: 'pemula',
  body: toPlainText(c),
  figure: c.figure?.file ?? null,
  figureCaption: c.figure?.caption ?? null,
}));

const q = (value) => JSON.stringify(value);
const ts = `/**
 * AUTO-GENERATED dari ebooks/support-resistance/src/content.json
 * Jangan edit manual. Jalankan: node ebooks/support-resistance/scripts/build.mjs
 */
export type EducationLesson = {
  id: string;
  title: string;
  summary: string;
  durationMinutes: number;
  level: 'pemula' | 'menengah' | 'lanjutan';
  body?: string;
  figure?: string | null;
  figureCaption?: string | null;
};

/** ${lessons.length} bab E-BOOK Support & Resistance ( Bahasa Indonesia ). */
export const EDUCATION_LESSONS: EducationLesson[] = [
${lessons.map((l) => `  {
    id: ${q(l.id)},
    title: ${q(l.title)},
    summary: ${q(l.summary)},
    durationMinutes: ${l.durationMinutes},
    level: 'pemula',
    body: ${q(l.body)},
    figure: ${q(l.figure)},
    figureCaption: ${q(l.figureCaption)},
  },`).join('\n')}
];

/** True hanya ketika benar-benar ada materi aktif yang bisa ditampilkan. */
export function hasLessons(): boolean {
  return EDUCATION_LESSONS.length > 0;
}
`;

const targetTs = path.join(WEB, 'src', 'lib', 'education', 'content.ts');
fs.mkdirSync(path.dirname(targetTs), { recursive: true });
fs.writeFileSync(targetTs, ts, 'utf8');

const publicEbook = path.join(WEB, 'public', 'ebooks');
fs.mkdirSync(path.join(publicEbook, 'sr'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'E-BOOK-Support-dan-Resistance.pdf'), path.join(publicEbook, 'support-resistance.pdf'));
for (const file of fs.readdirSync(path.join(ROOT, 'src', 'charts')).filter((f) => f.endsWith('.png'))) {
  fs.copyFileSync(path.join(ROOT, 'src', 'charts', file), path.join(publicEbook, 'sr', file));
}

process.stdout.write(`Sinkronisasi selesai: ${lessons.length} lessons, ${targetTs.replace(WORKSPACE + '\\', '')}\n`);
