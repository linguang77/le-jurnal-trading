'use client';

import { notFound } from 'next/navigation';
import { getBook } from '@/lib/books/content';
import { BookReader } from '@/components/books/book-reader';

export default function EbookReaderPage({ params }: { params: { slug: string } }) {
  const book = getBook(params.slug);
  if (!book) notFound();
  return <BookReader book={book} />;
}
