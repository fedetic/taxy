---
quick_id: 260511-t6i
status: complete
---

## Summary

Implemented two invoice UX improvements for BTW period integrity.

## What was done

1. **Migration 008** (`src-tauri/migrations/008_invoice_grootboekrekening.sql`): added `grootboekrekening_id INTEGER REFERENCES accounts(id)` nullable column to invoices table.

2. **invoices.ts**: added `grootboekrekening_id` to `Invoice` + `CreateInvoiceInput` types; updated SELECT column lists in `getOpenInvoices`/`getInvoices`; updated INSERT in `createInvoice`.

3. **Block closed-period booking**: in `InvoiceForm.handleSubmit`, before amount parsing, derive the BTW quarter from the invoice date, call `getBtwPeriod`, and block with a Dutch error if status is `final` or `submitted`.

4. **Greyed-out account in edit mode**: when `initial.grootboekrekening_id` is set, show a disabled read-only div instead of the AccountPicker. Invoices without a linked account (pre-migration) show nothing.

## Files changed
- `src-tauri/migrations/008_invoice_grootboekrekening.sql` (new)
- `src/lib/invoices.ts`
- `src/components/facturen/InvoiceForm.tsx`

## Tests
42/42 pass. TypeScript clean.
