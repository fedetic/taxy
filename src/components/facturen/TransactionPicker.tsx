// src/components/facturen/TransactionPicker.tsx
// Searchable dropdown to link an invoice to a journal entry (D-10).
// Clone of AccountPicker + null/"Geen koppeling" first option.
import { useState, useEffect, useRef } from 'react';

export interface TransactionSummary {
  id: number;
  reference: string | null;
  date: string;         // ISO-8601 YYYY-MM-DD
  description: string;
}

interface TransactionPickerProps {
  transactions: TransactionSummary[];
  value: number | null;
  onChange: (id: number | null) => void;
  disabled?: boolean;
}

function label(t: TransactionSummary): string {
  return `#${t.reference ?? '?'} — ${t.date} — ${t.description}`;
}

export function TransactionPicker({ transactions, value, onChange, disabled }: TransactionPickerProps) {
  const [open, setOpen]   = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = value !== null ? transactions.find(t => t.id === value) ?? null : null;

  const q = search.toLowerCase();
  const filtered = transactions.filter(t =>
    (t.reference ?? '').toLowerCase().includes(q) ||
    t.date.includes(q) ||
    t.description.toLowerCase().includes(q),
  );

  // Click-outside closes dropdown
  useEffect(() => {
    if (!open) return;
    function handleMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open]);

  function handleSelect(id: number | null) {
    onChange(id);
    setOpen(false);
    setSearch('');
  }

  const triggerLabel = selected ? label(selected) : 'Geen koppeling';

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger */}
      <div
        tabIndex={disabled ? -1 : 0}
        role="combobox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen(v => !v)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!disabled) setOpen(v => !v); }
          if (e.key === 'Escape') setOpen(false);
        }}
        className={`flex items-center justify-between border rounded px-3 py-1.5 text-sm cursor-pointer bg-white
          ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500'}
          ${open ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-300'}`}
      >
        <span className={`truncate ${selected ? 'text-gray-900' : 'text-gray-400'}`}>
          {triggerLabel}
        </span>
        <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded shadow-lg">
          <div className="p-2 border-b border-gray-100">
            <input
              autoFocus
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setSearch(''); } }}
              placeholder="Zoek boeking…"
              className="w-full text-sm border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
          <ul className="max-h-52 overflow-y-auto py-1" role="listbox">
            {/* Null option — always visible, not filtered */}
            <li
              role="option"
              aria-selected={value === null}
              onClick={() => handleSelect(null)}
              className={`px-3 py-2 text-sm cursor-pointer italic
                ${value === null ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-500 hover:bg-gray-50'}`}
            >
              Geen koppeling
            </li>

            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-gray-400">Geen boekingen gevonden</li>
            )}
            {filtered.map(t => (
              <li
                key={t.id}
                role="option"
                aria-selected={t.id === value}
                onClick={() => handleSelect(t.id)}
                className={`px-3 py-2 text-sm cursor-pointer truncate
                  ${t.id === value ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-800 hover:bg-gray-50'}`}
              >
                {label(t)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
