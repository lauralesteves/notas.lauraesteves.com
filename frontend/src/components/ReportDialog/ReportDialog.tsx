import {
  type FormEvent,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  canRetry,
  MAX_NAME_LENGTH,
  MAX_REASON_LENGTH,
  noteUrlFromInput,
  type ReportError,
  sendReport,
} from '../../lib/report';
import { strings as t } from '../../strings';

export interface ReportDialogHandle {
  open(): void;
}

interface ReportDialogProps {
  ref?: Ref<ReportDialogHandle>;
  /** Link of the note being reported. Without it, the visitor pastes the link. */
  noteUrl?: string;
}

type View = 'form' | 'sending' | 'success' | ReportError;

const EMPTY = { name: '', email: '', note: '', reason: '', website: '' };

const fieldClass =
  'w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-text placeholder:text-muted/60 focus:border-cyan focus:outline-none';
const labelClass =
  'block text-xs font-bold uppercase tracking-wider text-purple';

/**
 * Report form in a native <dialog>: Esc closes it, focus stays inside while it is open and
 * goes back to the link that opened it. Posts to the lauraesteves.com contact API.
 */
export function ReportDialog({ ref, noteUrl }: ReportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openedAt = useRef(0);
  const [values, setValues] = useState(EMPTY);
  const [noteError, setNoteError] = useState(false);
  const [view, setView] = useState<View>('form');
  const ids = {
    title: useId(),
    name: useId(),
    email: useId(),
    note: useId(),
    noteHint: useId(),
    reason: useId(),
    website: useId(),
  };

  const reset = () => {
    setValues(EMPTY);
    setNoteError(false);
    setView('form');
    openedAt.current = Date.now();
  };

  useImperativeHandle(ref, () => ({
    open() {
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;
      if (view === 'success' || view === 'sending') reset();
      else openedAt.current = openedAt.current || Date.now();
      dialog.showModal();
    },
  }));

  // Errors and success move focus to their heading so screen readers announce them.
  useEffect(() => {
    if (view !== 'form' && view !== 'sending') titleRef.current?.focus();
  }, [view]);

  const set =
    (key: keyof typeof EMPTY) =>
    (event: { currentTarget: { value: string } }) => {
      const { value } = event.currentTarget;
      setValues((v) => ({ ...v, [key]: value }));
      if (key === 'note') setNoteError(false);
    };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const target = noteUrl ?? noteUrlFromInput(values.note);
    if (!target) {
      setNoteError(true);
      document.getElementById(ids.note)?.focus();
      return;
    }
    setView('sending');
    const error = await sendReport(
      {
        name: values.name,
        email: values.email,
        noteUrl: target,
        reason: values.reason,
        website: values.website,
      },
      Date.now() - openedAt.current,
    );
    setView(error ?? 'success');
  };

  const close = () => dialogRef.current?.close();

  const backToForm = () => {
    setView('form');
    requestAnimationFrame(() => document.getElementById(ids.reason)?.focus());
  };

  const sending = view === 'sending';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={ids.title}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border border-line bg-bg p-0 text-left text-base text-text normal-case shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="relative px-5 py-5 sm:px-6">
        <button
          type="button"
          onClick={close}
          aria-label={t.report.close}
          className="absolute top-3 right-3 rounded px-2 py-1 text-muted hover:text-cyan"
        >
          ✕
        </button>

        {view === 'form' || view === 'sending' ? (
          <>
            <h2
              id={ids.title}
              className="pr-8 font-mono text-xl font-bold gradient-text"
            >
              {t.report.title}
            </h2>
            <p className="mt-1 text-sm text-muted">{t.report.description}</p>

            <form
              onSubmit={submit}
              className="mt-4 flex flex-col gap-3"
              autoComplete="off"
            >
              {noteUrl ? (
                <div>
                  <span className={labelClass}>{t.report.noteLabel}</span>
                  <p className="mt-1 break-all font-mono text-sm text-cyan">
                    {noteUrl}
                  </p>
                </div>
              ) : (
                <div>
                  <label htmlFor={ids.note} className={labelClass}>
                    {t.report.noteLabel}
                  </label>
                  <input
                    id={ids.note}
                    type="text"
                    inputMode="url"
                    required
                    value={values.note}
                    onChange={set('note')}
                    placeholder={t.report.notePlaceholder}
                    aria-invalid={noteError}
                    aria-describedby={ids.noteHint}
                    className={`mt-1 font-mono ${fieldClass}`}
                  />
                  <p
                    id={ids.noteHint}
                    className={`mt-1 text-xs ${noteError ? 'text-danger' : 'text-muted'}`}
                  >
                    {noteError ? t.report.noteInvalid : t.report.noteHint}
                  </p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={ids.name} className={labelClass}>
                    {t.report.nameLabel}
                  </label>
                  <input
                    id={ids.name}
                    type="text"
                    required
                    maxLength={MAX_NAME_LENGTH}
                    autoComplete="name"
                    value={values.name}
                    onChange={set('name')}
                    className={`mt-1 ${fieldClass}`}
                  />
                </div>
                <div>
                  <label htmlFor={ids.email} className={labelClass}>
                    {t.report.emailLabel}
                  </label>
                  <input
                    id={ids.email}
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    value={values.email}
                    onChange={set('email')}
                    className={`mt-1 ${fieldClass}`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor={ids.reason} className={labelClass}>
                  {t.report.reasonLabel}
                </label>
                <textarea
                  id={ids.reason}
                  required
                  rows={4}
                  maxLength={MAX_REASON_LENGTH}
                  value={values.reason}
                  onChange={set('reason')}
                  placeholder={t.report.reasonPlaceholder}
                  className={`mt-1 resize-y ${fieldClass}`}
                />
              </div>

              {/* Honeypot: off-screen for people, tempting for bots. */}
              <div
                aria-hidden="true"
                className="absolute -left-[9999px] h-px w-px overflow-hidden"
              >
                <label htmlFor={ids.website}>Website</label>
                <input
                  id={ids.website}
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={values.website}
                  onChange={set('website')}
                />
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={sending}
                  className="btn-primary rounded-md px-4 py-2 text-sm font-bold"
                >
                  {sending ? t.report.sending : t.report.submit}
                </button>
                <button
                  type="button"
                  onClick={close}
                  className="btn-ghost rounded-md px-4 py-2 text-sm font-bold"
                >
                  {t.report.cancel}
                </button>
              </div>
            </form>
          </>
        ) : view === 'success' ? (
          <div role="status" className="py-4 text-center">
            <h2
              id={ids.title}
              ref={titleRef}
              tabIndex={-1}
              className="font-mono text-xl font-bold text-cyan"
            >
              {t.report.successTitle}
            </h2>
            <p className="mt-2 text-sm text-muted">{t.report.successDesc}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={close}
                className="btn-primary rounded-md px-4 py-2 text-sm font-bold"
              >
                {t.report.close}
              </button>
              <button
                type="button"
                onClick={reset}
                className="btn-ghost rounded-md px-4 py-2 text-sm font-bold"
              >
                {t.report.another}
              </button>
            </div>
          </div>
        ) : (
          <div role="alert" className="py-4 text-center">
            <h2
              id={ids.title}
              ref={titleRef}
              tabIndex={-1}
              className="font-mono text-xl font-bold text-danger"
            >
              {t.report.errors[view].title}
            </h2>
            <p className="mt-2 text-sm text-muted">
              {t.report.errors[view].desc}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {canRetry(view) ? (
                <button
                  type="button"
                  onClick={() => submit()}
                  className="btn-primary rounded-md px-4 py-2 text-sm font-bold"
                >
                  {t.report.retry}
                </button>
              ) : null}
              <button
                type="button"
                onClick={backToForm}
                className="btn-ghost rounded-md px-4 py-2 text-sm font-bold"
              >
                {t.report.back}
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
