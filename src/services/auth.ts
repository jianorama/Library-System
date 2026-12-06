import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  BLUEPRINT_CONSTRAINTS,
  BOOTSTRAPPED_LIBRARIAN_EMAIL,
  type UserProfile,
  type UserRole,
} from '../types/library';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { clearGmailAccessToken } from './gmail';

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  clearGmailAccessToken();
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const email = (user.email ?? '').trim().toLowerCase();
  const isBootstrappedAdmin =
    email === BOOTSTRAPPED_LIBRARIAN_EMAIL && user.emailVerified;

  if (existingSnap.exists()) {
    const data = existingSnap.data() as UserProfile;
    if (isBootstrappedAdmin && data.role !== 'librarian') {
      try {
        await updateDoc(userRef, {
          role: 'librarian',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
      return { ...data, role: 'librarian' };
    }
    return data;
  }

  const displayName = (user.displayName ?? email.split('@')[0] ?? 'Library User')
    .trim()
    .slice(0, 120);

  const newProfile = {
    uid: user.uid,
    name: displayName || 'Library User',
    email: user.email ?? email,
    role: isBootstrappedAdmin ? 'librarian' : 'student',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(userRef, newProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  return {
    uid: user.uid,
    name: newProfile.name,
    email: newProfile.email,
    role: newProfile.role as 'librarian' | 'student',
  };
}

export function validateStudentId(rawStudentId: string): string | null {
  const trimmed = rawStudentId.trim();
  const { limits, studentIdPattern } = BLUEPRINT_CONSTRAINTS;
  if (!trimmed) {
    return 'Student ID is required for identification.';
  }
  if (
    trimmed.length < limits.studentIdMin ||
    trimmed.length > limits.studentIdMax ||
    !studentIdPattern.test(trimmed)
  ) {
    return 'Student ID must be 3–32 letters, numbers, or hyphens (e.g., 24012345).';
  }
  return null;
}

export async function saveUserStudentId(
  uid: string,
  rawStudentId: string
): Promise<string> {
  const validationError = validateStudentId(rawStudentId);
  if (validationError) {
    throw new Error(validationError);
  }
  const normalized = rawStudentId.trim().toUpperCase();
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      studentId: normalized,
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function saveUserStudentIdentification(
  uid: string,
  params: { studentId: string; name: string }
): Promise<{ studentId: string; name: string }> {
  const validationError = validateStudentId(params.studentId);
  if (validationError) {
    throw new Error(validationError);
  }

  const trimmedName = params.name.trim();
  const { borrowerNameMin, borrowerNameMax } = BLUEPRINT_CONSTRAINTS.limits;
  if (trimmedName.length < borrowerNameMin || trimmedName.length > borrowerNameMax) {
    throw new Error(
      `Full name must be between ${borrowerNameMin} and ${borrowerNameMax} characters.`
    );
  }

  const normalizedId = params.studentId.trim().toUpperCase();
  const safeName = trimmedName.slice(0, borrowerNameMax);
  const userPath = `users/${uid}`;

  try {
    await updateDoc(doc(db, 'users', uid), {
      studentId: normalizedId,
      name: safeName,
      updatedAt: serverTimestamp(),
    });
    return { studentId: normalizedId, name: safeName };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function updateUserRole(
  uid: string,
  role: UserRole
): Promise<UserRole> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
    return role;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export function validateAdminId(rawAdminId: string): string | null {
  const trimmed = rawAdminId.trim();
  const { limits, studentIdPattern } = BLUEPRINT_CONSTRAINTS;
  if (!trimmed) {
    return 'Librarian ID number is required.';
  }
  if (
    trimmed.length < limits.studentIdMin ||
    trimmed.length > limits.studentIdMax ||
    !studentIdPattern.test(trimmed)
  ) {
    return 'Librarian ID number must be 3–32 letters, numbers, or hyphens.';
  }
  return null;
}

export async function saveUserAdminId(
  uid: string,
  rawAdminId: string
): Promise<string> {
  const validationError = validateAdminId(rawAdminId);
  if (validationError) {
    throw new Error(validationError);
  }
  const normalized = rawAdminId.trim().toUpperCase();
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      adminId: normalized,
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}
