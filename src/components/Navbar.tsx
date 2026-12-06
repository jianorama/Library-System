import { useState, type FormEvent, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowLeftRight,
  BookOpen,
  Eye,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import { formatFirestoreErrorMessage } from '../services/firebase';
import type { UserRole } from '../types/library';
import { Modal } from './Modal';

interface NavbarProps {
  pageTitle: string;
  breadcrumb?: string;
  primaryAction?: ReactNode;
  children: ReactNode;
}

export function Navbar({
  pageTitle,
  breadcrumb,
  primaryAction,
  children,
}: NavbarProps) {
  const {
    profile,
    ownBorrower,
    effectiveRole,
    canSwitchToAdmin,
    canSwitchToStudent,
    setPreviewAsStudent,
    lockPrivacySession,
    changePrivacyPasscode,
    logout,
  } = useLibrary();
  const { showToast } = useToast();

  const scopeLabel = effectiveRole === 'librarian' ? 'Admin' : 'Student';

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordScope, setPasswordScope] = useState<UserRole>(effectiveRole);
  const [currentPass, setCurrentPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [savingPass, setSavingPass] = useState(false);

  const activePasswordScope: UserRole = !canSwitchToAdmin
    ? 'student'
    : !canSwitchToStudent
      ? 'librarian'
      : passwordScope;
  const passwordScopeLabel =
    activePasswordScope === 'librarian' ? 'Admin' : 'Student';

  const navItems = [
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      visible: true,
    },
    {
      to: '/catalog',
      label: 'Book Catalog',
      icon: BookOpen,
      visible: true,
    },
    {
      to: '/borrowers',
      label: 'Borrowers',
      icon: Users,
      visible: effectiveRole === 'librarian',
    },
    {
      to: '/transactions',
      label: effectiveRole === 'librarian' ? 'Transactions' : 'My Borrowings',
      icon: ArrowLeftRight,
      visible: true,
    },
  ].filter((item) => item.visible);

  const handleOpenPasswordModal = () => {
    setPasswordScope(canSwitchToAdmin ? effectiveRole : 'student');
    setCurrentPass('');
    setNextPass('');
    setConfirmPass('');
    setPassError(null);
    setPasswordModalOpen(true);
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPassError(null);

    if (!currentPass) {
      setPassError('Please enter your current privacy password.');
      return;
    }
    if (nextPass.length < 6) {
      setPassError('New privacy password must be at least 6 characters.');
      return;
    }
    if (nextPass !== confirmPass) {
      setPassError('New passwords do not match.');
      return;
    }

    setSavingPass(true);
    try {
      await changePrivacyPasscode(currentPass, nextPass, activePasswordScope);
      setPasswordModalOpen(false);
      showToast({
        type: 'success',
        title: `${passwordScopeLabel} password updated`,
        description: `Your ${passwordScopeLabel} Dashboard password has been changed.`,
      });
    } catch (err) {
      setPassError(
        formatFirestoreErrorMessage(err, 'Unable to update privacy password.')
      );
    } finally {
      setSavingPass(false);
    }
  };

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 h-16 flex items-center border-b border-slate-200 shrink-0">
        <div className="min-w-0">
          <span className="block text-base font-bold tracking-tight text-maroon-800 whitespace-nowrap truncate">
            Library System
          </span>
          <span className="block text-xs text-slate-500 whitespace-nowrap truncate">
            SorSU · Bulan Campus
          </span>
        </div>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-maroon-800 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2.5 shrink-0">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1.5 px-0.5">
            <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Viewing as</span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              disabled={!canSwitchToAdmin}
              onClick={() => {
                onNavigate?.();
                setPreviewAsStudent(false);
              }}
              className={`h-8 px-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                !canSwitchToAdmin
                  ? 'text-slate-400 cursor-not-allowed opacity-60'
                  : effectiveRole === 'librarian'
                    ? 'bg-maroon-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {!canSwitchToAdmin && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>Admin</span>
            </button>
            <button
              type="button"
              disabled={!canSwitchToStudent}
              onClick={() => {
                onNavigate?.();
                setPreviewAsStudent(true);
              }}
              className={`h-8 px-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                !canSwitchToStudent
                  ? 'text-slate-400 cursor-not-allowed opacity-60'
                  : effectiveRole === 'student'
                    ? 'bg-maroon-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {!canSwitchToStudent && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>Student</span>
            </button>
          </div>
          {!canSwitchToAdmin && (
            <p className="text-[11px] text-slate-500 mt-1.5 px-0.5 leading-snug">
              Sign out to log in to Admin Dashboard.
            </p>
          )}
          {!canSwitchToStudent && (
            <p className="text-[11px] text-slate-500 mt-1.5 px-0.5 leading-snug">
              Sign out to log in to Student Dashboard.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              lockPrivacySession();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Lock {scopeLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              handleOpenPasswordModal();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Password</span>
          </button>
        </div>

        <div className="px-1 pt-1">
          <p className="text-sm font-semibold text-slate-900 truncate">
            {effectiveRole === 'student'
              ? (ownBorrower?.name ?? profile?.name ?? 'Library User')
              : (profile?.name ?? 'Library User')}
          </p>
          <p className="text-xs text-slate-500 truncate">
            {effectiveRole === 'student'
              ? (ownBorrower?.email ?? profile?.email ?? '')
              : (profile?.email ?? '')}
          </p>
          {effectiveRole === 'student' && (ownBorrower?.studentId ?? profile?.studentId) && (
            <p className="text-xs font-mono tabular-nums text-maroon-800 font-medium mt-0.5 truncate">
              Student ID: {ownBorrower?.studentId ?? profile?.studentId}
            </p>
          )}
          {effectiveRole === 'librarian' && profile?.adminId && (
            <p className="text-xs font-mono tabular-nums text-maroon-800 font-medium mt-0.5 truncate">
              Librarian ID Number: {profile.adminId}
            </p>
          )}
          {effectiveRole === 'student' && ownBorrower?.course && (
            <p className="text-xs text-slate-600 truncate mt-0.5">
              {ownBorrower.course}
              {ownBorrower.contactNumber ? ` · ${ownBorrower.contactNumber}` : ''}
            </p>
          )}
          <p className="text-xs font-medium text-slate-700 mt-1">
            Role: {effectiveRole === 'librarian' ? 'Librarian / Admin' : 'Student / Borrower'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {breadcrumb && (
                <p className="text-xs text-slate-500 whitespace-nowrap truncate">
                  {breadcrumb}
                </p>
              )}
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 whitespace-nowrap truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          {primaryAction && <div className="shrink-0">{primaryAction}</div>}
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>
            Sorsogon State University – Bulan Campus
          </span>
          <span>Library Management Interface</span>
        </footer>
      </div>

      <Modal
        open={passwordModalOpen}
        title={`Change ${passwordScopeLabel} Privacy Password`}
        subtitle={`Verify your current password to set a new ${passwordScopeLabel} Dashboard password.`}
        onClose={() => setPasswordModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleChangePassword(e)} noValidate className="space-y-4">
          {canSwitchToAdmin && canSwitchToStudent && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setPasswordScope('librarian');
                  setPassError(null);
                  setCurrentPass('');
                  setNextPass('');
                  setConfirmPass('');
                }}
                className={`h-9 px-3 text-xs font-semibold rounded-md transition-colors ${
                  activePasswordScope === 'librarian'
                    ? 'bg-maroon-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setPasswordScope('student');
                  setPassError(null);
                  setCurrentPass('');
                  setNextPass('');
                  setConfirmPass('');
                }}
                className={`h-9 px-3 text-xs font-semibold rounded-md transition-colors ${
                  activePasswordScope === 'student'
                    ? 'bg-maroon-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Student Password
              </button>
            </div>
          )}

          {passError && (
            <div
              role="alert"
              className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {passError}
            </div>
          )}

          <div>
            <label
              htmlFor="current-admin-pass"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Current Privacy Password
            </label>
            <input
              id="current-admin-pass"
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              autoComplete="current-password"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="next-admin-pass"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              New Privacy Password (min. 6 characters)
            </label>
            <input
              id="next-admin-pass"
              type="password"
              value={nextPass}
              onChange={(e) => setNextPass(e.target.value)}
              autoComplete="new-password"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-admin-pass"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Confirm New Password
            </label>
            <input
              id="confirm-admin-pass"
              type="password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              autoComplete="new-password"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-maroon-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={savingPass}
              onClick={() => setPasswordModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPass}
              className="px-4 py-2 text-sm font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-60 transition-colors"
            >
              {savingPass ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
