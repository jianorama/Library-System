import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BLUEPRINT_CONSTRAINTS,
  type Book,
  type BookInput,
} from '../types/library';
import { db, handleFirestoreError, OperationType } from './firebase';

const BOOKS_COLLECTION = 'books';

export function validateBookInput(
  input: BookInput,
  existingBook?: Book
): Partial<Record<keyof BookInput, string>> {
  const errors: Partial<Record<keyof BookInput, string>> = {};
  const title = input.title.trim();
  const author = input.author.trim();
  const category = input.category.trim();
  const isbn = input.isbn.trim();
  const shelfLocation = input.shelfLocation.trim();
  const { limits } = BLUEPRINT_CONSTRAINTS;

  if (!title) {
    errors.title = 'Book title is required.';
  } else if (title.length > limits.bookTitleMax) {
    errors.title = `Title must be ${limits.bookTitleMax} characters or fewer.`;
  }

  if (!author) {
    errors.author = 'Author name is required.';
  } else if (author.length > limits.bookAuthorMax) {
    errors.author = `Author must be ${limits.bookAuthorMax} characters or fewer.`;
  }

  if (!category || category === '__add_more__') {
    errors.category = 'Please select or enter a category.';
  } else if (category.length < limits.categoryMin || category.length > limits.categoryMax) {
    errors.category = `Category must be between ${limits.categoryMin} and ${limits.categoryMax} characters.`;
  }

  if (!isbn) {
    errors.isbn = 'ISBN is required.';
  } else if (
    isbn.length < limits.isbnMin ||
    isbn.length > limits.isbnMax ||
    !BLUEPRINT_CONSTRAINTS.isbnPattern.test(isbn)
  ) {
    errors.isbn = 'Enter a valid 10 to 20 character ISBN (digits, hyphens, or X).';
  }

  if (!Number.isInteger(input.copies) || input.copies < limits.copiesMin || input.copies > limits.copiesMax) {
    errors.copies = `Total copies must be a whole number between ${limits.copiesMin} and ${limits.copiesMax}.`;
  } else if (existingBook) {
    const borrowedCount = existingBook.copies - existingBook.availableCopies;
    if (input.copies < borrowedCount) {
      errors.copies = `Cannot reduce copies below currently borrowed count (${borrowedCount}).`;
    }
  }

  if (!shelfLocation) {
    errors.shelfLocation = 'Shelf location is required.';
  } else if (shelfLocation.length > limits.shelfLocationMax) {
    errors.shelfLocation = `Shelf location must be ${limits.shelfLocationMax} characters or fewer.`;
  }

  if (
    !Number.isInteger(input.publishedYear) ||
    input.publishedYear < limits.yearMin ||
    input.publishedYear > limits.yearMax
  ) {
    errors.publishedYear = `Published year must be between ${limits.yearMin} and ${limits.yearMax}.`;
  }

  return errors;
}

export function subscribeBooks(
  onData: (books: Book[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, BOOKS_COLLECTION), orderBy('title', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Book[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Book, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, BOOKS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createBook(input: BookInput, uid: string): Promise<string> {
  const payload = {
    title: input.title.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.bookTitleMax),
    author: input.author.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.bookAuthorMax),
    category: input.category.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.categoryMax),
    isbn: input.isbn.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.isbnMax),
    copies: Math.trunc(input.copies),
    availableCopies: Math.trunc(input.copies),
    status: 'available' as const,
    shelfLocation: input.shelfLocation.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.shelfLocationMax),
    publishedYear: Math.trunc(input.publishedYear),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(collection(db, BOOKS_COLLECTION), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, BOOKS_COLLECTION);
  }
}

export async function updateBook(
  bookId: string,
  existingBook: Book,
  input: BookInput
): Promise<void> {
  const borrowedCount = Math.max(0, existingBook.copies - existingBook.availableCopies);
  const nextCopies = Math.trunc(input.copies);
  const nextAvailable = Math.max(0, nextCopies - borrowedCount);
  const nextStatus = nextAvailable > 0 ? 'available' : 'borrowed';
  const path = `${BOOKS_COLLECTION}/${bookId}`;

  try {
    await updateDoc(doc(db, BOOKS_COLLECTION, bookId), {
      title: input.title.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.bookTitleMax),
      author: input.author.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.bookAuthorMax),
      category: input.category.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.categoryMax),
      isbn: input.isbn.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.isbnMax),
      copies: nextCopies,
      availableCopies: nextAvailable,
      status: nextStatus,
      shelfLocation: input.shelfLocation.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.shelfLocationMax),
      publishedYear: Math.trunc(input.publishedYear),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBook(bookId: string): Promise<void> {
  const path = `${BOOKS_COLLECTION}/${bookId}`;
  try {
    await deleteDoc(doc(db, BOOKS_COLLECTION, bookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
