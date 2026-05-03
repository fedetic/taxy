// src/components/accounts/AccountsPage.tsx
//
// D-01: Flat list sorted by 4-digit code.
// D-03: System accounts show 🔒 badge; only name editable; no delete button.
// D-04: Non-system accounts with splits: delete blocked with Dutch error.
// D-08: Inline edit — row expands in-place; no modals.
// D-11: No page reloads — all state in React.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  type Account,
  type AccountType,
  type BtwCode,
  getAccounts,
  createAccount,
  updateAccount,
  softDeleteAccount,
} from '@/lib/accounts';

// ─── Constants ────────────────────────────────────────────────────────────────

const TYPE_LABELS: Record<AccountType, string> = {
  ASSET: 'Activa',
  LIABILITY: 'Passiva',
  EQUITY: 'Eigen vermogen',
  INCOME: 'Omzet',
  EXPENSE: 'Kosten',
};

const BTW_OPTIONS: Array<{ value: BtwCode | ''; label: string }> = [
  { value: '', label: '—' },
  { value: 'HOOG_INK_21', label: 'HOOG_INK_21' },
  { value: 'LAAG_INK_9', label: 'LAAG_INK_9' },
  { value: 'HOOG_VERK_21', label: 'HOOG_VERK_21' },
  { value: 'LAAG_VERK_9', label: 'LAAG_VERK_9' },
];

const ACCOUNT_TYPES: AccountType[] = ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'];

// ─── Toast ────────────────────────────────────────────────────────────────────

interface ToastState {
  message: string;
  type: 'success' | 'error';
}

// ─── ViewRow sub-component ────────────────────────────────────────────────────

interface ViewRowProps {
  account: Account;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onNavigate: () => void;
}

