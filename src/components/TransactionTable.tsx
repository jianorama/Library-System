import { AlertTriangle, CheckCircle2, Clock, Mail, RotateCcw } from 'lucide-react';
import { getDaysOverdue, isTransactionOverdue } from '../services/transactions';
import type { Transaction } from '../types/library';

interface TransactionTableProps {
  transactions: Transaction[];
  isLibrarian: boolean;
  returningId?: string | null;
  onMarkReturned?: (tx: Transaction) => void;
  onSendOverdueNotice?: (tx: Transaction) => void;
  notifiedIds?: Set<string>;
  loading?: boolean;
}

export function TransactionTable({
  transactions,
  isLibrarian,
  returningId = null,
  onMarkReturned,
  onSendOverdueNotice,
  notifiedIds,
  loading = false,
}: TransactionTableProps) {
  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-10 bg-slate-100 rounded-lg" />
        ))}
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-sm font-medium text-slate-900">
          No borrowing transactions found
        </p>
        <p className="text-xs text-slate-500 mt-1">
          {isLibrarian
            ? 'Record a new borrowing transaction or adjust your search filter.'
            : 'Books borrowed under your registered email will appear here.'}
        </p>
      </div>
    );
  }

  const hasAnyOverdueAction =
    Boolean(onSendOverdueNotice) && transactions.some((tx) => isTransactionOverdue(tx));
  const showActionColumn = isLibrarian || hasAnyOverdueAction;

  return (
    <>
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Book</th>
                <th className="py-3 px-4">Borrower</th>
                <th className="py-3 px-4">Borrow Date</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Return Date</th>
                <th className="py-3 px-4">Status</th>
                {showActionColumn && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {transactions.map((tx) => {
                const overdue = isTransactionOverdue(tx);
                const daysOverdue = overdue ? getDaysOverdue(tx) : 0;

                return (
                  <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 max-w-[260px]">
                      <p className="font-medium text-slate-900 truncate" title={tx.bookTitle}>
                        {tx.bookTitle}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">ISBN {tx.bookIsbn}</p>
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <p className="font-medium text-slate-900 truncate">{tx.borrowerName}</p>
                      <p className="text-xs text-slate-500 truncate">{tx.borrowerEmail}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {tx.borrowDate}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono tabular-nums text-xs whitespace-nowrap ${
                        overdue ? 'font-semibold text-red-700' : 'text-slate-700'
                      }`}
                    >
                      {tx.dueDate}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {tx.returnDate || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {tx.status === 'returned' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Returned</span>
                        </span>
                      ) : overdue ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Overdue ({daysOverdue}d)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Borrowed</span>
                        </span>
                      )}
                    </td>
                    {showActionColumn && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {overdue && onSendOverdueNotice && (
                            <button
                              type="button"
                              onClick={() => onSendOverdueNotice(tx)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors"
                            >
                              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {notifiedIds?.has(tx.id)
                                  ? 'Resend Notice'
                                  : isLibrarian
                                    ? 'Send Notice'
                                    : 'Notify Gmail'}
                              </span>
                            </button>
                          )}
                          {isLibrarian ? (
                            tx.status === 'borrowed' ? (
                              <button
                                type="button"
                                disabled={returningId === tx.id}
                                onClick={() => onMarkReturned?.(tx)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-50 transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {returningId === tx.id ? 'Returning...' : 'Mark Returned'}
                                </span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Completed</span>
                            )
                          ) : (
                            !overdue && <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {transactions.map((tx) => {
          const overdue = isTransactionOverdue(tx);
          const daysOverdue = overdue ? getDaysOverdue(tx) : 0;

          return (
            <article
              key={tx.id}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                    {tx.bookTitle}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tx.borrowerName} · {tx.borrowerEmail}
                  </p>
                </div>

                {tx.status === 'returned' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Returned</span>
                  </span>
                ) : overdue ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Overdue ({daysOverdue}d)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Borrowed</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="block text-slate-400">Borrowed</span>
                  <span className="font-mono tabular-nums text-slate-700">{tx.borrowDate}</span>
                </div>
                <div>
                  <span className="block text-slate-400">Due</span>
                  <span
                    className={`font-mono tabular-nums ${
                      overdue ? 'font-semibold text-red-700' : 'text-slate-700'
                    }`}
                  >
                    {tx.dueDate}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-400">Returned</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {tx.returnDate || '—'}
                  </span>
                </div>
              </div>

              {(overdue && onSendOverdueNotice) || (isLibrarian && tx.status === 'borrowed') ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  {overdue && onSendOverdueNotice && (
                    <button
                      type="button"
                      onClick={() => onSendOverdueNotice(tx)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {notifiedIds?.has(tx.id)
                          ? 'Resend Gmail Notice'
                          : isLibrarian
                            ? 'Send Gmail Notice'
                            : 'Notify My Gmail'}
                      </span>
                    </button>
                  )}
                  {isLibrarian && tx.status === 'borrowed' && (
                    <button
                      type="button"
                      disabled={returningId === tx.id}
                      onClick={() => onMarkReturned?.(tx)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-50 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{returningId === tx.id ? 'Returning...' : 'Mark Returned'}</span>
                    </button>
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </>
  );
}
