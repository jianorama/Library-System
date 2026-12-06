import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Mail, Send } from 'lucide-react';
import {
  buildOverdueEmailContent,
  getGmailAccessToken,
  sendOverdueEmailViaGmail,
} from '../services/gmail';
import { getDaysOverdue } from '../services/transactions';
import type { Transaction } from '../types/library';
import { Modal } from './Modal';

interface OverdueEmailModalProps {
  open: boolean;
  overdueTransactions: Transaction[];
  isLibrarian: boolean;
  onClose: () => void;
  onSent: (sentIds: string[]) => void;
}

export function OverdueEmailModal({
  open,
  overdueTransactions,
  isLibrarian,
  onClose,
  onSent,
}: OverdueEmailModalProps) {
  const [customNote, setCustomNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCustomNote('');
      setError(null);
    }
  }, [open]);

  const previewSample = overdueTransactions[0]
    ? buildOverdueEmailContent(overdueTransactions[0])
    : null;
  const needsAuthPrompt = !getGmailAccessToken();

  const handleConfirmSend = async (e: FormEvent) => {
    e.preventDefault();
    if (overdueTransactions.length === 0) return;

    setError(null);
    setSending(true);
    const sentIds: string[] = [];

    try {
      for (const tx of overdueTransactions) {
        await sendOverdueEmailViaGmail(tx, customNote);
        sentIds.push(tx.id);
      }
      setCustomNote('');
      onSent(sentIds);
    } catch (err) {
      if (sentIds.length > 0) {
        onSent(sentIds);
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to send overdue email notice via Gmail.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      title={
        overdueTransactions.length === 1
          ? 'Send Overdue Book Notice via Gmail'
          : `Send ${overdueTransactions.length} Overdue Book Notices via Gmail`
      }
      subtitle={
        isLibrarian
          ? 'Confirm sending an overdue reminder email to each listed student borrower.'
          : 'Confirm sending an overdue book reminder email to your Gmail address.'
      }
      onClose={() => {
        if (!sending) {
          setError(null);
          onClose();
        }
      }}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={(e) => void handleConfirmSend(e)} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
          >
            {error}
          </div>
        )}

        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-900">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
            <span>
              {overdueTransactions.length}{' '}
              {overdueTransactions.length === 1
                ? 'overdue borrowing item'
                : 'overdue borrowing items'}{' '}
              selected for Gmail notification
            </span>
          </div>

          <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {overdueTransactions.map((tx) => {
              const days = getDaysOverdue(tx);
              return (
                <li
                  key={tx.id}
                  className="text-xs bg-white border border-red-100 rounded-md px-3 py-2 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {tx.bookTitle}
                    </p>
                    <p className="text-slate-600 truncate">
                      {tx.borrowerName} · {tx.borrowerEmail}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-red-700 shrink-0">
                    {days}d overdue
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {previewSample && (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Mail className="w-3.5 h-3.5 text-maroon-700" aria-hidden="true" />
              <span>Email Preview</span>
            </div>
            <p className="text-xs text-slate-600">
              <span className="font-medium text-slate-800">Subject:</span>{' '}
              {overdueTransactions.length === 1
                ? previewSample.subject
                : 'Overdue Library Book Notice: <Book Title>'}
            </p>
            <p className="text-xs text-slate-500 leading-relaxed whitespace-pre-line max-h-28 overflow-y-auto border-t border-slate-200 pt-2 mt-1">
              {previewSample.body}
            </p>
          </div>
        )}

        <div>
          <label
            htmlFor="overdue-custom-note"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Optional Additional Note
          </label>
          <textarea
            id="overdue-custom-note"
            rows={2}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            maxLength={400}
            placeholder="e.g., Please drop by the SorSU Bulan Library desk before 5:00 PM."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none resize-none"
          />
        </div>

        {needsAuthPrompt && (
          <p className="text-xs text-slate-500">
            Gmail will ask you to confirm send permission in a Google popup before delivering the message.
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            disabled={sending}
            onClick={() => {
              setError(null);
              onClose();
            }}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={sending || overdueTransactions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>
              {sending
                ? 'Sending via Gmail...'
                : `Confirm & Send ${overdueTransactions.length === 1 ? 'Email' : `${overdueTransactions.length} Emails`}`}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
