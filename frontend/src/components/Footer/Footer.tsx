import { useRef } from 'react';
import { LAURA_URL } from '../../config';
import { strings as t } from '../../strings';
import {
  ReportDialog,
  type ReportDialogHandle,
} from '../ReportDialog/ReportDialog';

const currentYear = new Date().getFullYear();

/** Same footer as tao.lauraesteves.com (fixed at the bottom), plus the report button on a third line. */
export function Footer() {
  const report = useRef<ReportDialogHandle>(null);

  return (
    <footer className="fixed right-0 bottom-0 left-0 z-50 bg-bg/85 py-3 text-center text-sm text-white backdrop-blur-sm">
      <p className="font-bold uppercase">{t.footer.tagline}</p>
      <p>
        &copy; {currentYear} | {t.footer.madeWith}{' '}
        <a
          href={LAURA_URL}
          target="_blank"
          className="font-bold transition-opacity hover:opacity-80"
          rel="noreferrer"
        >
          {t.footer.name}
        </a>{' '}
        {t.footer.at}{' '}
        <a
          href="https://enkicode.com.br"
          target="_blank"
          className="font-bold transition-opacity hover:opacity-80"
          rel="noreferrer"
        >
          Enkicode
        </a>
      </p>
      <p>
        <button
          type="button"
          onClick={() => report.current?.open()}
          className="link cursor-pointer text-muted"
        >
          {t.footer.report}
        </button>
      </p>
      <ReportDialog ref={report} />
    </footer>
  );
}
