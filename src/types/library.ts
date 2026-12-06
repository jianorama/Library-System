import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'librarian' | 'student';

export const BOOK_CATEGORIES = [
  'Programming',
  'Networking',
  'Database',
  'Web Development',
  'Software Engineering',
  'Information Security',
  'General Reference',
] as const;

export type BookCategory = string;

export type BookStatus = 'available' | 'borrowed';
export type TransactionStatus = 'borrowed' | 'returned';

export const BOOTSTRAPPED_LIBRARIAN_EMAIL = 'jianobligado@gmail.com';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_CONSTRAINTS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  isbnPattern: /^[0-9Xx-]+$/,
  studentIdPattern: /^[a-zA-Z0-9-]+$/,
  contactNumberPattern: /^[0-9+\-\s()]+$/,
  isoDatePattern: /^\d{4}-\d{2}-\d{2}$/,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  limits: {
    bookTitleMax: 200,
    bookAuthorMax: 160,
    categoryMin: 2,
    categoryMax: 60,
    isbnMin: 10,
    isbnMax: 20,
    copiesMin: 1,
    copiesMax: 500,
    shelfLocationMax: 60,
    yearMin: 1900,
    yearMax: 2100,
    studentIdMin: 3,
    studentIdMax: 32,
    borrowerNameMin: 2,
    borrowerNameMax: 120,
    emailMin: 5,
    emailMax: 180,
    courseMin: 2,
    courseMax: 80,
    contactMin: 7,
    contactMax: 24,
  },
} as const;

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  studentId?: string;
  adminId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  category: BookCategory;
  isbn: string;
  copies: number;
  availableCopies: number;
  status: BookStatus;
  shelfLocation: string;
  publishedYear: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BookInput {
  title: string;
  author: string;
  category: BookCategory;
  isbn: string;
  copies: number;
  shelfLocation: string;
  publishedYear: number;
}

export interface Borrower {
  id: string;
  studentId: string;
  name: string;
  email: string;
  course: string;
  contactNumber: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BorrowerInput {
  studentId: string;
  name: string;
  email: string;
  course: string;
  contactNumber: string;
}

export interface Transaction {
  id: string;
  bookId: string;
  bookTitle: string;
  bookIsbn: string;
  borrowerId: string;
  borrowerName: string;
  borrowerEmail: string;
  borrowDate: string;
  dueDate: string;
  returnDate: string;
  status: TransactionStatus;
  processedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BorrowInput {
  bookId: string;
  borrowerId: string;
  borrowDate: string;
  dueDate: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
