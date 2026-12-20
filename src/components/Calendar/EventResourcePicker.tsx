import { useMemo } from "react";
import { X } from "lucide-react";
import type { ResourceItem } from "../../types/resources";
import { ResourceKindIcon } from "../Resources/ResourceCardMedia";
import { AppSelect, type AppSelectOption } from "../shared/AppSelect";

export interface EventResourcePickerProps {
  resources: ResourceItem[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
}

const RING_CLS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-edge)]";

export function EventResourcePicker({
  resources,
  selectedIds,
  onChange,
}: EventResourcePickerProps) {
  const resourceMap = useMemo(
    () => new Map<string, ResourceItem>(resources.map((r) => [r.id, r])),
    [resources],
  );

  const selectedResources = useMemo(
    () =>
      selectedIds
        .map((id) => resourceMap.get(id))
        .filter((item): item is ResourceItem => Boolean(item)),
    [selectedIds, resourceMap],
  );

  const availableOptions = useMemo<ReadonlyArray<AppSelectOption<string>>>(() => {
    const picked = new Set(selectedIds);
    const remaining = resources.filter((r) => !picked.has(r.id));
    return [
      { value: "", label: remaining.length > 0 ? "Link a resource…" : "All resources linked", disabled: remaining.length === 0 },
      ...remaining.map((r) => ({ value: r.id, label: r.title })),
    ];
  }, [resources, selectedIds]);

  const handleAdd = (id: string) => {
    if (!id || selectedIds.includes(id)) return;
    onChange([...selectedIds, id]);
  };

  const handleRemove = (id: string) => {
    onChange(selectedIds.filter((cur) => cur !== id));
  };

  return (
    <div className="space-y-2">
      <span className="block text-[12px] font-medium text-[var(--muted)]">
        Linked resources
      </span>
      {selectedResources.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedResources.map((res) => (
            <span
              key={res.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-alt)] py-0.5 pl-2.5 pr-0.5 text-[12px] font-medium text-[var(--fg)]"
            >
              <ResourceKindIcon
                kind={res.kind}
                className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]"
              />
              <span className="max-w-[200px] truncate">{res.title}</span>
              <button
                type="button"
                onClick={() => handleRemove(res.id)}
                aria-label={`Unlink ${res.title}`}
                className={`js-press inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] ${RING_CLS}`}
              >
                <X className="h-3 w-3" strokeWidth={2} />
              </button>
            </span>
          ))}
        </div>
      )}
      <AppSelect
        value=""
        onChange={handleAdd}
        options={availableOptions}
        searchable={resources.length >= 6}
        placeholder="Link a resource…"
        ariaLabel="Add linked resource"
        disabled={resources.length === 0 || availableOptions.length <= 1}
      />
    </div>
  );
}
