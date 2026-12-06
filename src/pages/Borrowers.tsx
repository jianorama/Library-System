import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { BorrowerForm } from '../components/BorrowerForm';
import { Modal } from '../components/Modal';
import { Navbar } from '../components/Navbar';
import { SearchBar } from '../components/SearchBar';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import {
  createBorrower,
  deleteBorrower,
  updateBorrower,
} from '../services/borrowers';
import { formatFirestoreErrorMessage } from '../services/firebase';
import type { Borrower, BorrowerInput } from '../types/library';

export function Borrowers() {
  const { firebaseUser, borrowers, transactions, dataLoading, dataError } = useLibrary();
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBorrower, setEditingBorrower] = useState<Borrower | undefined>(undefined);
  const [deletingBorrower, setDeletingBorrower] = useState<Borrower | undefined>(undefined);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const activeLoanCountByBorrower = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.status === 'borrowed') {
        counts.set(tx.borrowerId, (counts.get(tx.borrowerId) ?? 0) + 1);
      }
    }
    return counts;
  }, [transactions]);

  const filteredBorrowers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return borrowers;
    return borrowers.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.studentId.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        b.course.toLowerCase().includes(q)
    );
  }, [borrowers, searchQuery]);

  const handleOpenAdd = () => {
    setEditingBorrower(undefined);
    setModalOpen(true);
  };

  const handleOpenEdit = (borrower: Borrower) => {
    setEditingBorrower(borrower);
    setModalOpen(true);
  };

  const handleSaveBorrower = async (input: BorrowerInput) => {
    if (!firebaseUser) return;
    if (editingBorrower) {
      await updateBorrower(editingBorrower.id, input);
      showToast({
        type: 'success',
        title: 'Borrower updated',
        description: `${input.name.trim()}'s record has been saved.`,
      });
    } else {
      await createBorrower(input, firebaseUser.uid);
      showToast({
        type: 'success',
        title: 'Borrower registered',
        description: `${input.name.trim()} (${input.studentId.trim()}) is now registered.`,
      });
    }
    setModalOpen(false);
    setEditingBorrower(undefined);
  };

  const handleConfirmDelete = async () => {
    if (!deletingBorrower) return;
    setDeletingBusy(true);
    try {
      await deleteBorrower(deletingBorrower.id);
      showToast({
        type: 'success',
        title: 'Borrower removed',
        description: `${deletingBorrower.name} was deleted from the directory.`,
      });
      setDeletingBorrower(undefined);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not delete borrower',
        description: formatFirestoreErrorMessage(err, 'Please try again.'),
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <Navbar
      pageTitle="Borrowers Directory"
      breadcrumb="Library / Borrowers"
    >
      <div className="space-y-6">
        {dataError && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
          >
            Unable to sync borrower directory: {dataError}
          </div>
        )}

        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by student ID, name, course, or email..."
            label="Search borrowers"
          />
          <p className="text-xs text-slate-500">
            Showing{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {filteredBorrowers.length}
            </span>{' '}
            of{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {borrowers.length}
            </span>{' '}
            registered borrowers
          </p>
        </section>

        {dataLoading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded-lg" />
            ))}
          </div>
        ) : filteredBorrowers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              No borrowers found
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {borrowers.length === 0
                ? 'Register your first student or faculty borrower to start issuing books.'
                : 'No borrower matches your search criteria.'}
            </p>
            {borrowers.length === 0 && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Register Borrower</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">ID Number</th>
                      <th className="py-3 px-4">Full Name</th>
                      <th className="py-3 px-4">Course / Dept</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4 text-right">Active Loans</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredBorrowers.map((borrower) => {
                      const activeLoans = activeLoanCountByBorrower.get(borrower.id) ?? 0;
                      return (
                        <tr key={borrower.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 font-mono tabular-nums text-xs font-medium text-slate-800 whitespace-nowrap">
                            {borrower.studentId}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {borrower.name}
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {borrower.course}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {borrower.email}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                            {borrower.contactNumber}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                            {activeLoans}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(borrower)}
                                aria-label={`Edit ${borrower.name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingBorrower(borrower)}
                                aria-label={`Delete ${borrower.name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filteredBorrowers.map((borrower) => {
                const activeLoans = activeLoanCountByBorrower.get(borrower.id) ?? 0;
                return (
                  <article
                    key={borrower.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono tabular-nums text-slate-500">
                          {borrower.studentId} · {borrower.course}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                          {borrower.name}
                        </h3>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                        {activeLoans} active
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p className="truncate">{borrower.email}</p>
                      <p className="font-mono tabular-nums">{borrower.contactNumber}</p>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(borrower)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingBorrower(borrower)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editingBorrower ? 'Edit Borrower Record' : 'Register New Borrower'}
        subtitle="All fields are validated before saving to Cloud Firestore."
        onClose={() => {
          setModalOpen(false);
          setEditingBorrower(undefined);
        }}
      >
        <BorrowerForm
          initialBorrower={editingBorrower}
          onSubmit={handleSaveBorrower}
          onCancel={() => {
            setModalOpen(false);
            setEditingBorrower(undefined);
          }}
        />
      </Modal>

      <Modal
        open={Boolean(deletingBorrower)}
        title="Delete Borrower Record"
        onClose={() => setDeletingBorrower(undefined)}
        maxWidthClass="max-w-md"
      >
        {deletingBorrower && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-slate-900">
                {deletingBorrower.name}
              </span>{' '}
              ({deletingBorrower.studentId}) from the borrower directory?
            </p>
            {(activeLoanCountByBorrower.get(deletingBorrower.id) ?? 0) > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                This borrower still has{' '}
                {activeLoanCountByBorrower.get(deletingBorrower.id)} active unreturned book(s).
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingBorrower(undefined)}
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
                {deletingBusy ? 'Deleting...' : 'Delete Borrower'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </Navbar>
  );
}
