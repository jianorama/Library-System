import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BLUEPRINT_CONSTRAINTS,
  type Borrower,
  type BorrowerInput,
} from '../types/library';
import { db, handleFirestoreError, OperationType } from './firebase';

const BORROWERS_COLLECTION = 'borrowers';

export function validateBorrowerInput(
  input: BorrowerInput
): Partial<Record<keyof BorrowerInput, string>> {
  const errors: Partial<Record<keyof BorrowerInput, string>> = {};
  const studentId = input.studentId.trim();
  const name = input.name.trim();
  const email = input.email.trim();
  const course = input.course.trim();
  const contactNumber = input.contactNumber.trim();
  const { limits } = BLUEPRINT_CONSTRAINTS;

  if (!studentId) {
    errors.studentId = 'Student or employee ID is required.';
  } else if (
    studentId.length < limits.studentIdMin ||
    studentId.length > limits.studentIdMax ||
    !BLUEPRINT_CONSTRAINTS.studentIdPattern.test(studentId)
  ) {
    errors.studentId = 'ID must be 3–32 alphanumeric characters or hyphens (e.g., 2024-0142).';
  }

  if (!name) {
    errors.name = 'Full name is required.';
  } else if (name.length < limits.borrowerNameMin || name.length > limits.borrowerNameMax) {
    errors.name = `Name must be between ${limits.borrowerNameMin} and ${limits.borrowerNameMax} characters.`;
  }

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (
    email.length < limits.emailMin ||
    email.length > limits.emailMax ||
    !BLUEPRINT_CONSTRAINTS.emailPattern.test(email)
  ) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!course) {
    errors.course = 'Course or department is required.';
  } else if (course.length < limits.courseMin || course.length > limits.courseMax) {
    errors.course = `Course must be between ${limits.courseMin} and ${limits.courseMax} characters.`;
  }

  if (!contactNumber) {
    errors.contactNumber = 'Contact number is required.';
  } else if (
    contactNumber.length < limits.contactMin ||
    contactNumber.length > limits.contactMax ||
    !BLUEPRINT_CONSTRAINTS.contactNumberPattern.test(contactNumber)
  ) {
    errors.contactNumber = 'Enter a valid 7–24 digit phone number.';
  }

  return errors;
}

export function subscribeBorrowers(
  onData: (borrowers: Borrower[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, BORROWERS_COLLECTION), orderBy('name', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Borrower[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Borrower, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, BORROWERS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createBorrower(input: BorrowerInput, uid: string): Promise<string> {
  const payload = {
    studentId: input.studentId.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.studentIdMax),
    name: input.name.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.borrowerNameMax),
    email: input.email.trim().toLowerCase().slice(0, BLUEPRINT_CONSTRAINTS.limits.emailMax),
    course: input.course.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.courseMax),
    contactNumber: input.contactNumber.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.contactMax),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(collection(db, BORROWERS_COLLECTION), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, BORROWERS_COLLECTION);
  }
}

export async function updateBorrower(
  borrowerId: string,
  input: BorrowerInput
): Promise<void> {
  const path = `${BORROWERS_COLLECTION}/${borrowerId}`;
  try {
    await updateDoc(doc(db, BORROWERS_COLLECTION, borrowerId), {
      studentId: input.studentId.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.studentIdMax),
      name: input.name.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.borrowerNameMax),
      email: input.email.trim().toLowerCase().slice(0, BLUEPRINT_CONSTRAINTS.limits.emailMax),
      course: input.course.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.courseMax),
      contactNumber: input.contactNumber.trim().slice(0, BLUEPRINT_CONSTRAINTS.limits.contactMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBorrower(borrowerId: string): Promise<void> {
  const path = `${BORROWERS_COLLECTION}/${borrowerId}`;
  try {
    await deleteDoc(doc(db, BORROWERS_COLLECTION, borrowerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getSelfBorrower(uid: string): Promise<Borrower | null> {
  const path = `${BORROWERS_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, BORROWERS_COLLECTION, uid));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<Borrower, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureSelfBorrowerRegistered(params: {
  uid: string;
  studentId: string;
  name: string;
  email: string;
  course?: string;
  contactNumber?: string;
}): Promise<Borrower> {
  const { limits, studentIdPattern, contactNumberPattern, emailPattern } =
    BLUEPRINT_CONSTRAINTS;
  const borrowerRef = doc(db, BORROWERS_COLLECTION, params.uid);
  const path = `${BORROWERS_COLLECTION}/${params.uid}`;

  const rawId = params.studentId.trim().toUpperCase();
  const safeStudentId =
    rawId.length >= limits.studentIdMin &&
    rawId.length <= limits.studentIdMax &&
    studentIdPattern.test(rawId)
      ? rawId
      : `STU-${params.uid.slice(0, 8)}`;

  const trimmedName = params.name.trim();
  const safeName = (
    trimmedName.length >= limits.borrowerNameMin ? trimmedName : 'Library Student'
  ).slice(0, limits.borrowerNameMax);

  const rawEmail = params.email.trim().toLowerCase().slice(0, limits.emailMax);
  const safeEmail =
    rawEmail.length >= limits.emailMin && emailPattern.test(rawEmail)
      ? rawEmail
      : `${params.uid.slice(0, 8)}@student.local`;

  const trimmedCourse = (params.course ?? '').trim();
  const safeCourse = (
    trimmedCourse.length >= limits.courseMin ? trimmedCourse : 'SorSU Student'
  ).slice(0, limits.courseMax);

  const trimmedContact = (params.contactNumber ?? '').trim();
  const safeContact =
    trimmedContact.length >= limits.contactMin &&
    trimmedContact.length <= limits.contactMax &&
    contactNumberPattern.test(trimmedContact)
      ? trimmedContact
      : '000-0000';

  let existingSnap;
  try {
    existingSnap = await getDoc(borrowerRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    const newBorrower = {
      studentId: safeStudentId,
      name: safeName,
      email: safeEmail,
      course: safeCourse,
      contactNumber: safeContact,
      createdBy: params.uid,
    };
    try {
      await setDoc(borrowerRef, {
        ...newBorrower,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return {
      id: params.uid,
      ...newBorrower,
    };
  }

  const existingData = existingSnap.data() as Partial<Borrower>;
  const nextCourse = trimmedCourse ? safeCourse : (existingData.course ?? safeCourse);
  const nextContact = trimmedContact ? safeContact : (existingData.contactNumber ?? safeContact);

  if (
    existingData.studentId === safeStudentId &&
    existingData.name === safeName &&
    existingData.email === safeEmail &&
    existingData.course === nextCourse &&
    existingData.contactNumber === nextContact
  ) {
    return {
      id: params.uid,
      studentId: safeStudentId,
      name: safeName,
      email: safeEmail,
      course: nextCourse,
      contactNumber: nextContact,
      createdBy: existingData.createdBy ?? params.uid,
      createdAt: existingData.createdAt,
      updatedAt: existingData.updatedAt,
    };
  }

  try {
    await updateDoc(borrowerRef, {
      studentId: safeStudentId,
      name: safeName,
      email: safeEmail,
      course: nextCourse,
      contactNumber: nextContact,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    id: params.uid,
    studentId: safeStudentId,
    name: safeName,
    email: safeEmail,
    course: nextCourse,
    contactNumber: nextContact,
    createdBy: existingData.createdBy ?? params.uid,
    createdAt: existingData.createdAt,
  };
}
