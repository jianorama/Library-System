import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createPrivacyPasscode,
  getPrivacySecurityStatus,
  reauthenticateUserWithGoogle,
  updatePrivacyPasscode,
  verifyPrivacyPasscode,
} from '../services/adminSecurity';
import {
  ensureUserProfile,
  saveUserAdminId,
  saveUserStudentId,
  saveUserStudentIdentification,
  signInWithGoogle,
  signOutUser,
  updateUserRole,
} from '../services/auth';
import { subscribeBooks } from '../services/books';
import {
  ensureSelfBorrowerRegistered,
  getSelfBorrower,
  subscribeBorrowers,
} from '../services/borrowers';
import { auth, formatAuthErrorMessage, formatFirestoreErrorMessage } from '../services/firebase';
import { clearGmailAccessToken } from '../services/gmail';
import {
  subscribeAllTransactions,
  subscribeStudentTransactions,
} from '../services/transactions';
import type { Book, Borrower, Transaction, UserProfile, UserRole } from '../types/library';

export type PrivacyLockState = 'checking' | 'needs_setup' | 'locked' | 'unlocked';

function getRoleUnlockKey(scope: UserRole, uid: string): string {
  return `library_${scope}_unlocked_${uid}`;
}

function getSessionScopeKey(uid: string): string {
  return `library_session_scope_${uid}`;
}

export interface StudentIdentificationInput {
  studentId: string;
  name: string;
  email: string;
  course: string;
  contactNumber: string;
}

export interface AdminIdentificationInput {
  adminId: string;
}

