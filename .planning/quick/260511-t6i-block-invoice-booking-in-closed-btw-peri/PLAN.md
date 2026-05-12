---
quick_id: 260511-t6i
slug: block-invoice-booking-in-closed-btw-peri
date: 2026-05-11
description: block invoice booking in closed BTW periods; show greyed-out kostenrekening/omzetrekening in edit mode
---

## Tasks

### Task 1 — Migration 008: add `grootboekrekening_id` to invoices

**File:** `src-tauri/migrations/008_invoice_grootboekrekening.sql`

Create the file with:

```sql
-- Migration 008: store the revenue/expense account used when creating an invoice.
-- Enables edit-mode display of the linked grootboekrekening (read-only).
ALTER TABLE invoices ADD COLUMN grootboekrekening_id INTEGER REFERENCES accounts(id);
```

---

### Task 2 — Update `Invoice` type, column lists, and `createInvoice` in `src/lib/invoices.ts`

**File:** `src/lib/invoices.ts`

**2a — Add field to `Invoice` interface** (after `attachment_path`):
```ts
grootboekrekening_id: number | null;
```

**2b — Add field to `CreateInvoiceInput` interface** (after `attachment_path?`):
```ts
grootboekrekening_id?: number | null;
```

**2c — Update the `cols` string used in `getOpenInvoices` and `getInvoices`** — both currently end with `attachment_path, is_deleted, created_at`. Change both to:
```
excl_amount_cents, btw_amount_cents, btw_rate_pct,
transaction_id, attachment_path, grootboekrekening_id, is_deleted, created_at
```

**2d — Update `createInvoice` INSERT** to include `grootboekrekening_id`:

Replace:
```sql
INSERT INTO invoices
  (direction, factuurnummer, date, counterparty,
   excl_amount_cents, btw_amount_cents, btw_rate_pct, transaction_id, attachment_path)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
```
with:
```sql
INSERT INTO invoices
  (direction, factuurnummer, date, counterparty,
   excl_amount_cents, btw_amount_cents, btw_rate_pct, transaction_id, attachment_path,
   grootboekrekening_id)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
```

And add `input.grootboekrekening_id ?? null` as the 10th element in the values array.

**Verify:** `npx vitest run` — 42 tests pass (TypeScript errors would surface if types are wrong).

---

### Task 3 — Feature 1: block save on closed BTW period (InvoiceForm.tsx)

**File:** `src/components/facturen/InvoiceForm.tsx`

**3a — Add import** at the top alongside the existing `btw.ts` imports (or add new import):
```ts
import { getBtwPeriod } from '../../lib/btw';
```
(Check if `btw.ts` is already imported; if so, add `getBtwPeriod` to the existing import.)

**3b — Add period check in `handleSubmit`**, directly after the `!grootboekId` guard block (after line ~104), but only for new invoices. Insert:

```ts
// Block booking in closed BTW periods (only for new invoices)
if (!initial) {
  const invoiceYear    = parseInt(date.substring(0, 4), 10);
  const invoiceMonth   = parseInt(date.substring(5, 7), 10);
  const invoiceQuarter = invoiceMonth <= 3 ? 1
                       : invoiceMonth <= 6 ? 2
                       : invoiceMonth <= 9 ? 3
                       : 4;
  const btwPeriod = await getBtwPeriod(invoiceYear, invoiceQuarter);
  if (btwPeriod && (btwPeriod.status === 'final' || btwPeriod.status === 'submitted')) {
    setError(
      `Deze factuur valt in BTW-kwartaal Q${invoiceQuarter} ${invoiceYear}, ` +
      `dat al is ${btwPeriod.status === 'submitted' ? 'ingediend' : 'afgesloten'}. ` +
      `Aanpassen is niet meer mogelijk.`
    );
    return;
  }
}
```

Place this block **before** `let exclCents: number;` — i.e., still in the synchronous validation section, but after the existing guards. Because `getBtwPeriod` is async, `handleSubmit` is already `async function handleSubmit()` so `await` is fine.

**Verify:** Manually: create an invoice dated in a quarter with a `final`/`submitted` BTW period → save is blocked with Dutch error. `npx vitest run` still passes.

---

### Task 4 — Feature 2: greyed-out account display in edit mode (InvoiceForm.tsx)

**File:** `src/components/facturen/InvoiceForm.tsx`

**4a — Pass `grootboekrekening_id` when calling `createInvoice`** in `handleSubmit` (the existing `createInvoice({...})` call around line 131):

Add `grootboekrekening_id: grootboekId` to the object:
```ts
await createInvoice({
  direction, factuurnummer, date, counterparty,
  excl_amount_cents: exclCents,
  btw_amount_cents: btwCentsCalc,
  btw_rate_pct: btwRatePct,
  attachment_path: attachmentPath,
  grootboekrekening_id: grootboekId,
});
```

**4b — Show greyed-out read-only field in edit mode.** The current block at line ~258 is:
```tsx
{!initial && (
  <div>
    <label ...>
    <AccountPicker ... />
  </div>
)}
```

Replace with:
```tsx
{!initial ? (
  <div>
    <label className="block text-xs font-medium text-gray-600 mb-1">
      {direction === 'SENT' ? 'Omzetrekening' : 'Kostenrekening'}{' '}
      <span className="text-red-500">*</span>{' '}
      <span className="text-gray-400 font-normal">(voor BTW-aangifte)</span>
    </label>
    <AccountPicker
      accounts={accounts.filter(a => a.is_active === 1 && (
        direction === 'SENT'
          ? a.type === 'INCOME'
          : a.type === 'EXPENSE'
      ))}
      value={grootboekId}
      onChange={setGrootboekId}
      placeholder={direction === 'SENT' ? 'Kies omzetrekening…' : 'Kies kostenrekening…'}
    />
  </div>
) : initial.grootboekrekening_id != null ? (
  <div>
    <label className="block text-xs font-medium text-gray-600 mb-1">
      {direction === 'SENT' ? 'Omzetrekening' : 'Kostenrekening'}{' '}
      <span className="text-gray-400 font-normal">(voor BTW-aangifte)</span>
    </label>
    <div className="px-3 py-1.5 text-sm border border-gray-200 rounded bg-gray-100 text-gray-400 cursor-not-allowed">
      {(() => {
        const acct = accounts.find(a => a.id === initial.grootboekrekening_id);
        return acct ? `${acct.code} — ${acct.name}` : `Rekening #${initial.grootboekrekening_id}`;
      })()}
    </div>
  </div>
) : null}
```

**Verify:** Edit an existing invoice → account field is greyed-out read-only. Edit an invoice created before migration 008 (where `grootboekrekening_id` is NULL) → field is hidden (graceful). `npx vitest run` passes.

---

### Task 5 — Run tests and confirm

```bash
npx vitest run
```

All 42 tests must pass. TypeScript compilation must be clean (`npx tsc --noEmit`).

If `tsc` fails on `grootboekrekening_id` in the SELECT column lists (`cols` strings are plain SQL strings, so no TS issue expected), fix the type mismatch.
