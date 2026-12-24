import React, { useId, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { StyledInput, StyledSelect } from '../ui/FormControls';
import { Modal } from '../ui/Modal';

export interface FilterField {
  key: string;
  label: string;
  value: string;
  defaultValue: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

interface ListControlsProps {
  query: string;
  onQuery: (query: string) => void;
  placeholder: string;
  fields: FilterField[];
  /** How many rows the current choice leaves, for the button that closes the phone sheet. */
  resultLabel: string;
}

/** Search beside its filters. Below `lg` the filters wait in a sheet, and only the ones in use take up room. */
export const ListControls: React.FC<ListControlsProps> = ({ query, onQuery, placeholder, fields, resultLabel }) => {
  const id = useId();
  const [sheetOpen, setSheetOpen] = useState(false);
  const active = fields.filter((f) => f.value !== f.defaultValue);
  const reset = () => active.forEach((f) => f.onChange(f.defaultValue));

  const select = (field: FilterField, inSheet: boolean) => (
    <StyledSelect
      key={field.key}
      id={`${id}-${field.key}${inSheet ? '-sheet' : ''}`}
      label={inSheet ? field.label : undefined}
      aria-label={inSheet ? undefined : field.label}
      containerClassName={inSheet ? '' : 'w-44'}
      value={field.value}
      onChange={(e) => field.onChange(e.target.value)}
    >
      {field.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </StyledSelect>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <StyledInput
          containerClassName="flex-1 min-w-0"
          type="text"
          icon={<Search className="size-4" />}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onClear={() => onQuery('')}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        <div className="hidden lg:flex items-center gap-2">{fields.map((f) => select(f, false))}</div>
        <IconButton
          label={active.length > 0 ? `Filter and sort, ${active.length} in use` : 'Filter and sort'}
          variant={active.length > 0 ? 'tonal' : 'secondary'}
          onClick={() => setSheetOpen(true)}
          className="lg:hidden"
        >
          <SlidersHorizontal />
        </IconButton>
      </div>

      {active.length > 0 && (
        <div className="lg:hidden flex flex-wrap gap-2">
          {active.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => f.onChange(f.defaultValue)}
              aria-label={`Remove filter: ${f.options.find((o) => o.value === f.value)?.label}`}
              className="h-10 max-w-full pl-3 pr-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-emerald-100/90 dark:bg-emerald-400/14 text-emerald-800 dark:text-emerald-300 cursor-pointer transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35"
            >
              <span className="truncate">{f.options.find((o) => o.value === f.value)?.label}</span>
              <X className="size-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      <Modal
        isOpen={sheetOpen}
        title="Filter and sort"
        onClose={() => setSheetOpen(false)}
        footer={
          <>
            <Button disabled={active.length === 0} onClick={reset}>
              Reset
            </Button>
            <Button variant="primary" onClick={() => setSheetOpen(false)}>
              {resultLabel}
            </Button>
          </>
        }
      >
        {fields.map((f) => select(f, true))}
      </Modal>
    </div>
  );
};

/** Foot of a long list: how much is showing, and how to see the rest. */
export const ShowMore: React.FC<{ shown: number; total: number; onMore: () => void; onAll: () => void }> = ({
  shown,
  total,
  onMore,
  onAll,
}) =>
  total > shown ? (
    <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 dark:border-white/6">
      <p className="text-xs text-slate-600 dark:text-slate-400">
        Showing {shown} of {total}
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={onAll}>
          Show all
        </Button>
        <Button size="sm" onClick={onMore}>
          Show more
        </Button>
      </div>
    </div>
  ) : null;
