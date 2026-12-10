import { useRef } from 'react';
import { useNote } from '../../hooks/useNote';
import { useNoteSocket } from '../../hooks/useNoteSocket';
import { usePageMeta } from '../../hooks/usePageMeta';
import { noteUrl } from '../../lib/report';
import { strings as t } from '../../strings';
import { ConflictBanner } from '../ConflictBanner/ConflictBanner';
import { NoteEditor } from '../NoteEditor/NoteEditor';
import {
  ReportDialog,
  type ReportDialogHandle,
} from '../ReportDialog/ReportDialog';
import { StatusBar } from '../StatusBar/StatusBar';

/** The note and nothing else: textarea, a corner status, and the conflict banner when needed. */
export function NotePage({ path }: { path: string }) {
  usePageMeta(path, true);
  const note = useNote(path);
  const { presence } = useNoteSocket(path, note.engine);
  const { state } = note;
  const report = useRef<ReportDialogHandle>(null);

  return (
    <main className="flex h-full flex-col">
      {state.conflict ? (
        <ConflictBanner
          onUseRemote={note.acceptRemoteVersion}
          onOverwrite={note.overwriteRemote}
        />
      ) : null}
      <NoteEditor
        text={state.text}
        remoteRevision={state.remoteRevision}
        loaded={state.loaded}
        onChange={note.setText}
      />
      <StatusBar
        status={state.status}
        presence={presence}
        expiresAt={state.expiresAt}
      />
      <button
        type="button"
        onClick={() => report.current?.open()}
        className="link fixed cursor-pointer right-3 bottom-2 z-10 rounded bg-bg/85 px-2 py-0.5 text-[11px] text-muted"
      >
        {t.note.report}
      </button>
      <ReportDialog ref={report} noteUrl={noteUrl(path)} />
    </main>
  );
}