function ViewRow({ account, onEdit, onDelete, onNavigate }: ViewRowProps) {
  return (
    <tr
      className="hover:bg-gray-50 cursor-pointer group"
      onClick={(e) => {
        if ((e.target as Element).closest('button')) return;
        onNavigate();
      }}
    >
      <td className="px-4 py-2.5">
        <span className="font-mono text-sm text-gray-700">{account.code}</span>
      </td>
      <td className="px-4 py-2.5">
        <span className="text-sm text-gray-900">{account.name}</span>
        {account.is_system === 1 && (
          <span className="ml-1.5 text-xs" title="Systeemrekening">🔒</span>
        )}
      </td>
      <td className="px-4 py-2.5">
        <span className="text-sm text-gray-700">{TYPE_LABELS[account.type]}</span>
      </td>
      <td className="px-4 py-2.5">
        {account.btw_code ? (
          <span className="inline-block bg-blue-50 text-blue-700 text-xs px-1.5 py-0.5 rounded font-mono">
            {account.btw_code}
          </span>
        ) : (
          <span className="text-gray-400 text-sm">—</span>
        )}
      </td>
      <td className="px-4 py-2.5 text-right">
        <div className="flex items-center justify-end gap-2 invisible group-hover:visible">
          <button
            onClick={() => onEdit(account.id)}
            className="text-blue-600 hover:text-blue-800 text-xs px-3 py-1.5"
          >
            Bewerken
          </button>
          {account.is_system === 0 && (
            <button
              onClick={() => onDelete(account.id)}
              className="text-red-600 hover:text-red-800 text-xs px-3 py-1.5"
            >
              Verwijderen
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

// ─── EditRow sub-component ────────────────────────────────────────────────────

interface EditRowProps {
  account: Account;
  onSave: (id: number, data: { code: string; name: string; type: AccountType; btw_code: BtwCode | null }) => Promise<void>;
  onCancel: () => void;
}

function EditRow({ account, onSave, onCancel }: EditRowProps) {
  const [code, setCode] = useState(account.code);
  const [name, setName] = useState(account.name);
  const [type, setType] = useState<AccountType>(account.type);
  const [btwCode, setBtwCode] = useState<BtwCode | ''>(account.btw_code ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    // Validation
    if (account.is_system === 0 && !code.match(/^\d{4}$/)) {
      setError('Code moet uit 4 cijfers bestaan.');
      return;
    }
    if (!name.trim()) {
      setError('Naam is verplicht.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(account.id, {
        code,
        name: name.trim(),
        type,
        btw_code: btwCode === '' ? null : btwCode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Onbekende fout');
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="bg-blue-50">
      <td className="px-4 py-2.5">
        {account.is_system === 1 ? (
          <span className="font-mono text-sm text-gray-500">{account.code}</span>
        ) : (
          <input
            type="text"
            value={code}
            onChange={e => setCode(e.target.value)}
            maxLength={4}
            className="w-20 text-sm font-mono border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        )}
      </td>
      <td className="px-4 py-2.5">
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
        />
      </td>
      <td className="px-4 py-2.5">
        {account.is_system === 1 ? (
          <span className="text-sm text-gray-500">{TYPE_LABELS[account.type]}</span>
        ) : (
          <select
            value={type}
            onChange={e => setType(e.target.value as AccountType)}
            className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          >
            {ACCOUNT_TYPES.map(t => (
              <option key={t} value={t}>{TYPE_LABELS[t]}</option>
            ))}
          </select>
        )}
      </td>
      <td className="px-4 py-2.5">
        {account.is_system === 1 ? (
          <span className="text-sm text-gray-500">
            {account.btw_code ?? '—'}
          </span>
        ) : (
          <select
            value={btwCode}
            onChange={e => setBtwCode(e.target.value as BtwCode | '')}
            className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          >
            {BTW_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        )}
      </td>
      <td className="px-4 py-2.5">
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded disabled:opacity-50"
            >
              {saving ? 'Opslaan…' : 'Opslaan'}
            </button>
            <button
              onClick={onCancel}
              className="border border-gray-300 text-gray-700 text-xs px-3 py-1.5 rounded hover:bg-gray-50"
            >
              Annuleren
            </button>
          </div>
          {error && (
            <p className="text-xs text-red-600">{error}</p>
          )}
        </div>
      </td>
    </tr>
  );
}

// ─── CreateForm ────────────────────────────────────────────────────────────────

interface CreateFormProps {
  onCreated: () => void;
  onClose: () => void;
  showToast: (msg: string, type: 'success' | 'error') => void;
}

function CreateForm({ onCreated, onClose, showToast }: CreateFormProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('EXPENSE');
  const [btwCode, setBtwCode] = useState<BtwCode | ''>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    if (!code.match(/^\d{4}$/)) {
      setError('Code moet uit 4 cijfers bestaan.');
      return;
    }
    if (!name.trim()) {
      setError('Naam is verplicht.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createAccount({
        code,
        name: name.trim(),
        type,
        btw_code: btwCode === '' ? null : btwCode,
      });
      showToast('Rekening aangemaakt', 'success');
      onCreated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Onbekende fout bij aanmaken';
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mb-4 p-4 border border-blue-200 rounded-lg bg-blue-50">
      <h2 className="text-sm font-semibold text-gray-800 mb-3">Nieuwe rekening aanmaken</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs text-gray-600 mb-1">Code</label>
          <input
            type="text"
            value={code}
            onChange={e => setCode(e.target.value)}
            maxLength={4}
            placeholder="bijv. 9100"
            className="w-24 text-sm font-mono border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>
        <div className="flex-1 min-w-48">
          <label className="block text-xs text-gray-600 mb-1">Naam</label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Naam van de rekening"
            className="w-full text-sm border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1">Type</label>
          <select
            value={type}
            onChange={e => setType(e.target.value as AccountType)}
            className="text-sm border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
          >
            {ACCOUNT_TYPES.map(t => (
              <option key={t} value={t}>{TYPE_LABELS[t]}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1">BTW-code</label>
          <select
            value={btwCode}
            onChange={e => setBtwCode(e.target.value as BtwCode | '')}
            className="text-sm border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
          >
            {BTW_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button
            onClick={handleCreate}
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded disabled:opacity-50"
          >
            {saving ? 'Aanmaken…' : 'Aanmaken'}
          </button>
          <button
            onClick={onClose}
            className="border border-gray-300 text-gray-700 text-xs px-3 py-1.5 rounded hover:bg-gray-50"
          >
            Sluiten
          </button>
        </div>
      </div>
      {error && (
        <p className="mt-2 text-xs text-red-600">{error}</p>
      )}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export function AccountsPage() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  async function loadAccounts() {
    try {
      const data = await getAccounts();
      setAccounts(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Fout bij laden van rekeningen');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAccounts();
  }, []);

  async function handleSave(
    id: number,
    data: { code: string; name: string; type: AccountType; btw_code: BtwCode | null }
  ) {
    await updateAccount(id, data);
    await loadAccounts();
    setEditingId(null);
    showToast('Rekening opgeslagen', 'success');
  }

  async function handleDelete(id: number) {
    try {
      await softDeleteAccount(id);
      await loadAccounts();
      showToast('Rekening verwijderd', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Onbekende fout bij verwijderen',
        'error'
      );
    }
  }

  const activeAccounts = accounts.filter(a => a.is_active === 1);

  return (
    <div className="max-w-5xl mx-auto p-6">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow text-white text-sm z-50 ${
            toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-gray-900">Rekeningschema</h1>
        <button
          onClick={() => {
            setShowCreateForm(v => !v);
            setEditingId(null);
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white text-sm px-4 py-2 rounded"
        >
          {showCreateForm ? 'Sluiten' : 'Nieuwe rekening'}
        </button>
      </div>

      {/* Create form */}
      {showCreateForm && (
        <CreateForm
          onCreated={() => {
            setShowCreateForm(false);
            loadAccounts();
          }}
          onClose={() => setShowCreateForm(false)}
          showToast={showToast}
        />
      )}

      {/* Loading / error states */}
      {loading && (
        <p className="text-sm text-gray-500">Laden…</p>
      )}
      {loadError && (
        <p className="text-sm text-red-600">{loadError}</p>
      )}

      {/* Table */}
      {!loading && !loadError && (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Code</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Naam</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Type</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">BTW-code</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Acties</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {activeAccounts.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-sm text-gray-400">
                    Geen rekeningen gevonden.
                  </td>
                </tr>
              )}
              {activeAccounts.map(account =>
                editingId === account.id ? (
                  <EditRow
                    key={account.id}
                    account={account}
                    onSave={handleSave}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <ViewRow
                    key={account.id}
                    account={account}
                    onEdit={id => {
                      setEditingId(id);
                      setShowCreateForm(false);
                    }}
                    onDelete={handleDelete}
                    onNavigate={() => navigate('/grootboek/' + account.id)}
                  />
                )
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Account count */}
      {!loading && !loadError && (
        <p className="mt-3 text-xs text-gray-400">
          {activeAccounts.length} rekening{activeAccounts.length !== 1 ? 'en' : ''}
        </p>
      )}
    </div>
  );
}
