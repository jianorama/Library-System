import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import { validateAdminId, validateStudentId } from '../services/auth';
import { formatFirestoreErrorMessage } from '../services/firebase';
import { BLUEPRINT_CONSTRAINTS, type UserRole } from '../types/library';

export function AdminPrivacyGate() {
  const {
    profile,
    ownBorrower,
    effectiveRole,
    canSwitchToAdmin,
    canSwitchToStudent,
    setPreviewAsStudent,
    adminLockState,
    studentLockState,
    setupPrivacyPasscode,
    unlockPrivacySession,
    resetPrivacyPasscodeWithGoogle,
    logout,
  } = useLibrary();
  const { showToast } = useToast();

  const [selectedScope, setSelectedScope] = useState<UserRole>(
    !canSwitchToAdmin ? 'student' : !canSwitchToStudent ? 'librarian' : effectiveRole
  );
  const activeScope: UserRole = !canSwitchToAdmin
    ? 'student'
    : !canSwitchToStudent
      ? 'librarian'
      : selectedScope;
  const targetLockState =
    activeScope === 'librarian' ? adminLockState : studentLockState;

  const defaultFullName = ownBorrower?.name ?? profile?.name ?? '';
  const defaultCourse =
    ownBorrower?.course && ownBorrower.course !== 'SorSU Student'
      ? ownBorrower.course
      : '';
  const defaultEmail = ownBorrower?.email ?? profile?.email ?? '';
  const defaultContact =
    ownBorrower?.contactNumber && ownBorrower.contactNumber !== '000-0000'
      ? ownBorrower.contactNumber
      : '';

  const [adminId, setAdminId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [fullName, setFullName] = useState(defaultFullName);
  const [course, setCourse] = useState(defaultCourse);
  const [email, setEmail] = useState(defaultEmail);
  const [contactNumber, setContactNumber] = useState(defaultContact);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [bgImgError, setBgImgError] = useState(false);

  const isLibrarianScope = activeScope === 'librarian';
  const scopeLabel = isLibrarianScope ? 'Admin' : 'Student';
  const isSetup = targetLockState === 'needs_setup' || resetMode;
  const adminBlocked = !canSwitchToAdmin;
  const studentBlocked = !canSwitchToStudent;

  const populateStudentDefaults = (includeStudentId = false) => {
    setStudentId(
      includeStudentId ? (ownBorrower?.studentId ?? profile?.studentId ?? '') : ''
    );
    setFullName(ownBorrower?.name ?? profile?.name ?? '');
    setCourse(
      ownBorrower?.course && ownBorrower.course !== 'SorSU Student'
        ? ownBorrower.course
        : ''
    );
    setEmail(ownBorrower?.email ?? profile?.email ?? '');
    setContactNumber(
      ownBorrower?.contactNumber && ownBorrower.contactNumber !== '000-0000'
        ? ownBorrower.contactNumber
        : ''
    );
  };

  const handleSelectScope = (nextScope: UserRole) => {
    if (nextScope === 'librarian' && adminBlocked) {
      return;
    }
    if (nextScope === 'student' && studentBlocked) {
      return;
    }
    setSelectedScope(nextScope);
    setPreviewAsStudent(nextScope === 'student');
    setAdminId('');
    if (nextScope === 'student') {
      populateStudentDefaults(false);
    } else {
      setStudentId('');
      setFullName('');
      setCourse('');
      setEmail('');
      setContactNumber('');
    }
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setResetMode(false);
  };

  const validateStudentIdentification = (): string | null => {
    if (isLibrarianScope) return null;

    const idError = validateStudentId(studentId);
    if (idError) return idError;

    if (
      !resetMode &&
      profile?.studentId &&
      studentId.trim().toUpperCase() !== profile.studentId.trim().toUpperCase()
    ) {
      return 'Student ID does not match the registered ID for this account.';
    }

    const { limits, emailPattern, contactNumberPattern } = BLUEPRINT_CONSTRAINTS;

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      return 'Full name is required for student identification.';
    }
    if (
      trimmedName.length < limits.borrowerNameMin ||
      trimmedName.length > limits.borrowerNameMax
    ) {
      return `Full name must be between ${limits.borrowerNameMin} and ${limits.borrowerNameMax} characters.`;
    }

    const trimmedCourse = course.trim();
    if (!trimmedCourse) {
      return 'Course / Dept is required for student identification.';
    }
    if (trimmedCourse.length < limits.courseMin || trimmedCourse.length > limits.courseMax) {
      return `Course / Dept must be between ${limits.courseMin} and ${limits.courseMax} characters.`;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      return 'Email address is required for student identification.';
    }
    if (
      trimmedEmail.length < limits.emailMin ||
      trimmedEmail.length > limits.emailMax ||
      !emailPattern.test(trimmedEmail)
    ) {
      return 'Please enter a valid email address.';
    }

    const trimmedContact = contactNumber.trim();
    if (!trimmedContact) {
      return 'Contact number is required for student identification.';
    }
    if (
      trimmedContact.length < limits.contactMin ||
      trimmedContact.length > limits.contactMax ||
      !contactNumberPattern.test(trimmedContact)
    ) {
      return 'Contact number must be 7–24 digits (e.g., 0917-555-0192).';
    }

    return null;
  };

  const validateAdminIdentification = (): string | null => {
    if (!isLibrarianScope) return null;

    const idError = validateAdminId(adminId);
    if (idError) return idError;

    if (
      !resetMode &&
      profile?.adminId &&
      adminId.trim().toUpperCase() !== profile.adminId.trim().toUpperCase()
    ) {
      return 'Librarian ID number does not match the registered ID for this admin account.';
    }

    return null;
  };

  const studentPayload = !isLibrarianScope
    ? {
        studentId,
        name: fullName,
        course,
        email,
        contactNumber,
      }
    : undefined;

  const adminPayload = isLibrarianScope ? { adminId } : undefined;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const idError = isLibrarianScope
      ? validateAdminIdentification()
      : validateStudentIdentification();
    if (idError) {
      setError(idError);
      return;
    }

    if (isSetup) {
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setSubmitting(true);
      try {
        if (resetMode) {
          await resetPrivacyPasscodeWithGoogle(
            password,
            activeScope,
            studentPayload,
            adminPayload
          );
          showToast({
            type: 'success',
            title: `${scopeLabel} password reset`,
            description: isLibrarianScope
              ? `Your ${scopeLabel} Dashboard (${adminId.trim().toUpperCase()}) is now unlocked.`
              : `Borrower profile (${studentId.trim().toUpperCase()}) synced and unlocked.`,
          });
        } else {
          await setupPrivacyPasscode(
            password,
            activeScope,
            studentPayload,
            adminPayload
          );
          showToast({
            type: 'success',
            title: isLibrarianScope
              ? `${scopeLabel} password saved`
              : 'Registered as borrower',
            description: isLibrarianScope
              ? `Your ${scopeLabel} Dashboard (${adminId.trim().toUpperCase()}) is now protected.`
              : `${fullName.trim()} (${studentId.trim().toUpperCase()}) is now registered as a borrower.`,
          });
        }
        setPassword('');
        setConfirmPassword('');
        setResetMode(false);
      } catch (err) {
        setError(
          formatFirestoreErrorMessage(
            err,
            `Unable to save ${scopeLabel.toLowerCase()} password.`
          )
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError(`Please enter your ${scopeLabel} Dashboard password.`);
      return;
    }

    setSubmitting(true);
    try {
      const hadBorrowerRecord = Boolean(ownBorrower);
      const ok = await unlockPrivacySession(
        password,
        activeScope,
        studentPayload,
        adminPayload
      );
      if (!ok) {
        setError(`Incorrect ${scopeLabel} Dashboard password. Please try again.`);
      } else {
        if (!isLibrarianScope && !hadBorrowerRecord) {
          showToast({
            type: 'success',
            title: 'Registered as borrower',
            description: `${fullName.trim()} (${studentId.trim().toUpperCase()}) is now registered in the borrower directory.`,
          });
        }
        setPassword('');
      }
    } catch (err) {
      setError(formatFirestoreErrorMessage(err, 'Unable to verify password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartGoogleReset = () => {
    setError(null);
    if (isLibrarianScope) {
      setAdminId(profile?.adminId ?? '');
    } else {
      populateStudentDefaults(true);
    }
    setPassword('');
    setConfirmPassword('');
    setResetMode(true);
  };

  return (
    <div className="relative min-h-screen bg-maroon-950 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {!bgImgError ? (
        <img
          src="/assets/aistudio/image_20563119.png"
          alt="Sorsogon State University Bulan Campus main entrance"
          referrerPolicy="no-referrer"
          onError={() => setBgImgError(true)}
          className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-gradient-to-br from-maroon-950 via-maroon-900 to-maroon-800 pointer-events-none"
        />
      )}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-br from-maroon-950/85 via-maroon-900/70 to-maroon-800/60 pointer-events-none"
      />

      <div
        className={`relative z-10 w-full ${
          isLibrarianScope ? 'max-w-md' : 'max-w-lg'
        } bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xl my-4`}
      >
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-maroon-50 border border-maroon-200 flex items-center justify-center text-maroon-800 shrink-0">
            {isSetup ? (
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Lock className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <span className="text-xs font-medium text-slate-500 truncate">
            {profile?.email ?? ''}
          </span>
        </div>

        <div className="mb-5">
          <p className="text-xs font-semibold text-slate-600 mb-2">
            Select Dashboard to Unlock
          </p>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              disabled={adminBlocked}
              onClick={() => handleSelectScope('librarian')}
              className={`h-9 px-3 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                adminBlocked
                  ? 'text-slate-400 cursor-not-allowed opacity-60'
                  : activeScope === 'librarian'
                    ? 'bg-maroon-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {adminBlocked && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>Admin Dashboard</span>
            </button>
            <button
              type="button"
              disabled={studentBlocked}
              onClick={() => handleSelectScope('student')}
              className={`h-9 px-3 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                studentBlocked
                  ? 'text-slate-400 cursor-not-allowed opacity-60'
                  : activeScope === 'student'
                    ? 'bg-maroon-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {studentBlocked && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>Student Dashboard</span>
            </button>
          </div>
          {adminBlocked && (
            <p className="text-xs text-slate-500 mt-2">
              Signed in to Student Dashboard. Sign out to log in to Admin Dashboard.
            </p>
          )}
          {studentBlocked && (
            <p className="text-xs text-slate-500 mt-2">
              Signed in to Admin Dashboard. Sign out to log in to Student Dashboard.
            </p>
          )}
        </div>

        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          {resetMode
            ? `Reset ${scopeLabel} Dashboard Password`
            : targetLockState === 'needs_setup'
              ? `Set ${scopeLabel} Dashboard Password`
              : `${scopeLabel} Dashboard Locked`}
        </h1>
        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
          {resetMode
            ? `Set a new ${scopeLabel} Dashboard password different from the ${isLibrarianScope ? 'Student' : 'Admin'} Dashboard.`
            : targetLockState === 'needs_setup'
              ? isLibrarianScope
                ? 'Set a privacy password to protect dashboard statistics, borrower records, and circulation controls.'
                : 'Complete your student identification details to register as a borrower and set your Student Dashboard password.'
              : isLibrarianScope
                ? 'Enter your Librarian ID Number and Admin Dashboard password to unlock access.'
                : 'Confirm your student identification details and password to unlock access.'}
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-3.5">
          {error && (
            <div
              role="alert"
              className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {error}
            </div>
          )}

          {isLibrarianScope && (
            <div>
              <label
                htmlFor="admin-id-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Librarian ID Number <span className="text-red-600">*</span>
              </label>
              <input
                id="admin-id-input"
                type="text"
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
                autoComplete="username"
                autoFocus
                placeholder="Enter librarian ID number"
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
              />
            </div>
          )}

          {!isLibrarianScope && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="student-id-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Student ID <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="student-id-input"
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    autoComplete="username"
                    autoFocus
                    placeholder="e.g., 24******"
                    className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-course-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Course / Dept <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="student-course-input"
                    type="text"
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    placeholder="e.g., BSIT 3A"
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="student-fullname-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="student-fullname-input"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  placeholder="e.g., Juan Dela Cruz"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="student-email-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="student-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="e.g., student@sorsu.edu.ph"
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-contact-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Contact <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="student-contact-input"
                    type="tel"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    autoComplete="tel"
                    placeholder="e.g., 0917-555-0192"
                    className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                {profile?.studentId && !resetMode
                  ? 'Enter your registered Student ID to confirm your identity. Your borrower details stay synced automatically.'
                  : 'Submitting automatically registers your profile in the library borrower directory.'}
              </p>
            </>
          )}

          <div>
            <label
              htmlFor="privacy-password-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {isSetup
                ? `New ${scopeLabel} Password (min. 6 characters)`
                : `${scopeLabel} Dashboard Password`}
            </label>
            <div className="relative">
              <input
                id="privacy-password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder={`Enter ${scopeLabel.toLowerCase()} password`}
                className="w-full h-10 pl-3 pr-10 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label
                htmlFor="privacy-password-confirm"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Confirm {scopeLabel} Password
              </label>
              <input
                id="privacy-password-confirm"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder={`Re-enter ${scopeLabel.toLowerCase()} password`}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 px-4 text-sm font-semibold text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Verifying...'
              : resetMode
                ? `Verify Google & Save ${scopeLabel} Password`
                : targetLockState === 'needs_setup'
                  ? `Save & Unlock ${scopeLabel} Dashboard`
                  : `Unlock ${scopeLabel} Dashboard`}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {!resetMode && targetLockState === 'locked' ? (
            <button
              type="button"
              onClick={handleStartGoogleReset}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-maroon-700 hover:text-maroon-900"
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Forgot password? Reset via Google</span>
            </button>
          ) : resetMode ? (
            <button
              type="button"
              onClick={() => {
                setResetMode(false);
                setError(null);
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 text-left"
            >
              Back to unlock
            </button>
          ) : canSwitchToAdmin &&
            activeScope === 'student' &&
            adminLockState === 'unlocked' ? (
            <button
              type="button"
              onClick={() => handleSelectScope('librarian')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-maroon-700 hover:text-maroon-900 text-left"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Admin Dashboard</span>
            </button>
          ) : (
            <span className="text-xs text-slate-400">Second-layer privacy lock</span>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
