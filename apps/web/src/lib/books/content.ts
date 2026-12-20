import { EDUCATION_LESSONS } from '@/lib/education/content';

/**
 * Book catalogue. The lesson text is the generated, reviewed source that used
 * to power the removed "Edukasi" pages; it is now presented as a book.
 * Additional PDFs can be registered here later by the user.
 */

export interface BookChapter {
  id: string;
  number: number;
  title: string;
  summary: string;
  minutes: number;
  level: 'pemula' | 'menengah' | 'lanjutan';
  body: string;
  figure: string | null;
  figureCaption: string | null;
}

export interface Book {
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  edition: string;
  pdfPath: string | null;
  coverTone: string;
  chapters: BookChapter[];
  totalMinutes: number;
}

const supportResistance: Book = {
  slug: 'support-resistance',
  title: 'Support & Resistance',
  subtitle: 'Membaca lantai dan plafon harga dari nol sampai bisa dipakai di jurnal trading',
  author: 'LE JURNAL TRADING',
  edition: 'Edisi 1 · 13 bab',
  pdfPath: '/ebooks/support-resistance.pdf',
  coverTone: '#c87046',
  chapters: EDUCATION_LESSONS.map((lesson, index) => ({
    id: lesson.id,
    number: index + 1,
    title: lesson.title.replace(/^Bab \d+ — /, ''),
    summary: lesson.summary,
    minutes: lesson.durationMinutes,
    level: lesson.level,
    body: lesson.body ?? '',
    figure: lesson.figure ?? null,
    figureCaption: lesson.figureCaption ?? null,
  })),
  totalMinutes: EDUCATION_LESSONS.reduce((sum, lesson) => sum + lesson.durationMinutes, 0),
};

export const BOOKS: Book[] = [supportResistance];

export function getBook(slug: string): Book | undefined {
  return BOOKS.find((book) => book.slug === slug);
}
