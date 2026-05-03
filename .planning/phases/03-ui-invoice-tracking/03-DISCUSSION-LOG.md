# Phase 3 — Discussion Log

**Phase:** 3 — UI & Invoice Tracking
**Date:** 2026-05-02
**Gray areas discussed:** 5

---

## Area 1: Grootboek Navigation

**Q1: How should users navigate to the grootboek overzicht?**
Options presented: Click account row (drill-down) / Dedicated nav item / Both
→ **Selected: Click account row in Rekeningen page** — natural drill-down, no extra nav item

**Q2: What date filtering should the grootboek overzicht offer?**
Options presented: Presets only / Custom date pickers only / Both
→ **Selected: Both** — presets (Dit boekjaar, Dit kwartaal, Deze maand) + custom from/to override

**Q3: How should the running balance be displayed per row?**
Options presented: Single signed column / Separate D/C/Saldo columns / You decide
→ **Selected: Single running balance column** — signed, positive = debit balance

---

## Area 2: Invoice Page Layout

**Q1: How should sent and received invoices be presented?**
Options presented: Single page with tabs / Two separate pages / Single list with filter
→ **Selected: Single 'Facturen' page with Verzonden/Ontvangen tabs**

**Q2: How should the add/edit invoice form be presented?**
Options presented: Inline (like journal entry) / Modal / You decide
→ **Selected: Inline form above list** — same pattern as journal entry

---

## Area 3: BTW Rate Input

**Q1: How should the BTW rate be entered?**
Options presented: Dropdown (0/9/21%) / Free number input / You decide
→ **Selected: Dropdown restricted to 0%, 9%, 21%**

**Q2: Should BTW amount auto-calculate?**
Options presented: Auto-calculate (read-only) / Both fields manual / Auto with override
→ **Selected: Auto-calculate** — excl × rate, read-only field

---

## Area 4: Invoice → Journal Link

**Q1: How should users link an invoice to a journal entry?**
Options presented: Search by reference / Date suggestions / Link button after save / You decide
→ **Selected: Search by reference number** — dropdown of journal entries in active fiscal year

**Q2: Should the link be required?**
Options presented: Optional (at create or edit) / Mandatory / Separate action only
→ **Selected: Optional** — can be set at create time or added later via edit
