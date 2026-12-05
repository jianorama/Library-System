import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, BookOpen, ShieldCheck, Users } from 'lucide-react';
import { useLibrary } from '../hooks/useLibrary';

export function Login() {
  const { authReady, firebaseUser, profile, authError, signingIn, loginWithGoogle } =
    useLibrary();
  const [imgError, setImgError] = useState(false);

  if (authReady && firebaseUser && profile) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Column: Sign-In & System Overview */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 sm:px-12 lg:px-16 py-10 bg-white border-b lg:border-b-0 lg:border-r border-slate-200">
        <div>
          <p className="text-sm font-semibold text-maroon-700">
            Sorsogon State University · Bulan Campus
          </p>
        </div>

        <div className="my-12 max-w-md">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight">
            Library Management Interface
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-4 leading-relaxed">
            Search the academic catalog, verify real-time book availability, register borrowers, and record borrowing or return transactions in one unified system.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-6 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <div className="mt-8">
            <button
              type="button"
              disabled={!authReady || signingIn}
              onClick={() => void loginWithGoogle()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 text-sm font-semibold text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#ffffff"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{signingIn ? 'Signing in with Google...' : 'Continue with Google'}</span>
            </button>
            <p className="text-xs text-slate-500 mt-3">
              Authenticated access powered by Firebase Authentication and Cloud Firestore.
            </p>
          </div>

          <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <BookOpen className="w-4 h-4 text-slate-700 mb-2" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-slate-900">Catalog Lookup</h2>
              <p className="text-xs text-slate-500 mt-1">
                Filter titles by author, ISBN, category, or availability.
              </p>
            </div>
            <div>
              <Users className="w-4 h-4 text-slate-700 mb-2" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-slate-900">Borrower Records</h2>
              <p className="text-xs text-slate-500 mt-1">
                Maintain student and faculty borrower profiles.
              </p>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-slate-700 mb-2" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-slate-900">Role-Based Access</h2>
              <p className="text-xs text-slate-500 mt-1">
                Librarians manage records; students check loans securely.
              </p>
            </div>
          </div>
        </div>

        <div aria-hidden="true" />
      </div>

      {/* Right Column: Sorsogon State University Library Photo */}
      <div className="lg:col-span-6 relative min-h-[320px] lg:min-h-screen bg-slate-900 overflow-hidden">
        {!imgError ? (
          <img
            src="/assets/aistudio/image_79047959.png"
            alt="Sorsogon State University circular library hall with multi-level bookshelves and study tables"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-maroon-950 via-maroon-900 to-maroon-800 flex items-center justify-center p-8">
            <BookOpen className="w-16 h-16 text-maroon-200" aria-hidden="true" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-maroon-950/90 via-maroon-900/45 to-maroon-950/10 flex items-end p-8 sm:p-12">
          <div className="max-w-lg text-white">
            <p className="text-xs font-medium text-slate-200">
              Academic Resource Center · Bulan Campus
            </p>
            <p className="text-lg sm:text-xl font-semibold mt-1 leading-snug">
              Fast catalog search, accurate circulation tracking, and clear overdue monitoring for students and staff.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