interface LibraryContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  ownBorrower: Borrower | null;
  effectiveRole: UserRole;
  isActualLibrarian: boolean;
  sessionScope: UserRole | null;
  canSwitchToAdmin: boolean;
  canSwitchToStudent: boolean;
  previewAsStudent: boolean;
  setPreviewAsStudent: (value: boolean) => void;
  adminLockState: PrivacyLockState;
  studentLockState: PrivacyLockState;
  privacyLockState: PrivacyLockState;
  setupPrivacyPasscode: (
    passcode: string,
    scope?: UserRole,
    studentInfo?: StudentIdentificationInput,
    adminInfo?: AdminIdentificationInput
  ) => Promise<void>;
  unlockPrivacySession: (
    passcode: string,
    scope?: UserRole,
    studentInfo?: StudentIdentificationInput,
    adminInfo?: AdminIdentificationInput
  ) => Promise<boolean>;
  changePrivacyPasscode: (
    currentPasscode: string,
    nextPasscode: string,
    scope?: UserRole
  ) => Promise<void>;
  resetPrivacyPasscodeWithGoogle: (
    nextPasscode: string,
    scope?: UserRole,
    studentInfo?: StudentIdentificationInput,
    adminInfo?: AdminIdentificationInput
  ) => Promise<void>;
  lockPrivacySession: (scope?: UserRole) => void;
  updateStudentId: (studentId: string) => Promise<void>;
  updateStudentIdentification: (params: {
    studentId: string;
    name: string;
  }) => Promise<void>;
  registerStudentBorrower: (options?: {
    studentId?: string;
    name?: string;
    email?: string;
    course?: string;
    contactNumber?: string;
  }) => Promise<void>;
  authError: string | null;
  signingIn: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  books: Book[];
  borrowers: Borrower[];
  transactions: Transaction[];
  dataLoading: boolean;
  dataError: string | null;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [ownBorrower, setOwnBorrower] = useState<Borrower | null>(null);
  const [sessionScope, setSessionScope] = useState<UserRole | null>(null);
  const [previewAsStudent, setPreviewAsStudentState] = useState(false);
  const [adminLockState, setAdminLockState] = useState<PrivacyLockState>('checking');
  const [studentLockState, setStudentLockState] = useState<PrivacyLockState>('checking');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [books, setBooks] = useState<Book[]>([]);
  const [borrowers, setBorrowers] = useState<Borrower[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        clearGmailAccessToken();
        setProfile(null);
        setOwnBorrower(null);
        setSessionScope(null);
        setPreviewAsStudentState(false);
        setAdminLockState('checking');
        setStudentLockState('checking');
        setBooks([]);
        setBorrowers([]);
        setTransactions([]);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        clearGmailAccessToken();
        setAuthError(
          'Your Google account email must be verified to access the library system.'
        );
        setProfile(null);
        setOwnBorrower(null);
        setSessionScope(null);
        setPreviewAsStudentState(false);
        setAdminLockState('locked');
        setStudentLockState('locked');
        setAuthReady(true);
        return;
      }

      try {
        const [userProfile, existingBorrower] = await Promise.all([
          ensureUserProfile(user),
          getSelfBorrower(user.uid),
        ]);
        setProfile(userProfile);
        setOwnBorrower(existingBorrower);

        setStudentLockState('checking');
        const studentSec = await getPrivacySecurityStatus(user.uid, 'student');
        const studentUnlocked =
          studentSec.configured &&
          sessionStorage.getItem(getRoleUnlockKey('student', user.uid)) === 'true';

        if (!studentSec.configured) {
          setStudentLockState('needs_setup');
        } else if (studentUnlocked) {
          setStudentLockState('unlocked');
        } else {
          setStudentLockState('locked');
        }

        localStorage.removeItem(getSessionScopeKey(user.uid));
        const storedScope = sessionStorage.getItem(getSessionScopeKey(user.uid));

        if (storedScope === 'student') {
          sessionStorage.removeItem(getRoleUnlockKey('librarian', user.uid));
          setAdminLockState('locked');
          setSessionScope('student');
          setPreviewAsStudentState(true);
        } else if (storedScope === 'librarian') {
          sessionStorage.removeItem(getRoleUnlockKey('student', user.uid));
          setStudentLockState('locked');

          setAdminLockState('checking');
          const adminSec = await getPrivacySecurityStatus(user.uid, 'librarian');
          const adminUnlocked =
            adminSec.configured &&
            sessionStorage.getItem(getRoleUnlockKey('librarian', user.uid)) === 'true';

          if (!adminSec.configured) {
            setAdminLockState('needs_setup');
          } else if (adminUnlocked) {
            setAdminLockState('unlocked');
          } else {
            setAdminLockState('locked');
          }

          setSessionScope('librarian');
          setPreviewAsStudentState(false);
        } else {
          setAdminLockState('checking');
          const adminSec = await getPrivacySecurityStatus(user.uid, 'librarian');
          const adminUnlocked =
            adminSec.configured &&
            sessionStorage.getItem(getRoleUnlockKey('librarian', user.uid)) === 'true';

          if (!adminSec.configured) {
            setAdminLockState('needs_setup');
          } else if (adminUnlocked) {
            setAdminLockState('unlocked');
          } else {
            setAdminLockState('locked');
          }

          sessionStorage.removeItem(getSessionScopeKey(user.uid));
          setSessionScope(null);
          setPreviewAsStudentState(false);
        }
      } catch (err) {
        const msg = formatFirestoreErrorMessage(err, 'Unable to load user profile.');
        setAuthError(msg);
        setProfile(null);
        setOwnBorrower(null);
        setSessionScope(null);
        setPreviewAsStudentState(false);
        setAdminLockState('locked');
        setStudentLockState('locked');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const isActualLibrarian = profile?.role === 'librarian';
  const canSwitchToAdmin = sessionScope !== 'student';
  const canSwitchToStudent = sessionScope !== 'librarian';
  const effectiveRole: UserRole =
    canSwitchToAdmin && !previewAsStudent ? 'librarian' : 'student';

  const privacyLockState: PrivacyLockState =
    effectiveRole === 'librarian' ? adminLockState : studentLockState;

  const profileUid = profile?.uid ?? '';
  const studentQueryEmail = (firebaseUser?.email ?? profile?.email ?? '')
    .trim()
    .toLowerCase();

  // Subscribe to Firestore collections only once the active dashboard is unlocked
  useEffect(() => {
    if (!authReady || !firebaseUser || !profileUid) {
      setDataLoading(false);
      return;
    }

    if (privacyLockState !== 'unlocked') {
      setBooks([]);
      setBorrowers([]);
      setTransactions([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setDataError(null);

    let booksLoaded = false;
    let txLoaded = false;
    let borrowersLoaded = effectiveRole !== 'librarian';

    const markLoaded = () => {
      if (booksLoaded && txLoaded && borrowersLoaded) {
        setDataLoading(false);
      }
    };

    const handleErr = (err: Error) => {
      setDataError(formatFirestoreErrorMessage(err, 'Unable to sync library records.'));
      setDataLoading(false);
    };

    const unsubBooks = subscribeBooks((items) => {
      setBooks(items);
      booksLoaded = true;
      markLoaded();
    }, handleErr);

    const unsubTx =
      effectiveRole === 'librarian'
        ? subscribeAllTransactions((items) => {
            setTransactions(items);
            txLoaded = true;
            markLoaded();
          }, handleErr)
        : subscribeStudentTransactions(
            studentQueryEmail,
            (items) => {
              setTransactions(items);
              txLoaded = true;
              markLoaded();
            },
            handleErr
          );

    let unsubBorrowers: (() => void) | undefined;
    if (effectiveRole === 'librarian') {
      unsubBorrowers = subscribeBorrowers((items) => {
        setBorrowers(items);
        borrowersLoaded = true;
        markLoaded();
      }, handleErr);
    } else {
      setBorrowers([]);
    }

    return () => {
      unsubBooks();
      unsubTx();
      if (unsubBorrowers) unsubBorrowers();
    };
  }, [authReady, firebaseUser, profileUid, studentQueryEmail, effectiveRole, privacyLockState]);

  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !profile ||
      ownBorrower ||
      effectiveRole !== 'student' ||
      privacyLockState !== 'unlocked' ||
      !profile.studentId
    ) {
      return;
    }

    void ensureSelfBorrowerRegistered({
      uid: firebaseUser.uid,
      studentId: profile.studentId,
      name: profile.name,
      email: (firebaseUser.email ?? profile.email).trim().toLowerCase(),
    })
      .then((saved) => {
        setOwnBorrower(saved);
      })
      .catch((err) => {
        console.error('Auto-register borrower failed:', err);
      });
  }, [authReady, firebaseUser, profile, ownBorrower, effectiveRole, privacyLockState]);

  const setScopeState = useCallback((scope: UserRole, state: PrivacyLockState) => {
    if (scope === 'librarian') {
      setAdminLockState(state);
    } else {
      setStudentLockState(state);
    }
  }, []);

  const ensureDistinctFromOtherDashboard = useCallback(
    async (uid: string, passcode: string, targetScope: UserRole) => {
      const otherScope: UserRole =
        targetScope === 'librarian' ? 'student' : 'librarian';
      const matchesOther = await verifyPrivacyPasscode(uid, passcode, otherScope);
      if (matchesOther) {
        throw new Error(
          'Student Dashboard and Admin Dashboard passwords must be different.'
        );
      }
    },
    []
  );

  const setPreviewAsStudent = useCallback(
    (value: boolean) => {
      if (value && !canSwitchToStudent) {
        setPreviewAsStudentState(false);
        return;
      }
      if (!value && !canSwitchToAdmin) {
        setPreviewAsStudentState(true);
        return;
      }
      setPreviewAsStudentState(value);
    },
    [canSwitchToAdmin, canSwitchToStudent]
  );

  const assertScopeAllowed = useCallback(
    (scope: UserRole) => {
      if (scope === 'librarian' && sessionScope === 'student') {
        throw new Error(
          'You cannot log in to the Admin Dashboard while signed in to the Student Dashboard. Sign out first.'
        );
      }
      if (scope === 'student' && sessionScope === 'librarian') {
        throw new Error(
          'You cannot access the Student Dashboard while signed in to the Admin Dashboard. Sign out first.'
        );
      }
    },
    [sessionScope]
  );

  const bindSessionScopeOnUnlock = useCallback(
    (uid: string, scope: UserRole) => {
      if (scope === 'student') {
        sessionStorage.setItem(getSessionScopeKey(uid), 'student');
        sessionStorage.removeItem(getRoleUnlockKey('librarian', uid));
        setAdminLockState('locked');
        setSessionScope('student');
        setPreviewAsStudentState(true);
        return;
      }

      sessionStorage.setItem(getSessionScopeKey(uid), 'librarian');
      sessionStorage.removeItem(getRoleUnlockKey('student', uid));
      setStudentLockState('locked');
      setSessionScope('librarian');
      setPreviewAsStudentState(false);
    },
    []
  );

  const syncStudentInfoBeforeUnlock = useCallback(
    async (user: User, userProfile: UserProfile | null, studentInfo?: StudentIdentificationInput) => {
      if (!studentInfo) return;
      const savedId = await saveUserStudentIdentification(user.uid, {
        studentId: studentInfo.studentId,
        name: studentInfo.name,
      });
      const savedBorrower = await ensureSelfBorrowerRegistered({
        uid: user.uid,
        studentId: savedId.studentId,
        name: savedId.name,
        email: (studentInfo.email.trim() || user.email || userProfile?.email || '')
          .trim()
          .toLowerCase(),
        course: studentInfo.course,
        contactNumber: studentInfo.contactNumber,
      });
      setProfile((prev) =>
        prev ? { ...prev, studentId: savedId.studentId, name: savedId.name } : prev
      );
      setOwnBorrower(savedBorrower);
    },
    []
  );

  const syncAdminInfoBeforeUnlock = useCallback(
    async (uid: string, adminInfo?: AdminIdentificationInput) => {
      if (!adminInfo?.adminId) return;
      const savedAdminId = await saveUserAdminId(uid, adminInfo.adminId);
      setProfile((prev) => (prev ? { ...prev, adminId: savedAdminId } : prev));
    },
    []
  );

  const syncScopeRoleBeforeUnlock = useCallback(
    async (uid: string, scope: UserRole, currentProfile: UserProfile | null) => {
      if (currentProfile?.role !== scope) {
        await updateUserRole(uid, scope);
        setProfile((prev) => (prev ? { ...prev, role: scope } : prev));
      }
    },
    []
  );

  const setupPrivacyPasscode = useCallback(
    async (
      passcode: string,
      scope: UserRole = effectiveRole,
      studentInfo?: StudentIdentificationInput,
      adminInfo?: AdminIdentificationInput
    ) => {
      if (!firebaseUser) throw new Error('Not signed in.');
      assertScopeAllowed(scope);
      await ensureDistinctFromOtherDashboard(firebaseUser.uid, passcode, scope);
      await createPrivacyPasscode(firebaseUser.uid, passcode, scope);
      await syncScopeRoleBeforeUnlock(firebaseUser.uid, scope, profile);
      if (scope === 'student') {
        await syncStudentInfoBeforeUnlock(firebaseUser, profile, studentInfo);
      } else {
        await syncAdminInfoBeforeUnlock(firebaseUser.uid, adminInfo);
      }
      sessionStorage.setItem(getRoleUnlockKey(scope, firebaseUser.uid), 'true');
      setScopeState(scope, 'unlocked');
      bindSessionScopeOnUnlock(firebaseUser.uid, scope);
    },
    [
      firebaseUser,
      profile,
      effectiveRole,
      assertScopeAllowed,
      ensureDistinctFromOtherDashboard,
      syncScopeRoleBeforeUnlock,
      syncStudentInfoBeforeUnlock,
      syncAdminInfoBeforeUnlock,
      setScopeState,
      bindSessionScopeOnUnlock,
    ]
  );

  const unlockPrivacySession = useCallback(
    async (
      passcode: string,
      scope: UserRole = effectiveRole,
      studentInfo?: StudentIdentificationInput,
      adminInfo?: AdminIdentificationInput
    ): Promise<boolean> => {
      if (!firebaseUser) throw new Error('Not signed in.');
      assertScopeAllowed(scope);
      const valid = await verifyPrivacyPasscode(firebaseUser.uid, passcode, scope);
      if (valid) {
        await syncScopeRoleBeforeUnlock(firebaseUser.uid, scope, profile);
        if (scope === 'student') {
          await syncStudentInfoBeforeUnlock(firebaseUser, profile, studentInfo);
        } else {
          await syncAdminInfoBeforeUnlock(firebaseUser.uid, adminInfo);
        }
        sessionStorage.setItem(getRoleUnlockKey(scope, firebaseUser.uid), 'true');
        setScopeState(scope, 'unlocked');
        bindSessionScopeOnUnlock(firebaseUser.uid, scope);
      }
      return valid;
    },
    [
      firebaseUser,
      profile,
      effectiveRole,
      assertScopeAllowed,
      syncScopeRoleBeforeUnlock,
      syncStudentInfoBeforeUnlock,
      syncAdminInfoBeforeUnlock,
      setScopeState,
      bindSessionScopeOnUnlock,
    ]
  );

  const changePrivacyPasscode = useCallback(
    async (
      currentPasscode: string,
      nextPasscode: string,
      scope: UserRole = effectiveRole
    ) => {
      if (!firebaseUser) throw new Error('Not signed in.');
      assertScopeAllowed(scope);
      const valid = await verifyPrivacyPasscode(firebaseUser.uid, currentPasscode, scope);
      if (!valid) {
        throw new Error('Current privacy password is incorrect.');
      }
      await ensureDistinctFromOtherDashboard(firebaseUser.uid, nextPasscode, scope);
      await updatePrivacyPasscode(firebaseUser.uid, nextPasscode, scope);
    },
    [
      firebaseUser,
      effectiveRole,
      assertScopeAllowed,
      ensureDistinctFromOtherDashboard,
    ]
  );

  const resetPrivacyPasscodeWithGoogle = useCallback(
    async (
      nextPasscode: string,
      scope: UserRole = effectiveRole,
      studentInfo?: StudentIdentificationInput,
      adminInfo?: AdminIdentificationInput
    ) => {
      if (!firebaseUser) throw new Error('Not signed in.');
      assertScopeAllowed(scope);
      await ensureDistinctFromOtherDashboard(firebaseUser.uid, nextPasscode, scope);
      await reauthenticateUserWithGoogle();
      await updatePrivacyPasscode(firebaseUser.uid, nextPasscode, scope);
      await syncScopeRoleBeforeUnlock(firebaseUser.uid, scope, profile);
      if (scope === 'student') {
        await syncStudentInfoBeforeUnlock(firebaseUser, profile, studentInfo);
      } else {
        await syncAdminInfoBeforeUnlock(firebaseUser.uid, adminInfo);
      }
      sessionStorage.setItem(getRoleUnlockKey(scope, firebaseUser.uid), 'true');
      setScopeState(scope, 'unlocked');
      bindSessionScopeOnUnlock(firebaseUser.uid, scope);
    },
    [
      firebaseUser,
      profile,
      effectiveRole,
      assertScopeAllowed,
      ensureDistinctFromOtherDashboard,
      syncScopeRoleBeforeUnlock,
      syncStudentInfoBeforeUnlock,
      syncAdminInfoBeforeUnlock,
      setScopeState,
      bindSessionScopeOnUnlock,
    ]
  );

  const lockPrivacySession = useCallback(
    (scope: UserRole = effectiveRole) => {
      if (firebaseUser) {
        sessionStorage.removeItem(getRoleUnlockKey(scope, firebaseUser.uid));
      }
      setScopeState(scope, 'locked');
    },
    [firebaseUser, effectiveRole, setScopeState]
  );

  const loginWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('library_session_scope_')) {
        localStorage.removeItem(key);
      }
    }
    for (const key of Object.keys(sessionStorage)) {
      if (
        key.startsWith('library_session_scope_') ||
        key.startsWith('library_librarian_unlocked_') ||
        key.startsWith('library_student_unlocked_')
      ) {
        sessionStorage.removeItem(key);
      }
    }
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatAuthErrorMessage(err, 'Failed to sign in with Google.'));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const updateStudentId = useCallback(
    async (studentId: string) => {
      if (!firebaseUser) throw new Error('Not signed in.');
      const saved = await saveUserStudentId(firebaseUser.uid, studentId);
      setProfile((prev) => (prev ? { ...prev, studentId: saved } : prev));
    },
    [firebaseUser]
  );

  const updateStudentIdentification = useCallback(
    async (params: { studentId: string; name: string }) => {
      if (!firebaseUser) throw new Error('Not signed in.');
      const saved = await saveUserStudentIdentification(firebaseUser.uid, params);
      setProfile((prev) =>
        prev ? { ...prev, studentId: saved.studentId, name: saved.name } : prev
      );
    },
    [firebaseUser]
  );

  const registerStudentBorrower = useCallback(
    async (options?: {
      studentId?: string;
      name?: string;
      email?: string;
      course?: string;
      contactNumber?: string;
    }) => {
      if (!firebaseUser || !profile) throw new Error('Not signed in.');
      const resolvedId = options?.studentId ?? profile.studentId ?? '';
      if (!resolvedId) return;
      const saved = await ensureSelfBorrowerRegistered({
        uid: firebaseUser.uid,
        studentId: resolvedId,
        name: options?.name?.trim() || profile.name,
        email: (options?.email?.trim() || firebaseUser.email || profile.email)
          .trim()
          .toLowerCase(),
        course: options?.course,
        contactNumber: options?.contactNumber,
      });
      setOwnBorrower(saved);
    },
    [firebaseUser, profile]
  );

  const logout = useCallback(async () => {
    if (firebaseUser) {
      sessionStorage.removeItem(getRoleUnlockKey('librarian', firebaseUser.uid));
      sessionStorage.removeItem(getRoleUnlockKey('student', firebaseUser.uid));
      sessionStorage.removeItem(getSessionScopeKey(firebaseUser.uid));
      localStorage.removeItem(getSessionScopeKey(firebaseUser.uid));
    }
    setOwnBorrower(null);
    setSessionScope(null);
    setPreviewAsStudentState(false);
    await signOutUser();
  }, [firebaseUser]);

  const value = useMemo<LibraryContextValue>(
    () => ({
      authReady,
      firebaseUser,
      profile,
      ownBorrower,
      effectiveRole,
      isActualLibrarian,
      sessionScope,
      canSwitchToAdmin,
      canSwitchToStudent,
      previewAsStudent,
      setPreviewAsStudent,
      adminLockState,
      studentLockState,
      privacyLockState,
      setupPrivacyPasscode,
      unlockPrivacySession,
      changePrivacyPasscode,
      resetPrivacyPasscodeWithGoogle,
      lockPrivacySession,
      updateStudentId,
      updateStudentIdentification,
      registerStudentBorrower,
      authError,
      signingIn,
      loginWithGoogle,
      logout,
      books,
      borrowers,
      transactions,
      dataLoading,
      dataError,
    }),
    [
      authReady,
      firebaseUser,
      profile,
      ownBorrower,
      effectiveRole,
      isActualLibrarian,
      sessionScope,
      canSwitchToAdmin,
      canSwitchToStudent,
      previewAsStudent,
      setPreviewAsStudent,
      adminLockState,
      studentLockState,
      privacyLockState,
      setupPrivacyPasscode,
      unlockPrivacySession,
      changePrivacyPasscode,
      resetPrivacyPasscodeWithGoogle,
      lockPrivacySession,
      updateStudentId,
      updateStudentIdentification,
      registerStudentBorrower,
      authError,
      signingIn,
      loginWithGoogle,
      logout,
      books,
      borrowers,
      transactions,
      dataLoading,
      dataError,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within a LibraryProvider');
  }
  return ctx;
}
