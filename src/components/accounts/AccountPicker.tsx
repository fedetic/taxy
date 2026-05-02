// src/components/accounts/AccountPicker.tsx
//
// D-07: Reusable searchable account combobox for use in journal entry forms (P4).
// No external dropdown library — fully custom implementation.

import { useState, useEffect, useRef } from 'react';
import type { Account } from '@/lib/accounts';

// ─── Props ────────────────────────────────────────────────────────────────────

interface AccountPickerProps {
  accounts: Account[];        // pre-loaded list (caller provides)
  value: number | null;       // currently selected account id
  onChange: (id: number) => void;
  placeholder?: string;       // default: "Zoek rekening…"
  disabled?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AccountPicker({
  accounts,
  value,
  onChange,
  placeholder = 'Zoek rekening…',
  disabled,
}: AccountPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = accounts.find(a => a.id === value) ?? null;

  const filtered = accounts.filter(
    a =>
      a.is_active === 1 &&
      (a.code.toLowerCase().includes(search.toLowerCase()) ||
        a.name.toLowerCase().includes(search.toLowerCase()))
  );

  // Click-outside to close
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

  function handleSelect(account: Account) {
    onChange(account.id);
    setOpen(false);
    setSearch('');
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger */}
      <div
        tabIndex={disabled ? -1 : 0}
        role="combobox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen(v => !v)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!disabled) setOpen(v => !v);
          }
          if (e.key === 'Escape') setOpen(false);
        }}
        className={`flex items-center justify-between border rounded px-3 py-1.5 text-sm cursor-pointer bg-white
          ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500'}
          ${open ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-300'}`}
      >
        <span className={selected ? 'text-gray-900' : 'text-gray-400'}>
          {selected ? `${selected.code} — ${selected.name}` : placeholder}
        </span>
        <svg
          className="w-4 h-4 text-gray-400 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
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
              onKeyDown={e => {
                if (e.key === 'Escape') {
                  setOpen(false);
                  setSearch('');
                }
              }}
              placeholder="Typ om te zoeken…"
              className="w-full text-sm border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
          <ul className="max-h-48 overflow-y-auto py-1" role="listbox">
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-gray-400">
                Geen rekeningen gevonden
              </li>
            )}
            {filtered.map(account => (
              <li
                key={account.id}
                role="option"
                aria-selected={account.id === value}
                onClick={() => handleSelect(account)}
                className={`px-3 py-2 text-sm cursor-pointer
                  ${account.id === value
                    ? 'bg-blue-50 text-blue-700 font-medium'
                    : 'text-gray-800 hover:bg-gray-50'
                  }`}
              >
                <span className="font-mono text-xs text-gray-500 mr-2">{account.code}</span>
                {account.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
