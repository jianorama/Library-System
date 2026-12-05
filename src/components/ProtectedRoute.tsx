import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useLibrary } from '../hooks/useLibrary';
import { AdminPrivacyGate } from './AdminPrivacyGate';

interface ProtectedRouteProps {
  children: ReactNode;
  requireLibrarian?: boolean;
}

export function ProtectedRoute({
  children,
  requireLibrarian = false,
}: ProtectedRouteProps) {
  const {
    authReady,
    firebaseUser,
    profile,
    effectiveRole,
    privacyLockState,
  } = useLibrary();

  if (!authReady || (firebaseUser && profile && privacyLockState === 'checking')) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-slate-300 border-t-maroon-800 rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-600">
            Verifying library session...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <Navigate to="/login" replace />;
  }

  if (privacyLockState !== 'unlocked') {
    return <AdminPrivacyGate />;
  }

  if (requireLibrarian && effectiveRole !== 'librarian') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
