import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BLUEPRINT_CONSTRAINTS,
  type Book,
  type Borrower,
  type BorrowInput,
  type Transaction,
} from '../types/library';
import { db, handleFirestoreError, OperationType } from './firebase';

const TRANSACTIONS_COLLECTION = 'transactions';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function isTransactionOverdue(tx: Transaction, todayISO = getTodayISO()): boolean {
  return tx.status === 'borrowed' && tx.dueDate < todayISO;
}

export function getDaysOverdue(tx: Transaction, todayISO = getTodayISO()): number {
  if (!isTransactionOverdue(tx, todayISO)) return 0;
  const due = new Date(`${tx.dueDate}T00:00:00`);
  const today = new Date(`${todayISO}T00:00:00`);
  return Math.max(1, Math.round((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
}

export function validateBorrowInput(
  input: BorrowInput,
  selectedBook?: Book
): Partial<Record<keyof BorrowInput, string>> {
  const errors: Partial<Record<keyof BorrowInput, string>> = {};

  if (!input.bookId) {
    errors.bookId = 'Please select a book from the catalog.';
  } else if (selectedBook && selectedBook.availableCopies <= 0) {
    errors.bookId = 'This book currently has no available copies for borrowing.';
  }

  if (!input.borrowerId) {
    errors.borrowerId = 'Please select a registered borrower.';
  }

  if (!input.borrowDate || !BLUEPRINT_CONSTRAINTS.isoDatePattern.test(input.borrowDate)) {
    errors.borrowDate = 'Please enter a valid borrow date.';
  }

  if (!input.dueDate || !BLUEPRINT_CONSTRAINTS.isoDatePattern.test(input.dueDate)) {
    errors.dueDate = 'Please enter a valid due date.';
  } else if (
    input.borrowDate &&
    BLUEPRINT_CONSTRAINTS.isoDatePattern.test(input.borrowDate) &&
    input.dueDate <= input.borrowDate
  ) {
    errors.dueDate = 'Due date must be strictly later than the borrow date.';
  }

  return errors;
}

export function subscribeAllTransactions(
  onData: (transactions: Transaction[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, TRANSACTIONS_COLLECTION), orderBy('borrowDate', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Transaction[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Transaction, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, TRANSACTIONS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeStudentTransactions(
  email: string,
  onData: (transactions: Transaction[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where('borrowerEmail', '==', normalizedEmail)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Transaction[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Transaction, 'id'>),
        }))
        .sort((a, b) => b.borrowDate.localeCompare(a.borrowDate));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, TRANSACTIONS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function borrowBookTransaction(
  book: Book,
  borrower: Pick<Borrower, 'id' | 'name' | 'email'>,
  borrowDate: string,
  dueDate: string,
  uid: string
): Promise<string> {
  if (book.availableCopies <= 0 || book.status === 'borrowed') {
    throw new Error('This book is already borrowed and has no available copies.');
  }

  const safeName = borrower.name.trim().length >= BLUEPRINT_CONSTRAINTS.limits.borrowerNameMin
    ? borrower.name.trim()
    : 'Library Student';

  const batch = writeBatch(db);
  const txRef = doc(collection(db, TRANSACTIONS_COLLECTION));
  const bookRef = doc(db, 'books', book.id);

  const nextAvailable = Math.max(0, book.availableCopies - 1);
  const nextStatus = nextAvailable > 0 ? 'available' : 'borrowed';

  batch.set(txRef, {
    bookId: book.id,
    bookTitle: book.title.slice(0, BLUEPRINT_CONSTRAINTS.limits.bookTitleMax),
    bookIsbn: book.isbn.slice(0, BLUEPRINT_CONSTRAINTS.limits.isbnMax),
    borrowerId: borrower.id,
    borrowerName: safeName.slice(0, BLUEPRINT_CONSTRAINTS.limits.borrowerNameMax),
    borrowerEmail: borrower.email.trim().toLowerCase().slice(0, BLUEPRINT_CONSTRAINTS.limits.emailMax),
    borrowDate,
    dueDate,
    returnDate: '',
    status: 'borrowed',
    processedBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(bookRef, {
    availableCopies: nextAvailable,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return txRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${TRANSACTIONS_COLLECTION}/${txRef.id}`);
  }
}

export async function returnBookTransaction(
  tx: Transaction,
  currentBook?: Book
): Promise<void> {
  if (tx.status === 'returned') {
    return;
  }

  const batch = writeBatch(db);
  const txRef = doc(db, TRANSACTIONS_COLLECTION, tx.id);
  const todayISO = getTodayISO();

  batch.update(txRef, {
    status: 'returned',
    returnDate: todayISO,
    updatedAt: serverTimestamp(),
  });

  if (currentBook) {
    const bookRef = doc(db, 'books', currentBook.id);
    const nextAvailable = Math.min(currentBook.copies, currentBook.availableCopies + 1);
    batch.update(bookRef, {
      availableCopies: nextAvailable,
      status: nextAvailable > 0 ? 'available' : 'borrowed',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${TRANSACTIONS_COLLECTION}/${tx.id}`);
  }
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  const path = `${TRANSACTIONS_COLLECTION}/${transactionId}`;
  try {
    await deleteDoc(doc(db, TRANSACTIONS_COLLECTION, transactionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
