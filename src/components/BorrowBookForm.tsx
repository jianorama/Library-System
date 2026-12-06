import { useState, type FormEvent } from 'react';
import { formatFirestoreErrorMessage } from '../services/firebase';
import { addDaysISO, getTodayISO, validateBorrowInput } from '../services/transactions';
import type { Book, Borrower, BorrowInput } from '../types/library';

interface BorrowBookFormProps {
  books: Book[];
  studentBorrower: Pick<Borrower, 'id' | 'name' | 'email'> & {
    studentId?: string;
    course?: string;
    contactNumber?: string;
    contactEmail?: string;
  };
  preselectedBookId?: string;
  onSubmit: (
    book: Book,
    borrower: Pick<Borrower, 'id' | 'name' | 'email'>,
    borrowDate: string,
    dueDate: string
  ) => Promise<void>;
  onCancel: () => void;
}

export function BorrowBookForm({
  books,
  studentBorrower,
  preselectedBookId = '',
  onSubmit,
  onCancel,
}: BorrowBookFormProps) {
  const todayISO = getTodayISO();
  const [bookId, setBookId] = useState(preselectedBookId);
  const [borrowDate, setBorrowDate] = useState(todayISO);
  const [dueDate, setDueDate] = useState(addDaysISO(todayISO, 7));

  const [errors, setErrors] = useState<Partial<Record<keyof BorrowInput, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const availableBooks = books.filter((b) => b.availableCopies > 0 && b.status === 'available');
  const selectedBook = books.find((b) => b.id === bookId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validationErrors = validateBorrowInput(
      { bookId, borrowerId: studentBorrower.id, borrowDate, dueDate },
      selectedBook
    );
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    if (!selectedBook) {
      setSubmitError('Please select a valid available book.');
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(selectedBook, studentBorrower, borrowDate, dueDate);
    } catch (err) {
      setSubmitError(
        formatFirestoreErrorMessage(err, 'Unable to record borrowing transaction.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
      {submitError && (
        <div
          role="alert"
          className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
        >
          {submitError}
        </div>
      )}

      <div>
        <label htmlFor="borrow-book-select" className="block text-xs font-semibold text-slate-700 mb-1.5">
          Select Available Book <span className="text-red-600">*</span>
        </label>
        <select
          id="borrow-book-select"
          value={bookId}
          onChange={(e) => setBookId(e.target.value)}
          className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
            errors.bookId ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
          }`}
        >
          <option value="">-- Choose an available book --</option>
          {availableBooks.map((book) => (
            <option key={book.id} value={book.id}>
              {book.title} ({book.availableCopies}/{book.copies} available)
            </option>
          ))}
        </select>
        {availableBooks.length === 0 && (
          <p className="text-xs text-amber-700 mt-1">
            No books currently have available copies to borrow.
          </p>
        )}
        {errors.bookId && <p className="text-xs text-red-600 mt-1">{errors.bookId}</p>}
      </div>

      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-0.5">
        <p className="text-[11px] font-semibold text-slate-500">Borrowing As</p>
        <p className="text-sm font-medium text-slate-900 truncate">
          {studentBorrower.name}
        </p>
        <p className="text-xs text-slate-500 truncate">
          {studentBorrower.contactEmail ?? studentBorrower.email}
        </p>
        {(studentBorrower.studentId || studentBorrower.course || studentBorrower.contactNumber) && (
          <p className="text-xs font-mono tabular-nums font-medium text-maroon-800 pt-0.5">
            {[
              studentBorrower.studentId ? `ID ${studentBorrower.studentId}` : '',
              studentBorrower.course ?? '',
              studentBorrower.contactNumber ?? '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="borrow-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Borrow Date <span className="text-red-600">*</span>
          </label>
          <input
            id="borrow-date"
            type="date"
            value={borrowDate}
            onChange={(e) => setBorrowDate(e.target.value)}
            className={`w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.borrowDate ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.borrowDate && (
            <p className="text-xs text-red-600 mt-1">{errors.borrowDate}</p>
          )}
        </div>

        <div>
          <label htmlFor="due-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Due Date <span className="text-red-600">*</span>
          </label>
          <input
            id="due-date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={`w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.dueDate ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.dueDate && (
            <p className="text-xs text-red-600 mt-1">{errors.dueDate}</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting || availableBooks.length === 0}
          className="px-4 py-2 text-sm font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-50 transition-colors"
        >
          {submitting ? 'Borrowing...' : 'Confirm Borrowing'}
        </button>
      </div>
    </form>
  );
}
