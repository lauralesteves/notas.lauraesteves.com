import { normalizePath, validatePath } from './path';

/**
 * Note reports go through the contact API of lauraesteves.com (the same one its contact
 * form uses), which emails them to Laura. VITE_REPORT_API_URL overrides it for local tests.
 */
export const REPORT_API_URL =
  import.meta.env.VITE_REPORT_API_URL || 'https://api.lauraesteves.com/contact';

/** The API checks this daily token; its seed is always the API's own URL. */
const AUTH_SEED = 'https://api.lauraesteves.com';

/** Canonical site URL: the API only keeps links to it in the email. */
export const SITE_URL = 'https://notas.lauraesteves.com';

/** The API drops messages sent faster than this after the form opened. */
export const MIN_FILL_MS = 3000;

export const MAX_NAME_LENGTH = 120;
export const MAX_REASON_LENGTH = 5000;

/** Today in São Paulo as YYYY-MM-DD: the day the API uses for the token. */
export function saoPauloDay(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

/** SHA-256 hex of "<api url>:<day>", sent as `X-Auth: Token <hash>`. */
export async function reportAuthToken(
  day: string = saoPauloDay(),
): Promise<string> {
  const data = new TextEncoder().encode(`${AUTH_SEED}:${day}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

/** Link of a note from its (already valid) path. */
export function noteUrl(path: string): string {
  return `${SITE_URL}/${path}`;
}

const SITE_PREFIX =
  /^(?:https?:\/\/)?(?:www\.)?notas\.lauraesteves\.com(?=\/|$)/i;

/**
 * Turns what someone pasted (full URL, URL without scheme, or just the path) into the
 * canonical link of a note, or null when it is not a note of this site.
 */
export function noteUrlFromInput(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (SITE_PREFIX.test(value)) {
    value = value.replace(SITE_PREFIX, '');
  } else if (hasScheme || /^[^/]*\.[a-z]{2,}(?:\/|$)/i.test(value)) {
    return null;
  }
  value = value.replace(/[?#].*$/, '');
  const path = normalizePath(value.startsWith('/') ? value : `/${value}`);
  if (!path || validatePath(path)) return null;
  return noteUrl(path);
}

export interface ReportForm {
  name: string;
  email: string;
  noteUrl: string;
  reason: string;
  /** Honeypot: hidden from people, filled by bots. */
  website: string;
}

/** Body of POST /contact, the same shape the lauraesteves.com contact form sends. */
export function buildReportPayload(form: ReportForm, elapsedMs: number) {
  return {
    name: form.name.trim(),
    email: form.email.trim(),
    subject: 'report',
    message: form.reason.trim(),
    website: form.website,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    lang: 'pt',
    page: form.noteUrl,
  };
}

export type ReportError = 'rate' | 'busy' | 'invalid' | 'offline' | 'generic';

/** Which error the visitor sees for a failed response. */
export function reportErrorForStatus(status: number): ReportError {
  if (status === 429) return 'rate';
  if (status === 503) return 'busy';
  if (status === 400) return 'invalid';
  return 'generic';
}

/** Retrying right away only makes sense when the problem was the connection or a hiccup. */
export function canRetry(error: ReportError): boolean {
  return error === 'offline' || error === 'generic';
}

/** Sends the report. Resolves to null on success or to the error to show. */
export async function sendReport(
  form: ReportForm,
  elapsedMs: number,
  fetchImpl: typeof fetch = fetch,
): Promise<ReportError | null> {
  try {
    const token = await reportAuthToken();
    const response = await fetchImpl(REPORT_API_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Auth': `Token ${token}`,
      },
      body: JSON.stringify(buildReportPayload(form, elapsedMs)),
    });
    return response.ok ? null : reportErrorForStatus(response.status);
  } catch {
    return typeof navigator !== 'undefined' && navigator.onLine === false
      ? 'offline'
      : 'generic';
  }
}
