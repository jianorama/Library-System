import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { type BookCategory } from '../types/library';
import { db, handleFirestoreError, OperationType } from './firebase';
import { addDaysISO, getTodayISO } from './transactions';

interface SeedBook {
  title: string;
  author: string;
  category: BookCategory;
  isbn: string;
  copies: number;
  availableCopies: number;
  shelfLocation: string;
  publishedYear: number;
}

const SAMPLE_BOOKS: SeedBook[] = [
  {
    title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
    author: 'Robert C. Martin',
    category: 'Software Engineering',
    isbn: '978-0132350884',
    copies: 3,
    availableCopies: 2,
    shelfLocation: 'LIB-SE-01',
    publishedYear: 2008,
  },
  {
    title: 'Eloquent JavaScript (4th Edition)',
    author: 'Marijn Haverbeke',
    category: 'Web Development',
    isbn: '978-1718504103',
    copies: 4,
    availableCopies: 4,
    shelfLocation: 'LIB-WEB-04',
    publishedYear: 2024,
  },
  {
    title: 'Database System Concepts (7th Edition)',
    author: 'Abraham Silberschatz, Henry F. Korth',
    category: 'Database',
    isbn: '978-0078022159',
    copies: 2,
    availableCopies: 1,
    shelfLocation: 'LIB-DB-02',
    publishedYear: 2019,
  },
  {
    title: 'Computer Networking: A Top-Down Approach',
    author: 'James F. Kurose, Keith W. Ross',
    category: 'Networking',
    isbn: '978-0136681557',
    copies: 2,
    availableCopies: 2,
    shelfLocation: 'LIB-NET-03',
    publishedYear: 2021,
  },
  {
    title: 'Introduction to Algorithms (4th Edition)',
    author: 'Thomas H. Cormen, Charles E. Leiserson',
    category: 'Programming',
    isbn: '978-0262046305',
    copies: 1,
    availableCopies: 0,
    shelfLocation: 'LIB-PRG-07',
    publishedYear: 2022,
  },
  {
    title: 'Learning React: Modern Patterns for Developing React Apps',
    author: 'Alex Banks, Eve Porcello',
    category: 'Web Development',
    isbn: '978-1492051725',
    copies: 3,
    availableCopies: 3,
    shelfLocation: 'LIB-WEB-09',
    publishedYear: 2020,
  },
  {
    title: 'Security Engineering: A Guide to Building Dependable Distributed Systems',
    author: 'Ross Anderson',
    category: 'Information Security',
    isbn: '978-1119642787',
    copies: 2,
    availableCopies: 2,
    shelfLocation: 'LIB-SEC-01',
    publishedYear: 2020,
  },
  {
    title: 'Research Methods in Information Technology',
    author: 'SorSU Faculty Committee',
    category: 'General Reference',
    isbn: '978-9719990012',
    copies: 5,
    availableCopies: 5,
    shelfLocation: 'LIB-REF-02',
    publishedYear: 2023,
  },
];

const SAMPLE_BORROWERS = [
  {
    studentId: '2023-0104',
    name: 'Ma. Elena Reyes',
    email: 'elena.reyes@sorsu.edu.ph',
    course: 'BSIT 3A',
    contactNumber: '0917-555-0142',
  },
  {
    studentId: '2023-0218',
    name: 'Carlo Mendoza',
    email: 'carlo.mendoza@sorsu.edu.ph',
    course: 'BSCS 3B',
    contactNumber: '0918-555-0189',
  },
  {
    studentId: '2024-0087',
    name: 'Alyssa Villanueva',
    email: 'alyssa.villanueva@sorsu.edu.ph',
    course: 'BSIS 2A',
    contactNumber: '0927-555-0115',
  },
  {
    studentId: '2024-0311',
    name: 'Rafael Navarro',
    email: 'rafael.navarro@sorsu.edu.ph',
    course: 'ACT 2A',
    contactNumber: '0999-555-0164',
  },
];

