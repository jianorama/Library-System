import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, BookPlus, Database, Mail } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { OverdueEmailModal } from '../components/OverdueEmailModal';
import { StatCard } from '../components/StatCard';
import { TransactionTable } from '../components/TransactionTable';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import { formatFirestoreErrorMessage } from '../services/firebase';
import { seedSampleLibraryData } from '../services/seed';
import {
  isTransactionOverdue,
  returnBookTransaction,
} from '../services/transactions';
import { BOOK_CATEGORIES, type Transaction } from '../types/library';

export function Dashboard() {
  const {
    firebaseUser,
    profile,
    effectiveRole,
    books,
    borrowers,
    transactions,
    dataLoading,
    dataError,
  } = useLibrary();
  const { showToast } = useToast();

  const isLibrarian = effectiveRole === 'librarian';
  const [returningId, setReturningId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [emailTargets, setEmailTargets] = useState<Transaction[] | null>(null);
  const [notifiedIds, setNotifiedIds] = useState<Set<string>>(() => new Set());

  const metrics = useMemo(() => {
    const totalTitles = books.length;
    const totalCopies = books.reduce((sum, b) => sum + b.copies, 0);
    const availableCopies = books.reduce((sum, b) => sum + b.availableCopies, 0);
    const availableTitles = books.filter(
      (b) => b.availableCopies > 0 && b.status === 'available'
    ).length;

    const activeLoans = transactions.filter((t) => t.status === 'borrowed');
    const overdueLoans = activeLoans.filter((t) => isTransactionOverdue(t));

    return {
      totalTitles,
      totalCopies,
      availableTitles,
      availableCopies,
      activeLoansCount: activeLoans.length,
      overdueLoans,
    };
  }, [books, transactions]);

  const categoryBreakdown = useMemo(() => {
    const presetSet = new Set<string>(BOOK_CATEGORIES);
    const customCategories = Array.from(
      new Set(books.map((b) => b.category).filter((cat) => cat && !presetSet.has(cat)))
    ).sort((a, b) => a.localeCompare(b));
    const allCategories = [...BOOK_CATEGORIES, ...customCategories];

    return allCategories.map((category) => {
      const catBooks = books.filter((b) => b.category === category);
      const total = catBooks.reduce((sum, b) => sum + b.copies, 0);
      const available = catBooks.reduce((sum, b) => sum + b.availableCopies, 0);
      return {
        category,
        titles: catBooks.length,
        total,
        available,
      };
    });
  }, [books]);

  const recentTransactions = useMemo(() => transactions.slice(0, 6), [transactions]);

  const catalogHighlights = useMemo(() => {
    return [...books]
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        if (bTime !== aTime) return bTime - aTime;
        return a.title.localeCompare(b.title);
      })
      .slice(0, 6);
  }, [books]);

  const handleSeedSampleData = async () => {
    if (!firebaseUser) return;
    setSeeding(true);
    try {
      await seedSampleLibraryData(firebaseUser.uid);
      showToast({
        type: 'success',
        title: 'Sample catalog loaded',
        description: 'Added 8 books, 4 borrowers, and 3 sample transactions.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to load sample data',
        description: formatFirestoreErrorMessage(err, 'Please check your permissions.'),
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleMarkReturned = async (tx: Transaction) => {
    setReturningId(tx.id);
    try {
      const book = books.find((b) => b.id === tx.bookId);
      await returnBookTransaction(tx, book);
      showToast({
        type: 'success',
        title: 'Book marked returned',
        description: `"${tx.bookTitle}" is now back in available circulation.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Return failed',
        description: formatFirestoreErrorMessage(err, 'Could not update transaction.'),
      });
    } finally {
      setReturningId(null);
    }
  };

  return (
    <Navbar
      pageTitle="Library Dashboard"
      breadcrumb="Library / Overview"
    >
      <div className="space-y-6">
        {dataError && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
          >
            Unable to sync library data: {dataError}
          </div>
        )}

        {/* Featured Library Banner */}
        <section
          aria-label="Campus library overview"
          className="relative h-48 sm:h-56 rounded-xl overflow-hidden border border-slate-200 bg-maroon-950"
        >
          {!heroImgError ? (
            <img
              src="/assets/aistudio/image_79047959.png"
              alt="Sorsogon State University circular library hall with multi-level bookshelves and study tables"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-maroon-950 via-maroon-900 to-maroon-800" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-maroon-900/90 via-maroon-800/60 to-maroon-950/20 flex items-end p-6 sm:p-8">
            <div className="max-w-xl text-white">
              <p className="text-xs font-medium text-maroon-100">
                Sorsogon State University · Bulan Campus
                {!isLibrarian && profile?.studentId ? ` · Student ID ${profile.studentId}` : ''}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight mt-1 text-balance">
                Library Collection & Circulation Desk
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 mt-1.5 leading-relaxed">
                {isLibrarian
                  ? 'Monitor real-time book availability, register borrowers, and track active or overdue loans.'
                  : 'Browse the catalog, verify available copies, and check your active borrowed books.'}
              </p>
            </div>
          </div>
        </section>

        {/* Onboarding empty prompt for librarian when catalog is empty */}
        {isLibrarian && !dataLoading && books.length === 0 && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Initialize the Library Catalog
              </h2>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                Your Firestore catalog is currently empty. Load sample textbooks, student borrowers, and borrowing transactions to begin testing, or add books manually from the Catalog page.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedSampleData()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Database className="w-4 h-4" aria-hidden="true" />
                <span>{seeding ? 'Loading Sample Data...' : 'Load Sample Data'}</span>
              </button>
              <Link
                to="/catalog"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <BookPlus className="w-4 h-4" aria-hidden="true" />
                <span>Add Book</span>
              </Link>
            </div>
          </section>
        )}

        {/* 4-Column KPI Strip */}
        <section aria-label="Library statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Total Books"
            value={metrics.totalTitles}
            detail={`${metrics.totalCopies} total copies in collection`}
            loading={dataLoading}
          />
          <StatCard
            label="Available Copies"
            value={metrics.availableCopies}
            detail={`Across ${metrics.availableTitles} available titles`}
            tone="success"
            loading={dataLoading}
          />
          <StatCard
            label={isLibrarian ? 'Active Borrowings' : 'My Active Loans'}
            value={metrics.activeLoansCount}
            detail={
              isLibrarian
                ? `${borrowers.length} registered borrowers`
                : 'Currently checked out to you'
            }
            tone="warning"
            loading={dataLoading}
          />
          <StatCard
            label="Overdue Items"
            value={metrics.overdueLoans.length}
            detail={
              metrics.overdueLoans.length > 0
                ? 'Requires immediate return follow-up'
                : 'No overdue books right now'
            }
            tone={metrics.overdueLoans.length > 0 ? 'danger' : 'default'}
            loading={dataLoading}
          />
        </section>

        {/* Overdue Attention Banner */}
        {!dataLoading && metrics.overdueLoans.length > 0 && (
          <section
            aria-label="Overdue items alert"
            className="bg-red-50 border border-red-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-red-900">
                  {metrics.overdueLoans.length}{' '}
                  {metrics.overdueLoans.length === 1 ? 'book is' : 'books are'} past the due date
                </h2>
                <p className="text-xs text-red-800 mt-0.5">
                  {metrics.overdueLoans
                    .slice(0, 3)
                    .map((t) => `${t.bookTitle} (${t.borrowerName}, due ${t.dueDate})`)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setEmailTargets(metrics.overdueLoans)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isLibrarian ? 'Send Gmail Notices' : 'Notify My Gmail'}
                </span>
              </button>
              <Link
                to="/transactions"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-800 hover:text-red-950 whitespace-nowrap shrink-0"
              >
                <span>Review Overdue</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>
        )}

        {/* Two-column Workspace: Recent Transactions & Category Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">
                {isLibrarian ? 'Recent Borrowing Activity' : 'My Borrowing History'}
              </h2>
              <Link
                to="/transactions"
                className="text-xs font-medium text-maroon-700 hover:text-maroon-900 whitespace-nowrap"
              >
                View all transactions
              </Link>
            </div>
            <TransactionTable
              transactions={recentTransactions}
              isLibrarian={isLibrarian}
              returningId={returningId}
              onMarkReturned={(tx) => void handleMarkReturned(tx)}
              onSendOverdueNotice={(tx) => setEmailTargets([tx])}
              notifiedIds={notifiedIds}
              loading={dataLoading}
            />
          </section>

          <section className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">
                Collection by Subject
              </h2>
              <Link
                to="/catalog"
                className="text-xs font-medium text-maroon-700 hover:text-maroon-900 whitespace-nowrap"
              >
                Open catalog
              </Link>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {categoryBreakdown.map((item) => (
                <div
                  key={item.category}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {item.category}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {item.titles} {item.titles === 1 ? 'title' : 'titles'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                      {item.available}/{item.total}
                    </p>
                    <p className="text-[11px] text-slate-500">available</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Live Book Catalog Preview on Student Dashboard */}
        {!isLibrarian && (
          <section className="space-y-3" aria-label="Book Catalog">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Book Catalog
                </h2>
                <p className="text-xs text-slate-500">
                  Updated automatically whenever librarians add or edit books.
                </p>
              </div>
              <Link
                to="/catalog"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-maroon-700 hover:text-maroon-900 whitespace-nowrap"
              >
                <span>Open full catalog</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {dataLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-28 bg-white border border-slate-200 rounded-xl p-4 animate-pulse"
                  />
                ))}
              </div>
            ) : catalogHighlights.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                No books have been added to the library collection yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {catalogHighlights.map((book) => {
                  const isAvailable =
                    book.availableCopies > 0 && book.status === 'available';
                  return (
                    <article
                      key={book.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                          <span className="truncate">{book.category}</span>
                          <span
                            className={`font-semibold shrink-0 ${
                              isAvailable ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isAvailable ? 'Available' : 'Borrowed'}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 line-clamp-1">
                          {book.title}
                        </h3>
                        <p className="text-xs text-slate-600 truncate mt-0.5">
                          {book.author}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                        <span>{book.shelfLocation}</span>
                        <span className="font-semibold text-slate-700">
                          {book.availableCopies}/{book.copies} copies
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      <OverdueEmailModal
        open={Boolean(emailTargets && emailTargets.length > 0)}
        overdueTransactions={emailTargets ?? []}
        isLibrarian={isLibrarian}
        onClose={() => setEmailTargets(null)}
        onSent={(sentIds) => {
          setNotifiedIds((prev) => {
            const next = new Set(prev);
            for (const id of sentIds) next.add(id);
            return next;
          });
          setEmailTargets(null);
          showToast({
            type: 'success',
            title: 'Overdue Gmail notice sent',
            description: `Delivered ${sentIds.length} overdue ${
              sentIds.length === 1 ? 'notification' : 'notifications'
            } via Gmail.`,
          });
        }}
      />
    </Navbar>
  );
}
