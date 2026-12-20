import { EventEditorModal } from "../Calendar/EventEditorModal";
import { MailAttachmentPreviewModal } from "./MailAttachmentPreviewModal";
import { MailComposeModal, type ComposeDraftData } from "./MailComposeModal";
import { MailImportModal } from "./MailImportModal";
import { todayIsoDate } from "./mailHelpers";
import type {
  CalendarEvent, CalendarPrefs, MailAccount, MailAttachment, MailMessage, ResourceItem, ToastAction,
} from "../../types";
import type { SendNewMailInput } from "../../store/workspaceStore";

type NotifyFn = (msg: string, tone?: "neutral" | "accent" | "danger", action?: ToastAction) => void;

export interface MailModalsHostProps {
  accounts: MailAccount[];
  resources: ResourceItem[];
  calendarPrefs: CalendarPrefs;
  selectedAccountId: string | null;
  previewAtt: MailAttachment | null;
  previewSavedId: string | null;
  importOpen: boolean;
  isComposeOpen: boolean;
  composeDraft: ComposeDraftData | null;
  eventEditorOpen: boolean;
  eventDraft: CalendarEvent | null;
  onClosePreview: () => void;
  onSaveAttachment: (att: MailAttachment) => void;
  onOpenResource: (id: string) => void;
  onCloseImport: () => void;
  onImported: (msg: MailMessage) => void;
  onCloseCompose: () => void;
  onRestoreComposeDraft: () => void;
  onSendNewMail: (input: SendNewMailInput) => boolean;
  onSaveCalendarEvent: (ev: CalendarEvent) => boolean;
  onCloseEventEditor: () => void;
  onNotify: NotifyFn;
}

export function MailModalsHost({
  accounts, resources, calendarPrefs, selectedAccountId, previewAtt, previewSavedId,
  importOpen, isComposeOpen, composeDraft, eventEditorOpen, eventDraft,
  onClosePreview, onSaveAttachment, onOpenResource, onCloseImport, onImported,
  onCloseCompose, onRestoreComposeDraft, onSendNewMail, onSaveCalendarEvent, onCloseEventEditor, onNotify,
}: MailModalsHostProps) {
  const defaultAccountId = selectedAccountId ?? accounts[0]?.id ?? "";
  return (
    <>
      <MailAttachmentPreviewModal
        attachment={previewAtt} savedResourceId={previewSavedId}
        onClose={onClosePreview} onSaveToResources={onSaveAttachment} onOpenResource={onOpenResource}
      />
      <MailImportModal
        open={importOpen} accounts={accounts} defaultAccountId={defaultAccountId}
        onClose={onCloseImport} onImported={onImported}
      />
      <MailComposeModal
        open={isComposeOpen} accounts={accounts} resources={resources}
        defaultAccountId={defaultAccountId} draftRequest={composeDraft}
        onClose={onCloseCompose} onRestoreDraft={onRestoreComposeDraft} onNotify={onNotify}
        onSend={onSendNewMail}
      />
      <EventEditorModal
        open={eventEditorOpen} mode="create" initialEvent={eventDraft}
        defaultDate={eventDraft?.date ?? todayIsoDate()} resources={resources}
        weekStartsOn={calendarPrefs.weekStartsOn} onSave={onSaveCalendarEvent}
        onClose={onCloseEventEditor}
      />
    </>
  );
}