export async function seedSampleLibraryData(uid: string): Promise<void> {
  const today = getTodayISO();

  // Phase 1: Create Books (starting with full availableCopies) & Borrowers
  const primaryBatch = writeBatch(db);

  const bookIds: string[] = [];
  for (const book of SAMPLE_BOOKS) {
    const bookRef = doc(collection(db, 'books'));
    bookIds.push(bookRef.id);
    primaryBatch.set(bookRef, {
      ...book,
      availableCopies: book.copies,
      status: 'available',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const borrowerIds: string[] = [];
  for (const borrower of SAMPLE_BORROWERS) {
    const borrowerRef = doc(collection(db, 'borrowers'));
    borrowerIds.push(borrowerRef.id);
    primaryBatch.set(borrowerRef, {
      ...borrower,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await primaryBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'books/borrowers (seed)');
  }

  // Phase 2: Create Transactions and atomically decrement book availableCopies
  const txBatch = writeBatch(db);

  // 1. Active loan (Clean Code -> Elena Reyes)
  const tx1 = doc(collection(db, 'transactions'));
  const cleanCodeAvailable = Math.max(0, SAMPLE_BOOKS[0].copies - 1);
  txBatch.set(tx1, {
    bookId: bookIds[0],
    bookTitle: SAMPLE_BOOKS[0].title,
    bookIsbn: SAMPLE_BOOKS[0].isbn,
    borrowerId: borrowerIds[0],
    borrowerName: SAMPLE_BORROWERS[0].name,
    borrowerEmail: SAMPLE_BORROWERS[0].email,
    borrowDate: addDaysISO(today, -2),
    dueDate: addDaysISO(today, 5),
    returnDate: '',
    status: 'borrowed',
    processedBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  txBatch.update(doc(db, 'books', bookIds[0]), {
    availableCopies: cleanCodeAvailable,
    status: cleanCodeAvailable > 0 ? 'available' : 'borrowed',
    updatedAt: serverTimestamp(),
  });

  // 2. Overdue loan (Introduction to Algorithms -> Carlo Mendoza, 0 copies available)
  const tx2 = doc(collection(db, 'transactions'));
  const algoAvailable = Math.max(0, SAMPLE_BOOKS[4].copies - 1);
  txBatch.set(tx2, {
    bookId: bookIds[4],
    bookTitle: SAMPLE_BOOKS[4].title,
    bookIsbn: SAMPLE_BOOKS[4].isbn,
    borrowerId: borrowerIds[1],
    borrowerName: SAMPLE_BORROWERS[1].name,
    borrowerEmail: SAMPLE_BORROWERS[1].email,
    borrowDate: addDaysISO(today, -12),
    dueDate: addDaysISO(today, -4),
    returnDate: '',
    status: 'borrowed',
    processedBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  txBatch.update(doc(db, 'books', bookIds[4]), {
    availableCopies: algoAvailable,
    status: algoAvailable > 0 ? 'available' : 'borrowed',
    updatedAt: serverTimestamp(),
  });

  // 3. Active loan (Database System Concepts -> Alyssa Villanueva)
  const tx3 = doc(collection(db, 'transactions'));
  const dbAvailable = Math.max(0, SAMPLE_BOOKS[2].copies - 1);
  txBatch.set(tx3, {
    bookId: bookIds[2],
    bookTitle: SAMPLE_BOOKS[2].title,
    bookIsbn: SAMPLE_BOOKS[2].isbn,
    borrowerId: borrowerIds[2],
    borrowerName: SAMPLE_BORROWERS[2].name,
    borrowerEmail: SAMPLE_BORROWERS[2].email,
    borrowDate: addDaysISO(today, -1),
    dueDate: addDaysISO(today, 6),
    returnDate: '',
    status: 'borrowed',
    processedBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  txBatch.update(doc(db, 'books', bookIds[2]), {
    availableCopies: dbAvailable,
    status: dbAvailable > 0 ? 'available' : 'borrowed',
    updatedAt: serverTimestamp(),
  });

  try {
    await txBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'transactions (seed)');
  }
}
