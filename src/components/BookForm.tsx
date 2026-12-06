import { useMemo, useState, type FormEvent } from 'react';
import { validateBookInput } from '../services/books';
import { formatFirestoreErrorMessage } from '../services/firebase';
import { BOOK_CATEGORIES, type Book, type BookInput } from '../types/library';

const ADD_MORE_VALUE = '__add_more__';

interface BookFormProps {
  initialBook?: Book;
  existingCategories?: string[];
  onSubmit: (input: BookInput) => Promise<void>;
  onCancel: () => void;
}

export function BookForm({
  initialBook,
  existingCategories,
  onSubmit,
  onCancel,
}: BookFormProps) {
  const categoryOptions = useMemo(() => {
    const merged = new Set<string>([
      ...BOOK_CATEGORIES,
      ...(existingCategories ?? []),
      ...(initialBook?.category ? [initialBook.category] : []),
    ]);
    return Array.from(merged);
  }, [existingCategories, initialBook?.category]);

  const [title, setTitle] = useState(initialBook?.title ?? '');
  const [author, setAuthor] = useState(initialBook?.author ?? '');
  const [selectedCategory, setSelectedCategory] = useState<string>(
    initialBook?.category ?? 'Programming'
  );
  const [customCategory, setCustomCategory] = useState('');
  const [isbn, setIsbn] = useState(initialBook?.isbn ?? '');
  const [copies, setCopies] = useState(String(initialBook?.copies ?? 1));
  const [shelfLocation, setShelfLocation] = useState(initialBook?.shelfLocation ?? '');
  const [publishedYear, setPublishedYear] = useState(
    String(initialBook?.publishedYear ?? new Date().getFullYear())
  );

  const [errors, setErrors] = useState<Partial<Record<keyof BookInput, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isAddingMore = selectedCategory === ADD_MORE_VALUE;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const resolvedCategory = isAddingMore ? customCategory : selectedCategory;

    const parsedInput: BookInput = {
      title,
      author,
      category: resolvedCategory,
      isbn,
      copies: Number(copies),
      shelfLocation,
      publishedYear: Number(publishedYear),
    };

    const validationErrors = validateBookInput(parsedInput, initialBook);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit({
        ...parsedInput,
        category: resolvedCategory.trim(),
      });
    } catch (err) {
      setSubmitError(formatFirestoreErrorMessage(err, 'Unable to save book record.'));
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
        <label htmlFor="book-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
          Book Title <span className="text-red-600">*</span>
        </label>
        <input
          id="book-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Clean Code: A Handbook of Agile Software Craftsmanship"
          className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
            errors.title ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
          }`}
        />
        {errors.title && <p className="text-xs text-red-600 mt-1">{errors.title}</p>}
      </div>

      <div>
        <label htmlFor="book-author" className="block text-xs font-semibold text-slate-700 mb-1.5">
          Author(s) <span className="text-red-600">*</span>
        </label>
        <input
          id="book-author"
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="e.g., Robert C. Martin"
          className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
            errors.author ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
          }`}
        />
        {errors.author && <p className="text-xs text-red-600 mt-1">{errors.author}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="book-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Category <span className="text-red-600">*</span>
          </label>
          <select
            id="book-category"
            value={selectedCategory}
            onChange={(e) => {
              const nextVal = e.target.value;
              setSelectedCategory(nextVal);
              if (nextVal !== ADD_MORE_VALUE) {
                setCustomCategory('');
              }
            }}
            className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.category && !isAddingMore
                ? 'border-red-500'
                : 'border-slate-200 focus:border-maroon-700'
            }`}
          >
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
            <option value={ADD_MORE_VALUE}>+ Add more...</option>
          </select>

          {isAddingMore && (
            <div className="mt-2">
              <label htmlFor="book-custom-category" className="sr-only">
                New category name
              </label>
              <input
                id="book-custom-category"
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                autoFocus
                placeholder="Enter new category (e.g., Filipiniana)"
                className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
                  errors.category
                    ? 'border-red-500'
                    : 'border-slate-200 focus:border-maroon-700'
                }`}
              />
            </div>
          )}

          {errors.category && <p className="text-xs text-red-600 mt-1">{errors.category}</p>}
        </div>

        <div>
          <label htmlFor="book-isbn" className="block text-xs font-semibold text-slate-700 mb-1.5">
            ISBN <span className="text-red-600">*</span>
          </label>
          <input
            id="book-isbn"
            type="text"
            value={isbn}
            onChange={(e) => setIsbn(e.target.value)}
            placeholder="e.g., 978-0132350884"
            className={`w-full h-10 px-3 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.isbn ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.isbn && <p className="text-xs text-red-600 mt-1">{errors.isbn}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="book-copies" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Total Copies <span className="text-red-600">*</span>
          </label>
          <input
            id="book-copies"
            type="number"
            min={1}
            max={500}
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
            className={`w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.copies ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.copies && <p className="text-xs text-red-600 mt-1">{errors.copies}</p>}
        </div>

        <div>
          <label htmlFor="book-year" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Published Year <span className="text-red-600">*</span>
          </label>
          <input
            id="book-year"
            type="number"
            min={1900}
            max={2100}
            value={publishedYear}
            onChange={(e) => setPublishedYear(e.target.value)}
            className={`w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.publishedYear ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.publishedYear && (
            <p className="text-xs text-red-600 mt-1">{errors.publishedYear}</p>
          )}
        </div>

        <div>
          <label htmlFor="book-shelf" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Shelf Location <span className="text-red-600">*</span>
          </label>
          <input
            id="book-shelf"
            type="text"
            value={shelfLocation}
            onChange={(e) => setShelfLocation(e.target.value)}
            placeholder="e.g., LIB-SE-01"
            className={`w-full h-10 px-3 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.shelfLocation ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.shelfLocation && (
            <p className="text-xs text-red-600 mt-1">{errors.shelfLocation}</p>
          )}
        </div>
      </div>

      {initialBook && (
        <p className="text-xs text-slate-500">
          Currently borrowed copies:{' '}
          <span className="font-mono tabular-nums font-semibold text-slate-700">
            {initialBook.copies - initialBook.availableCopies}
          </span>
          . Available copies will update automatically when saving.
        </p>
      )}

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
          disabled={submitting}
          className="px-4 py-2 text-sm font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-60 transition-colors"
        >
          {submitting
            ? 'Saving...'
            : initialBook
              ? 'Save Changes'
              : 'Add Book'}
        </button>
      </div>
    </form>
  );
}
