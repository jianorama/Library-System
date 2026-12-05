import { CheckCircle2, Clock, Pencil, Trash2, ArrowUpRight } from 'lucide-react';
import type { Book } from '../types/library';

interface BookCardProps {
  book: Book;
  isLibrarian: boolean;
  onEdit?: (book: Book) => void;
  onDelete?: (book: Book) => void;
  onBorrow?: (book: Book) => void;
}

export function BookCard({
  book,
  isLibrarian,
  onEdit,
  onDelete,
  onBorrow,
}: BookCardProps) {
  const isAvailable = book.availableCopies > 0 && book.status === 'available';

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
      <div>
        <div className="flex items-start justify-between gap-3 mb-2">
          <p className="text-xs font-medium text-slate-500">
            <span>{book.category}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="font-mono">{book.shelfLocation}</span>
          </p>

          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 whitespace-nowrap ${
              isAvailable ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {isAvailable ? (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isAvailable ? 'Available' : 'Borrowed'}</span>
          </span>
        </div>

        <h3 className="text-base font-semibold text-slate-900 leading-snug line-clamp-2">
          {book.title}
        </h3>
        <p className="text-sm text-slate-600 mt-1 truncate">{book.author}</p>
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono tabular-nums">
            ISBN {book.isbn} · {book.publishedYear}
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-700">
            {book.availableCopies}/{book.copies} available
          </span>
        </div>

        {!isLibrarian && (
          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              disabled={!isAvailable}
              onClick={() => onBorrow?.(book)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed bg-maroon-800 text-white hover:bg-maroon-900"
            >
              <span>Borrow</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {isLibrarian && (
          <div className="flex items-center justify-end gap-1 pt-1">
            <button
              type="button"
              onClick={() => onEdit?.(book)}
              aria-label={`Edit ${book.title}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete?.(book)}
              aria-label={`Delete ${book.title}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
