import {
  GoogleAuthProvider,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import type { Transaction } from '../types/library';
import {
  auth,
  formatAuthErrorMessage,
  GMAIL_SCOPES,
  googleProvider,
} from './firebase';
import { getDaysOverdue } from './transactions';

// Strictly in-memory token cache per Google Workspace integration guidelines
let cachedGmailAccessToken: string | null = null;

export function setGmailAccessToken(token: string | null): void {
  cachedGmailAccessToken = token;
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
}

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export async function authorizeGmailAccess(): Promise<string> {
  const provider = new GoogleAuthProvider();
  for (const scope of GMAIL_SCOPES) {
    provider.addScope(scope);
  }
  if (auth.currentUser?.email) {
    provider.setCustomParameters({
      login_hint: auth.currentUser.email,
      prompt: 'consent',
    });
  } else {
    provider.setCustomParameters({ prompt: 'select_account' });
  }

  let result;
  try {
    result = auth.currentUser
      ? await reauthenticateWithPopup(auth.currentUser, provider)
      : await signInWithPopup(auth, provider);
  } catch (error) {
    throw new Error(
      formatAuthErrorMessage(
        error,
        'Unable to obtain Gmail send permission from Google.'
      )
    );
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Unable to obtain Gmail send permission from Google. Please try again.'
    );
  }

  cachedGmailAccessToken = credential.accessToken;
  return credential.accessToken;
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function encodeBase64Url(text: string): string {
  return encodeUtf8Base64(text)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function buildOverdueEmailContent(tx: Transaction): {
  to: string;
  subject: string;
  body: string;
} {
  const daysOverdue = getDaysOverdue(tx);
  const subject = `Overdue Library Book Notice: ${tx.bookTitle}`;
  const body = [
    `Dear ${tx.borrowerName},`,
    '',
    'This is a reminder from the Sorsogon State University – Bulan Campus Library that your borrowed book is past its due date:',
    '',
    `Book Title: ${tx.bookTitle}`,
    `ISBN: ${tx.bookIsbn}`,
    `Borrow Date: ${tx.borrowDate}`,
    `Due Date: ${tx.dueDate}`,
    `Days Overdue: ${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'}`,
    '',
    'Please return the book to the library circulation desk as soon as possible.',
    '',
    'Thank you,',
    'Sorsogon State University – Bulan Campus Library',
  ].join('\n');

  return {
    to: tx.borrowerEmail.trim(),
    subject,
    body,
  };
}

function buildRawMimeMessage(to: string, subject: string, body: string): string {
  const encodedSubject = `=?UTF-8?B?${encodeUtf8Base64(subject)}?=`;
  const encodedBody = encodeUtf8Base64(body);
  const mime = [
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodedBody,
  ].join('\r\n');

  return encodeBase64Url(mime);
}

async function sendGmailRawMessage(
  accessToken: string,
  raw: string
): Promise<Response> {
  return fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });
}

export async function sendOverdueEmailViaGmail(
  tx: Transaction,
  customNote?: string
): Promise<void> {
  const content = buildOverdueEmailContent(tx);
  const fullBody = customNote?.trim()
    ? `${content.body}\n\nNote from Library: ${customNote.trim()}`
    : content.body;
  const raw = buildRawMimeMessage(content.to, content.subject, fullBody);

  let token = getGmailAccessToken();
  if (!token) {
    token = await authorizeGmailAccess();
  }

  let response = await sendGmailRawMessage(token, raw);

  if (response.status === 401 || response.status === 403) {
    clearGmailAccessToken();
    token = await authorizeGmailAccess();
    response = await sendGmailRawMessage(token, raw);
  }

  if (!response.ok) {
    let detail = `Gmail API error (${response.status})`;
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string };
      };
      if (errJson.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // ignore JSON parse failure
    }
    throw new Error(detail);
  }
}

export { googleProvider };
