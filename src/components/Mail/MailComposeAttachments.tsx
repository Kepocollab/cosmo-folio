import { useMemo } from "react";
import { X } from "lucide-react";
import type { MailAttachment, ResourceItem } from "../../types";
import { ResourceKindIcon } from "../Resources/ResourceCardMedia";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";
import { resourceToMailAttachment } from "./mailAttachmentUtils";

export interface MailComposeAttachmentsProps {
  resources: ResourceItem[];
  attachments: MailAttachment[];
  onChange: (next: MailAttachment[]) => void;
}

export function MailComposeAttachments({
  resources,
  attachments,
  onChange,
}: MailComposeAttachmentsProps) {
  const options = useMemo<ReadonlyArray<AppSelectOption<string>>>(() => {
    const usedIds = new Set(attachments.map((a) => a.id));
    const available = resources.filter((r) => !usedIds.has(`att-res-${r.id}`));
    return [
      {
        value: "",
        label: available.length > 0 ? "Attach workspace resource…" : "No more resources to attach",
        disabled: available.length === 0,
      },
      ...available.map((r) => ({ value: r.id, label: r.title })),
    ];
  }, [resources, attachments]);

  const handleAdd = (resourceId: string) => {
    if (!resourceId) return;
    const found = resources.find((r) => r.id === resourceId);
    if (!found) return;
    const att = resourceToMailAttachment(found);
    if (attachments.some((a) => a.id === att.id)) return;
    onChange([...attachments, att]);
  };

  const handleRemove = (attId: string) => {
    onChange(attachments.filter((a) => a.id !== attId));
  };

  return (
    <div className="space-y-2">
      <span className="block text-[12.5px] font-medium text-[var(--muted)]">
        Attachments
      </span>
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {attachments.map((att) => (
            <span
              key={att.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-alt)] py-0.5 pl-2.5 pr-0.5 text-[12px] font-medium text-[var(--fg)]"
            >
              <ResourceKindIcon
                kind={att.resourceKind}
                className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]"
              />
              <span className="max-w-[180px] truncate">{att.filename}</span>
              <span className="shrink-0 tabular-nums text-[11.5px] text-[var(--muted)]">
                {att.sizeLabel}
              </span>
              <button
                type="button"
                onClick={() => handleRemove(att.id)}
                aria-label={`Remove ${att.filename}`}
                className="js-press inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
              >
                <X className="h-3 w-3" strokeWidth={2} />
              </button>
            </span>
          ))}
        </div>
      )}
      {resources.length > 0 && (
        <AppSelect
          value=""
          onChange={handleAdd}
          options={options}
          searchable={resources.length >= 6}
          placeholder="Attach workspace resource…"
          ariaLabel="Attach workspace resource"
          disabled={options.length <= 1}
        />
      )}
    </div>
  );
}
