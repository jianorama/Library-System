import { useMemo, useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { BookCard } from '../components/BookCard';
import { BookForm } from '../components/BookForm';
import { BorrowBookForm } from '../components/BorrowBookForm';
import { Modal } from '../components/Modal';
import { Navbar } from '../components/Navbar';
import { SearchBar } from '../components/SearchBar';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import { createBook, deleteBook, updateBook } from '../services/books';
import { formatFirestoreErrorMessage } from '../services/firebase';
import { borrowBookTransaction } from '../services/transactions';
import { BOOK_CATEGORIES, type Book, type BookInput, type Borrower } from '../types/library';

type AvailabilityFilter = 'all' | 'available' | 'borrowed';

export function Catalog() {
  const {
    firebaseUser,
    profile,
    ownBorrower,
    effectiveRole,
    books,
    transactions,
    dataLoading,
    dataError,
  } = useLibrary();
  const { showToast } = useToast();
  const isLibrarian = effectiveRole === 'librarian';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');

  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | undefined>(undefined);
  const [deletingBook, setDeletingBook] = useState<Book | undefined>(undefined);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [borrowingBook, setBorrowingBook] = useState<Book | undefined>(undefined);

  const allCategories = useMemo(() => {
    const presetSet = new Set<string>(BOOK_CATEGORIES);
    const custom = Array.from(
      new Set(books.map((b) => b.category).filter((cat) => cat && !presetSet.has(cat)))
    ).sort((a, b) => a.localeCompare(b));
    return [...BOOK_CATEGORIES, ...custom];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      const matchesQuery =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.isbn.toLowerCase().includes(q) ||
        book.shelfLocation.toLowerCase().includes(q);

      const matchesCategory =
        selectedCategory === 'All' || book.category === selectedCategory;

      const isAvail = book.availableCopies > 0 && book.status === 'available';
      const matchesAvailability =
        availabilityFilter === 'all' ||
        (availabilityFilter === 'available' && isAvail) ||
        (availabilityFilter === 'borrowed' && !isAvail);

      return matchesQuery && matchesCategory && matchesAvailability;
    });
  }, [books, searchQuery, selectedCategory, availabilityFilter]);

  const handleOpenAdd = () => {
    setEditingBook(undefined);
    setBookModalOpen(true);
  };

  const handleOpenEdit = (book: Book) => {
    setEditingBook(book);
    setBookModalOpen(true);
  };

  const handleSaveBook = async (input: BookInput) => {
    if (!firebaseUser) return;
    if (editingBook) {
      await updateBook(editingBook.id, editingBook, input);
      showToast({
        type: 'success',
        title: 'Book updated',
        description: `"${input.title.trim()}" has been saved.`,
      });
    } else {
      await createBook(input, firebaseUser.uid);
      showToast({
        type: 'success',
        title: 'Book added to catalog',
        description: `"${input.title.trim()}" is now available in the collection.`,
      });
    }
    setBookModalOpen(false);
    setEditingBook(undefined);
  };

  const handleConfirmDelete = async () => {
    if (!deletingBook) return;
    setDeletingBusy(true);
    try {
      await deleteBook(deletingBook.id);
      showToast({
        type: 'success',
        title: 'Book removed',
        description: `"${deletingBook.title}" was deleted from the catalog.`,
      });
      setDeletingBook(undefined);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not delete book',
        description: formatFirestoreErrorMessage(err, 'Please try again.'),
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleBorrowSubmit = async (
    book: Book,
    borrower: Pick<Borrower, 'id' | 'name' | 'email'>,
    borrowDate: string,
    dueDate: string
  ) => {
    if (!firebaseUser) return;
    await borrowBookTransaction(book, borrower, borrowDate, dueDate, firebaseUser.uid);
    setBorrowingBook(undefined);
    showToast({
      type: 'success',
      title: 'Book borrowed',
      description: `"${book.title}" is now borrowed until ${dueDate}.`,
    });
  };

  const activeLoansForDeletingBook = deletingBook
    ? transactions.filter(
        (t) => t.bookId === deletingBook.id && t.status === 'borrowed'
      ).length
    : 0;

  return (
    <Navbar
      pageTitle="Book Catalog"
      breadcrumb="Library / Catalog"
      primaryAction={
        isLibrarian ? (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Book</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {dataError && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
          >
            Unable to sync book catalog: {dataError}
          </div>
        )}

        {/* Search and Filter Bar */}
        <section
          aria-label="Search and filter catalog"
          className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex flex-col md:flex-row gap-3">
            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search by title, author, ISBN, or shelf location..."
              label="Search book catalog"
            />

            <div className="flex flex-col sm:flex-row gap-3">
              <div>
                <label htmlFor="category-filter" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="category-filter"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full sm:w-48 h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0"
                role="group"
                aria-label="Availability filter"
              >
                {(['all', 'available', 'borrowed'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setAvailabilityFilter(status)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      availabilityFilter === status
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status === 'all'
                      ? 'All'
                      : status === 'available'
                        ? 'Available'
                        : 'Borrowed'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Showing{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {filteredBooks.length}
            </span>{' '}
            of{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {books.length}
            </span>{' '}
            catalog titles
          </p>
        </section>

        {/* Catalog Grid */}
        {dataLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-48 bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
              >
                <div className="h-3 w-28 bg-slate-200 rounded mb-3" />
                <div className="h-5 w-3/4 bg-slate-200 rounded mb-2" />
                <div className="h-4 w-1/2 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              No matching books found
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {books.length === 0
                ? 'No books have been added to the catalog yet.'
                : 'Try adjusting your search keywords, category, or availability filter.'}
            </p>
            {isLibrarian && books.length === 0 && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add First Book</span>
              </button>
            )}
          </div>
        ) : (
          <section
            aria-label="Book collection"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
          >
            {filteredBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                isLibrarian={isLibrarian}
                onEdit={handleOpenEdit}
                onDelete={setDeletingBook}
                onBorrow={setBorrowingBook}
              />
            ))}
          </section>
        )}
      </div>

      {/* Add / Edit Book Modal */}
      {isLibrarian && (
        <Modal
          open={bookModalOpen}
          title={editingBook ? 'Edit Book Record' : 'Add New Book'}
          subtitle={
            editingBook
              ? 'Update book metadata or total copies.'
              : 'Register a new book in the library collection.'
          }
          onClose={() => {
            setBookModalOpen(false);
            setEditingBook(undefined);
          }}
        >
          <BookForm
            initialBook={editingBook}
            existingCategories={allCategories}
            onSubmit={handleSaveBook}
            onCancel={() => {
              setBookModalOpen(false);
              setEditingBook(undefined);
            }}
          />
        </Modal>
      )}

      {/* Borrow Book Modal (Students only) */}
      {!isLibrarian && firebaseUser && profile && (
        <Modal
          open={Boolean(borrowingBook)}
          title="Borrow Book"
          subtitle="Confirm your borrow and due dates for this available book."
          onClose={() => setBorrowingBook(undefined)}
        >
          {borrowingBook && (
            <BorrowBookForm
              books={books}
              studentBorrower={{
                id: firebaseUser.uid,
                name: ownBorrower?.name ?? profile.name,
                email: (firebaseUser.email ?? profile.email).trim().toLowerCase(),
                contactEmail: ownBorrower?.email,
                studentId: ownBorrower?.studentId ?? profile.studentId,
                course: ownBorrower?.course,
                contactNumber: ownBorrower?.contactNumber,
              }}
              preselectedBookId={borrowingBook.id}
              onSubmit={handleBorrowSubmit}
              onCancel={() => setBorrowingBook(undefined)}
            />
          )}
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {isLibrarian && (
        <Modal
          open={Boolean(deletingBook)}
          title="Delete Book Record"
          onClose={() => setDeletingBook(undefined)}
          maxWidthClass="max-w-md"
        >
          {deletingBook && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Are you sure you want to delete{' '}
                <span className="font-semibold text-slate-900">
                  {deletingBook.title}
                </span>{' '}
                (ISBN {deletingBook.isbn})? This action cannot be undone.
              </p>

              {activeLoansForDeletingBook > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                  Note: {activeLoansForDeletingBook} copy/copies are currently marked as borrowed in active transactions.
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={() => setDeletingBook(undefined)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={() => void handleConfirmDelete()}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors"
                >
                  {deletingBusy ? 'Deleting...' : 'Delete Book'}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </Navbar>
  );
}
