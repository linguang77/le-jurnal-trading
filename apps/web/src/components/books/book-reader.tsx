'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Keyboard,
  Maximize2,
} from 'lucide-react';
import type { Book } from '@/lib/books/content';
import { cn } from '@/lib/utils';

const CALLOUT = /^(CATATAN|JANGAN|TAPI INGAT|PETUNJUK|FAKEOUT|KATA KUNCINYA|INGAT|BEDAKAN|HUBUNGKAN|LANTAI BERUBAH JADI PLAFON):/;

function ArticleBody({ body, figure, figureCaption }: { body: string; figure: string | null; figureCaption: string | null }) {
  const lines = body.split('\n').map((line) => line.trim()).filter(Boolean);
  return (
    <div className="mt-7">
      {lines.map((line, index) => {
        if (line.startsWith('[GAMBAR]')) return null;

        if (line === 'YANG PERLU DIINGAT') {
          return (
            <div key={index} className="mt-8 border-t border-[#d8d1c2] pt-5">
              <p className="font-[Segoe_UI,sans-serif] text-[10px] font-bold uppercase tracking-[0.22em] text-[#a65532]">
                Yang perlu diingat
              </p>
            </div>
          );
        }

        if (!line.includes(' | ') && /^[A-Z][A-Z0-9 &/]{4,}$/.test(line)) {
          return (
            <h3 key={index} className="mt-6 font-[Segoe_UI,sans-serif] text-[12px] font-bold uppercase tracking-[0.13em] text-[#14213d]">
              {line}
            </h3>
          );
        }

        const callout = line.match(CALLOUT);
        if (callout) {
          const label = callout[1];
          const rest = line.slice(label.length + 1).trim();
          return (
            <aside key={index} className="my-4 border-l-2 border-[#c87046] bg-[#f4efe5] px-4 py-3">
              <span className="block font-[Segoe_UI,sans-serif] text-[9px] font-bold uppercase tracking-[0.2em] text-[#a65532]">{label}</span>
              <span className="mt-1 block text-[13px] leading-relaxed">{rest}</span>
            </aside>
          );
        }

        if (line.includes(' | ')) {
          return (
            <div key={index} className="my-2 font-[Consolas,monospace] text-[11px] text-[#5a5148]">
              {line}
            </div>
          );
        }

        if (line.startsWith('• ') || /^\d+\. /.test(line)) {
          const marker = line.slice(0, line.indexOf(' '));
          const text = line.slice(line.indexOf(' ') + 1);
          return (
            <div key={index} className="ml-1 flex gap-2.5 text-[13.5px] leading-[1.65]">
              <span className="shrink-0 font-semibold text-[#c87046]">{marker}</span>
              <span>{text}</span>
            </div>
          );
        }

        return (
          <p key={index} className="mb-3 text-[13.5px] leading-[1.75] text-[#30343b]">
            {line}
          </p>
        );
      })}

      {figure && (
        <figure className="my-7 rounded-md border border-[#e3ddd0] bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/ebooks/sr/${figure}`} alt={figureCaption ?? 'Ilustrasi bab'} className="mx-auto max-h-[380px] w-auto" />
          {figureCaption && (
            <figcaption className="mt-2 text-center font-[Segoe_UI,sans-serif] text-[10px] italic text-[#7a7168]">
              {figureCaption}
            </figcaption>
          )}
        </figure>
      )}
    </div>
  );
}

