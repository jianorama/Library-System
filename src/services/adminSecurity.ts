import { reauthenticateWithPopup } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { UserRole } from '../types/library';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';

function getSecurityCollection(scope: UserRole): 'adminSecurity' | 'studentSecurity' {
  return scope === 'librarian' ? 'adminSecurity' : 'studentSecurity';
}

export interface PrivacySecurityStatus {
  configured: boolean;
  salt?: string;
  passwordHash?: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function hashPasscode(saltHex: string, passcode: string): Promise<string> {
  const encoded = new TextEncoder().encode(`${saltHex}:${passcode}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function getPrivacySecurityStatus(
  uid: string,
  scope: UserRole = 'librarian'
): Promise<PrivacySecurityStatus> {
  const colName = getSecurityCollection(scope);
  const path = `${colName}/${uid}`;
  try {
    const snap = await getDoc(doc(db, colName, uid));
    if (!snap.exists()) {
      return { configured: false };
    }
    const data = snap.data() as { salt?: string; passwordHash?: string };
    if (!data.salt || !data.passwordHash) {
      return { configured: false };
    }
    return {
      configured: true,
      salt: data.salt,
      passwordHash: data.passwordHash,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createPrivacyPasscode(
  uid: string,
  passcode: string,
  scope: UserRole = 'librarian'
): Promise<void> {
  if (passcode.length < 6) {
    throw new Error('Privacy password must be at least 6 characters.');
  }
  if (passcode.length > 128) {
    throw new Error('Privacy password must be 128 characters or fewer.');
  }

  const colName = getSecurityCollection(scope);
  const salt = generateSaltHex();
  const passwordHash = await hashPasscode(salt, passcode);
  const path = `${colName}/${uid}`;

  try {
    await setDoc(doc(db, colName, uid), {
      uid,
      salt,
      passwordHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePrivacyPasscode(
  uid: string,
  newPasscode: string,
  scope: UserRole = 'librarian'
): Promise<void> {
  if (newPasscode.length < 6) {
    throw new Error('Privacy password must be at least 6 characters.');
  }
  if (newPasscode.length > 128) {
    throw new Error('Privacy password must be 128 characters or fewer.');
  }

  const colName = getSecurityCollection(scope);
  const salt = generateSaltHex();
  const passwordHash = await hashPasscode(salt, newPasscode);
  const path = `${colName}/${uid}`;

  try {
    await updateDoc(doc(db, colName, uid), {
      salt,
      passwordHash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyPrivacyPasscode(
  uid: string,
  passcode: string,
  scope: UserRole = 'librarian'
): Promise<boolean> {
  const status = await getPrivacySecurityStatus(uid, scope);
  if (!status.configured || !status.salt || !status.passwordHash) {
    return false;
  }
  const computed = await hashPasscode(status.salt, passcode);
  return constantTimeEquals(computed, status.passwordHash);
}

export async function reauthenticateUserWithGoogle(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No authenticated session found.');
  }
  try {
    await reauthenticateWithPopup(user, googleProvider);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('popup-closed-by-user')) {
      throw new Error('Google verification was canceled before completing.');
    }
    if (msg.includes('user-mismatch')) {
      throw new Error('Please verify using the same Google account currently signed in.');
    }
    throw error;
  }
}
