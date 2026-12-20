'use client';

import Link from 'next/link';
import { ArrowRight, BookMarked, Clock, Download } from 'lucide-react';
import { BOOKS } from '@/lib/books/content';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';

/** Bookshelf — replaces the removed Education landing page. */
export default function EbooksPage() {
  return (
    <div className="jl-enter space-y-5">
      <header className="border-b border-border pb-5">
        <p className="eyebrow">Perpustakaan LE JURNAL TRADING</p>
        <h1 className="mt-2 font-[Georgia,serif] text-[32px] leading-tight text-foreground">Rak Buku</h1>
        <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">
          Materi belajar disajikan seperti buku: daftar isi, halaman bergaya kertas, bookmark, dan navigasi bab.
          Bukan sinyal trading dan bukan jaminan hasil.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {BOOKS.map((book) => (
          <Card key={book.slug} className="overflow-hidden">
            <div
              className="relative flex h-40 items-end p-5"
              style={{ background: `linear-gradient(135deg, ${book.coverTone}22, ${book.coverTone}55)` }}
            >
              <div className="absolute right-4 top-4 h-24 w-16 rotate-3 rounded-sm border border-[#e3ddd0] bg-[#fbf8f1] shadow-md" aria-hidden="true" />
              <div>
                <p className="font-[Segoe_UI,sans-serif] text-[9px] font-bold uppercase tracking-[0.22em] text-[#c87046]">
                  {book.edition}
                </p>
                <h2 className="mt-1 font-[Georgia,serif] text-[22px] leading-tight text-foreground">{book.title}</h2>
              </div>
            </div>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-[13px]">
                <BookMarked className="h-4 w-4 text-accent" /> {book.title}
              </CardTitle>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{book.subtitle}</p>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2 text-[10px] text-muted">
                <Badge variant="accent">{book.chapters.length} bab</Badge>
                <span className="inline-flex items-center gap-1.5"><Clock className="h-3 w-3" /> ± {book.totalMinutes} menit</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/ebooks/${book.slug}`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3 text-[11px] font-semibold text-[#14213D] transition-colors hover:bg-accent/90"
                >
                  Baca buku <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {book.pdfPath && (
                  <a
                    href={book.pdfPath}
                    download
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-secondary/50 px-3 text-[11px] font-semibold text-muted hover:text-foreground"
                  >
                    <Download className="h-3.5 w-3.5" /> PDF
                  </a>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-[10px] text-muted/70">
        PDF tambahan yang Anda kirimkan nanti dapat didaftarkan di <code>src/lib/books/content.ts</code> lalu dibaca di rak ini.
      </p>
    </div>
  );
}