export function BookReader({ book }: { book: Book }) {
  const [active, setActive] = useState(0);
  const [bookmark, setBookmark] = useState<number | null>(null);
  const [spread, setSpread] = useState(true);
  const chapter = book.chapters[active];

  const storageKey = `jl:book:${book.slug}`;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as { active?: number; bookmark?: number | null };
      if (typeof saved.active === 'number' && saved.active >= 0 && saved.active < book.chapters.length) {
        setActive(saved.active);
      }
      if (typeof saved.bookmark === 'number') setBookmark(saved.bookmark);
    } catch {
      // Corrupt local state is ignored; the book still opens at chapter 1.
    }
  }, [book.chapters.length, storageKey]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ active, bookmark }));
    } catch {
      // Storage may be disabled; reading still works.
    }
  }, [active, bookmark, storageKey]);

  const go = useCallback((delta: number) => {
    setActive((current) => Math.min(book.chapters.length - 1, Math.max(0, current + delta)));
  }, [book.chapters.length]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); go(1); }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); go(-1); }
      if (event.key === 'Home') { event.preventDefault(); setActive(0); }
      if (event.key === 'End') { event.preventDefault(); setActive(book.chapters.length - 1); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [book.chapters.length, go]);

  const next = book.chapters[active + 1] ?? null;

  return (
    <div className="jl-enter mx-auto w-full max-w-[1180px] px-5 py-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-border pb-5">
        <div>
          <Link href="/ebooks" className="inline-flex items-center gap-1.5 font-[Segoe_UI,sans-serif] text-[10px] font-semibold uppercase tracking-[0.18em] text-muted hover:text-accent">
            <ArrowLeft className="h-3.5 w-3.5" /> Rak buku
          </Link>
          <p className="mt-3 font-[Segoe_UI,sans-serif] text-[10px] font-bold uppercase tracking-[0.26em] text-[#c87046]">
            E-BOOK · {book.edition}
          </p>
          <h1 className="mt-2 font-[Georgia,serif] text-[34px] leading-tight tracking-tight text-foreground">
            {book.title}
          </h1>
          <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">{book.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBookmark(bookmark === active ? null : active)}
            className={cn(
              'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[11px] font-semibold transition-colors',
              bookmark === active
                ? 'border-[#c87046] bg-[#c87046]/15 text-[#e5a17f]'
                : 'border-border bg-secondary/50 text-muted hover:text-foreground',
            )}
          >
            <Bookmark className={cn('h-3.5 w-3.5', bookmark === active && 'fill-current')} />
            {bookmark === active ? 'Tersimpan' : 'Tandai halaman'}
          </button>
          <button
            type="button"
            onClick={() => setSpread((value) => !value)}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-secondary/50 px-3 text-[11px] font-semibold text-muted hover:text-foreground"
          >
            <Maximize2 className="h-3.5 w-3.5" /> {spread ? 'Satu halaman' : 'Dua halaman'}
          </button>
          {book.pdfPath && (
            <a
              href={book.pdfPath}
              download
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#c87046]/50 bg-[#c87046]/10 px-3 font-[Segoe_UI,sans-serif] text-[11px] font-semibold text-[#e5a17f] hover:bg-[#c87046]/20"
            >
              <Download className="h-3.5 w-3.5" /> Unduh PDF
            </a>
          )}
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[236px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <p className="mb-3 font-[Segoe_UI,sans-serif] text-[9px] font-bold uppercase tracking-[0.22em] text-muted/60">
            Daftar isi · {book.chapters.length} bab · ± {book.totalMinutes} menit
          </p>
          <nav className="max-h-[68vh] space-y-1 overflow-y-auto pr-1" aria-label="Daftar isi buku">
            {book.chapters.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(index)}
                className={cn(
                  'flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] transition-colors',
                  index === active ? 'bg-[#c87046]/12 text-[#e5a17f]' : 'text-muted hover:bg-surface hover:text-foreground',
                )}
              >
                <span className="num mt-0.5 w-5 shrink-0 text-[10px] text-muted/70">
                  {String(item.number).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1 leading-snug">{item.title}</span>
                {bookmark === index && <Bookmark className="mt-0.5 h-3 w-3 shrink-0 fill-current text-[#c87046]" />}
              </button>
            ))}
          </nav>
          <p className="mt-3 flex items-center gap-1.5 font-[Segoe_UI,sans-serif] text-[9px] text-muted/60">
            <Keyboard className="h-3 w-3" /> ← → untuk pindah bab · Home/End untuk awal/akhir
          </p>
        </aside>

        <div>
          <article key={chapter.id} className="book-page rounded-xl border border-[#e3ddd0] bg-[#fbf8f1] px-7 py-8 text-[#30343b] shadow-sm">
            <p className="font-[Segoe_UI,sans-serif] text-[9px] font-bold uppercase tracking-[0.22em] text-[#a65532]">
              Bab {String(chapter.number).padStart(2, '0')} · {chapter.level} · {chapter.minutes} menit
            </p>
            <h2 className="mt-3 font-[Georgia,serif] text-[28px] leading-tight text-[#14213d]">{chapter.title}</h2>
            <p className="mt-2 font-[Georgia,serif] text-[14px] italic leading-relaxed text-[#6a6259]">{chapter.summary}</p>
            <ArticleBody body={chapter.body} figure={chapter.figure} figureCaption={chapter.figureCaption} />
          </article>

          {spread && next && (
            <article className="book-page mt-4 rounded-xl border border-[#e3ddd0] bg-[#fbf8f1] px-7 py-8 text-[#30343b] shadow-sm lg:mt-0 lg:ml-4">
              <p className="font-[Segoe_UI,sans-serif] text-[9px] font-bold uppercase tracking-[0.22em] text-[#a65532]">
                Bab {String(next.number).padStart(2, '0')} · lanjutan
              </p>
              <h2 className="mt-3 font-[Georgia,serif] text-[24px] leading-tight text-[#14213d]">{next.title}</h2>
              <p className="mt-2 font-[Georgia,serif] text-[13px] italic leading-relaxed text-[#6a6259]">{next.summary}</p>
              <p className="mt-6 text-[12px] leading-relaxed text-muted">
                Gunakan tombol “Berikutnya” atau panah kanan untuk membaca isi bab ini.
              </p>
            </article>
          )}

          <nav className="mt-5 flex items-center justify-between gap-3" aria-label="Navigasi bab">
            <button
              type="button"
              disabled={active === 0}
              onClick={() => go(-1)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-secondary/50 px-3 text-[11px] font-semibold text-foreground disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Sebelumnya
            </button>
            <span className="num text-[11px] text-muted">{active + 1} / {book.chapters.length}</span>
            <button
              type="button"
              disabled={active === book.chapters.length - 1}
              onClick={() => go(1)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-secondary/50 px-3 text-[11px] font-semibold text-foreground disabled:opacity-40"
            >
              Berikutnya <ChevronRight className="h-4 w-4" />
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
}
