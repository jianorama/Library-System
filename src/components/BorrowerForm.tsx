import { useState, type FormEvent } from 'react';
import { validateBorrowerInput } from '../services/borrowers';
import { formatFirestoreErrorMessage } from '../services/firebase';
import type { Borrower, BorrowerInput } from '../types/library';

interface BorrowerFormProps {
  initialBorrower?: Borrower;
  onSubmit: (input: BorrowerInput) => Promise<void>;
  onCancel: () => void;
}

export function BorrowerForm({
  initialBorrower,
  onSubmit,
  onCancel,
}: BorrowerFormProps) {
  const [studentId, setStudentId] = useState(initialBorrower?.studentId ?? '');
  const [name, setName] = useState(initialBorrower?.name ?? '');
  const [email, setEmail] = useState(initialBorrower?.email ?? '');
  const [course, setCourse] = useState(initialBorrower?.course ?? '');
  const [contactNumber, setContactNumber] = useState(
    initialBorrower?.contactNumber ?? ''
  );

  const [errors, setErrors] = useState<Partial<Record<keyof BorrowerInput, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const parsedInput: BorrowerInput = {
      studentId,
      name,
      email,
      course,
      contactNumber,
    };

    const validationErrors = validateBorrowerInput(parsedInput);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(parsedInput);
    } catch (err) {
      setSubmitError(
        formatFirestoreErrorMessage(err, 'Unable to save borrower record.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
      {submitError && (
        <div
          role="alert"
          className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
        >
          {submitError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="borrower-student-id"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Student / Employee ID <span className="text-red-600">*</span>
          </label>
          <input
            id="borrower-student-id"
            type="text"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            placeholder="e.g., 2024-0142"
            className={`w-full h-10 px-3 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.studentId ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.studentId && (
            <p className="text-xs text-red-600 mt-1">{errors.studentId}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="borrower-course"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Course & Section / Dept <span className="text-red-600">*</span>
          </label>
          <input
            id="borrower-course"
            type="text"
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            placeholder="e.g., BSIT 3A"
            className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.course ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.course && (
            <p className="text-xs text-red-600 mt-1">{errors.course}</p>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="borrower-name"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Full Name <span className="text-red-600">*</span>
        </label>
        <input
          id="borrower-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Ma. Elena Reyes"
          className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
            errors.name ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
          }`}
        />
        {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="borrower-email"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Email Address <span className="text-red-600">*</span>
          </label>
          <input
            id="borrower-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="e.g., student@sorsu.edu.ph"
            className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.email ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
        </div>

        <div>
          <label
            htmlFor="borrower-contact"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Contact Number <span className="text-red-600">*</span>
          </label>
          <input
            id="borrower-contact"
            type="tel"
            value={contactNumber}
            onChange={(e) => setContactNumber(e.target.value)}
            placeholder="e.g., 0917-555-0142"
            className={`w-full h-10 px-3 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none ${
              errors.contactNumber ? 'border-red-500' : 'border-slate-200 focus:border-maroon-700'
            }`}
          />
          {errors.contactNumber && (
            <p className="text-xs text-red-600 mt-1">{errors.contactNumber}</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 text-sm font-medium text-white bg-maroon-800 rounded-lg hover:bg-maroon-900 disabled:opacity-60 transition-colors"
        >
          {submitting
            ? 'Saving...'
            : initialBorrower
              ? 'Save Borrower'
              : 'Register Borrower'}
        </button>
      </div>
    </form>
  );
}
