import { useMemo, useState } from 'react';
import { AlertTriangle, Mail } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { OverdueEmailModal } from '../components/OverdueEmailModal';
import { SearchBar } from '../components/SearchBar';
import { TransactionTable } from '../components/TransactionTable';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import { formatFirestoreErrorMessage } from '../services/firebase';
import {
  isTransactionOverdue,
  returnBookTransaction,
} from '../services/transactions';
import type { Transaction } from '../types/library';

type TransactionFilter = 'all' | 'borrowed' | 'overdue' | 'returned';

export function Transactions() {
  const {
    effectiveRole,
    books,
    transactions,
    dataLoading,
    dataError,
  } = useLibrary();
  const { showToast } = useToast();
  const isLibrarian = effectiveRole === 'librarian';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TransactionFilter>('all');
  const [returningId, setReturningId] = useState<string | null>(null);
  const [emailTargets, setEmailTargets] = useState<Transaction[] | null>(null);
  const [notifiedIds, setNotifiedIds] = useState<Set<string>>(() => new Set());

  const overdueTransactions = useMemo(
    () => transactions.filter((tx) => isTransactionOverdue(tx)),
    [transactions]
  );

  const counts = useMemo(() => {
    let borrowed = 0;
    let overdue = 0;
    let returned = 0;
    for (const tx of transactions) {
      if (tx.status === 'returned') {
        returned++;
      } else {
        borrowed++;
        if (isTransactionOverdue(tx)) {
          overdue++;
        }
      }
    }
    return { all: transactions.length, borrowed, overdue, returned };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      const matchesQuery =
        !q ||
        tx.bookTitle.toLowerCase().includes(q) ||
        tx.bookIsbn.toLowerCase().includes(q) ||
        tx.borrowerName.toLowerCase().includes(q) ||
        tx.borrowerEmail.toLowerCase().includes(q);

      if (!matchesQuery) return false;

      if (statusFilter === 'borrowed') return tx.status === 'borrowed';
      if (statusFilter === 'overdue') return isTransactionOverdue(tx);
      if (statusFilter === 'returned') return tx.status === 'returned';
      return true;
    });
  }, [transactions, searchQuery, statusFilter]);

  const handleMarkReturned = async (tx: Transaction) => {
    setReturningId(tx.id);
    try {
      const book = books.find((b) => b.id === tx.bookId);
      await returnBookTransaction(tx, book);
      showToast({
        type: 'success',
        title: 'Book returned',
        description: `"${tx.bookTitle}" status changed back to Available.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Return failed',
        description: formatFirestoreErrorMessage(err, 'Unable to mark as returned.'),
      });
    } finally {
      setReturningId(null);
    }
  };

  return (
    <Navbar
      pageTitle={isLibrarian ? 'Borrow & Return Transactions' : 'My Borrowed Books'}
      breadcrumb={
        isLibrarian ? 'Library / Transactions' : 'Library / My Borrowings'
      }
    >
      <div className="space-y-6">
        {dataError && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
          >
            Unable to sync borrowing transactions: {dataError}
          </div>
        )}

        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search by book title, ISBN, borrower name, or email..."
              label="Search transactions"
            />

            <div
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg overflow-x-auto shrink-0"
              role="group"
              aria-label="Filter transactions by status"
            >
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'borrowed', label: `Borrowed (${counts.borrowed})` },
                  { id: 'overdue', label: `Overdue (${counts.overdue})` },
                  { id: 'returned', label: `Returned (${counts.returned})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap font-mono tabular-nums ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {!dataLoading && overdueTransactions.length > 0 && (
          <section
            aria-label="Overdue notifications"
            className="bg-red-50 border border-red-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-red-900">
                  {overdueTransactions.length}{' '}
                  {overdueTransactions.length === 1 ? 'book is' : 'books are'} past the due date
                </h2>
                <p className="text-xs text-red-800 mt-0.5">
                  {isLibrarian
                    ? 'Send an overdue reminder message directly to each student’s Gmail address.'
                    : 'Send an overdue book reminder message to your Gmail address.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEmailTargets(overdueTransactions)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isLibrarian ? 'Send Overdue Notices via Gmail' : 'Notify My Gmail'}
              </span>
            </button>
          </section>
        )}

        <TransactionTable
          transactions={filteredTransactions}
          isLibrarian={isLibrarian}
          returningId={returningId}
          onMarkReturned={(tx) => void handleMarkReturned(tx)}
          onSendOverdueNotice={(tx) => setEmailTargets([tx])}
          notifiedIds={notifiedIds}
          loading={dataLoading}
        />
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
