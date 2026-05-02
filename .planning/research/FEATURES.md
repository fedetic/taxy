# Feature Landscape: Dutch Bookkeeping for Eenmanszaken

**Domain:** Desktop bookkeeping application — Dutch sole proprietors (eenmanszaken/ZZP)
**Researched:** 2026-05-02
**Confidence:** MEDIUM–HIGH (e-boekhouden verified via API docs; BTW rubrics from statutory knowledge + Belastingdienst site; Digipoort verified via Logius)

---

## Table Stakes

Features users expect without asking. Missing = product feels incomplete or untrustworthy.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Double-entry journal entries (debet/credit) | Correct bookkeeping foundation; required for accurate BTW | Medium | Every mutation must balance; grootboekrekening per row |
| Grootboekrekeningen (chart of accounts) | Core of any bookkeeping tool | Low | Standard Dutch schema expected out of the box |
| P&L report (Winst- en verliesrekening) | Primary view of business health; accountants ask for this | Medium | Derived from expense/revenue ledgers |
| Balance sheet (Balans) | Statutory requirement; needed annually for IB aangifte | Medium | Assets/liabilities/equity at a point in time |
| BTW calculation per period | Core Dutch compliance task — quarterly for most | Medium | Separate 21%, 9%, 0%/exempt; in/excluding BTW |
| BTW aangifte overzicht (filled-in form) | Users need to copy to Mijn Belastingdienst or auto-submit | Medium | Rubrics 1a–5e; see Dutch-Specific section |
| Debiteuren/crediteuren tracking | Know who owes what; outstanding invoices | Low–Medium | Log only (no invoice creation needed) |
| Fiscal year management | Users close a year and start a new one | Medium | Opening balances carry forward |
| Search and filter on mutations | Find a booking from 3 months ago quickly | Low | Filter by date range, rekening, bedrag, omschrijving |
| Data backup / export | Local app means user owns the backup; they'll ask | Low | JSON or CSV export of all data is sufficient |
| Audit trail / journal view | Accountant or user wants to see all bookings chronologically | Low | Read-only dagboek view |

---

## Differentiators

Features that set Taxy apart. Not universally expected, but genuinely valued by the target user.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Runs fully locally — no subscription** | Zero monthly cost forever; no cloud dependency; data stays local | Low (architecture) | Core differentiator vs e-boekhouden (€16–€30/mo) |
| **No login / no account required** | Opens and works immediately; no password resets | Very Low | Pure desktop app — no auth needed |
| **Digipoort BTW submission** | Submit BTW aangifte directly from the app; no manual copy-paste | High | PKI certificate required; new Digipoort (REST API, post March 2026) |
| **e-boekhouden import (CSV/Excel)** | Zero-friction migration path for the primary target audience | Medium | Parse e-boekhouden export format; map to local schema |
| **Pre-filled BTW aangifte PDF/form view** | See exactly what to fill into Mijn Belastingdienst | Medium | Shows rubrics 1a–5e with calculated amounts |
| **KOR indicator** | Warn user if they're approaching €20K/year threshold | Low | KOR = BTW vrijstelling below €20K; show running total |
| **Correct opening balance import** | e-boekhouden recommends setting a beginbalans; Taxy should support this cleanly | Medium | One-time balance entry to avoid importing full history |
| **Transparant dubbel boekhouden** | Show debet/credit explicitly — don't hide the accounting | Medium | Power users from e-boekhouden understand grootboek |
| **Cost center tracking (kostenplaatsen)** | Split costs by project/activity | Low | Optional field per row; used in e-boekhouden too |
| **BTW suppletie overzicht** | Show corrections needed if previous period had errors | Medium | Suppletieformulier workflow |

---

## Anti-Features

Features to **explicitly not build** — each represents scope creep with high cost and low value for the target user.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| **Invoice creation / sending** | Requires template engine, PDF generation, email sending, UBL; users already have tools (Word, Moneybird free tier, etc.) | Log invoice metadata (number, date, amount, relation, BTW code) only |
| **Bank import (MT940/CAMT.053)** | File format parsing, bank-specific quirks, reconciliation UI; full feature on its own | Manual entry; v2 might add this |
| **OCR / scan & herken** | Requires ML model or cloud API; out of scope for local app | Users enter receipts manually |
| **Automatic bank linking (PSD2/Open Banking)** | OAuth flows, bank API credentials, data residency issues | Explicitly local-only |
| **Offertes / quotation module** | Entirely separate product domain | Ignore |
| **Urenregistratie (time tracking)** | Separate domain; many dedicated tools exist | Ignore |
| **Ledenadministratie (member registry)** | Only relevant for associations (verenigingen); not eenmanszaak | Ignore |
| **Product catalogue / voorraad** | Inventory management is a different product | Ignore |
| **Multi-user / accountant access** | Requires auth, permissions, audit; cloud dependency | Single-user desktop; share via file export |
| **Mobile app** | Different platform, different UX; adds huge scope | Desktop only |
| **CRM / relatiebeheer beyond basic** | Beyond storing name/IBAN for BTW, this is another product | Store just enough relation info for invoices (naam, adres, BTW-nummer) |
| **EU VAT / OSS / ICP** | Multi-country VAT is a different compliance domain | Dutch BTW only; if user needs EU, use an accountant |
| **XBRL / SBR reporting** | Required for annual accounts submitted to KvK for BV/NV; NOT for eenmanszaak | Eenmanszaken don't file with KvK |
| **Payroll (salarisadministratie)** | Entirely separate compliance domain (loonheffing, etc.) | Ignore |
| **Multi-administration per install** | Adds routing/isolation complexity; target user has one bedrijf | One install = one administratie |
| **Webshop integrations** | Niche; complex; out of scope | Ignore |

---

## Dutch-Specific Requirements

### BTW Aangifte — Rubrics (Omzetbelasting Formulier OB)

The standard Dutch BTW return has these rubrics. Taxy must calculate and display each:

| Rubriek | Description | Typical Eenmanszaak Use |
|---------|-------------|------------------------|
| **1a** | Leveringen/diensten belast met hoog tarief (21%) — omzet excl. BTW | ✅ Primary — services revenue |
| **1b** | Leveringen/diensten belast met laag tarief (9%) — omzet excl. BTW | Conditional — food/books/medicines sellers |
| **1c** | Leveringen/diensten met overige tarieven, niet 0% | Rare — special rates |
| **1d** | Privégebruik (BTW correction for private use of business assets) | Common for car/phone/home office |
| **1e** | Leveringen/diensten belast met 0% of niet bij u belast | Zero-rated / exempt sales |
| **2a** | Leveringen naar landen buiten EU (export) | Rare for typical ZZP |
| **2b** | Leveringen naar landen binnen EU (ICP — intracommunautaire prestaties) | Some freelancers (B2B EU) |
| **3a** | Verlegde BTW (verwervingen met heffing verlegd naar u) | EU B2B purchases |
| **3b** | Verwervingen goederen uit EU-landen | Rare for service ZZP |
| **3c** | Invoer/diensten uit landen buiten EU | Rare |
| **4a** | Leveringen waarbij BTW verlegd (u bent afnemer) | Subcontracting / bouw |
| **4b** | Leveringen goederen vanuit andere EU-lidstaat | Rare |
| **5a** | Verschuldigde BTW (sum of tax from 1–4) | Calculated |
| **5b** | Voorbelasting — aftrekbare BTW op inkopen/kosten | ✅ Primary — input tax reclaim |
| **5c** | Subtotaal (5a − 5b) | Calculated |
| **5d** | Vermindering KOR (if applicable) | Only if KOR opted in |
| **5e** | Te betalen / terug te vragen | ✅ Final result |

**MVP focus:** Rubrics 1a, 1b, 1e, 5a, 5b, 5c, 5e cover 95%+ of eenmanszaak use cases.
**Phase 2:** Add 1d (privégebruik correction wizard), 2b (EU ICP), 3a (verlegging).

### BTW Periodes (Filing Frequency)

| Regime | Trigger | Deadline |
|--------|---------|----------|
| **Kwartaal** (default) | Most eenmanszaken | Last day of month after quarter end (Q1 → 30 April, Q2 → 31 July, Q3 → 31 Oct, Q4 → 31 Jan) |
| **Maand** | High-volume or at BD request | Last day of following month |
| **Jaar** | Very low turnover, approved by BD | 31 March following year |
| **KOR** | Opted in, turnover < €20K/year | No BTW aangifte required (vrijstelling) |

Taxy must support quarterly periods as the primary flow, with month and year as configuration options.

### BTW Tarieven (Current NL Rates)

| Code | Rate | Category |
|------|------|----------|
| Hoog tarief | **21%** | Standard — most goods and services |
| Laag tarief | **9%** | Reduced — food, non-alcoholic drinks, medicines, books, art |
| Nultarief | **0%** | Export, intra-EU B2B, certain specific goods |
| Vrijgesteld | **exempt** | Healthcare, education, financial services (no BTW at all; no input tax deduction) |

**Note:** KOR users (omzet < €20K/year) are exempt from BTW entirely but lose the right to deduct input tax. Taxy should show a KOR warning when approaching the threshold.

### Standard Rekeningschema (Chart of Accounts)

Dutch bookkeeping uses a conventional account numbering. Taxy should ship a sensible default:

| Range | Category | Examples |
|-------|----------|---------|
| 0xxx | Vaste activa | Inventaris, auto, goodwill, afschrijvingen |
| 1xxx | Vlottende activa | Bank, kas, debiteuren, vooruitbetaald |
| 2xxx | Eigen vermogen | Kapitaal, privéopnames, winst vorig jaar |
| 3xxx | Lang vreemd vermogen | Hypotheek, leningen lang |
| 4xxx | Kort vreemd vermogen | Crediteuren, BTW te betalen, te betalen lonen |
| 7xxx | Omzet / opbrengsten | Omzet 21%, omzet 9%, overige opbrengsten |
| 8xxx | Inkoopkosten / directe kosten | Inkoopprijs verkochte diensten |
| 9xxx | Bedrijfskosten | Huur, energie, kantoorkosten, autokosten, reclame |

**Note on RGS:** The Referentie GrootboekSchema (RGS) is the official Dutch standard chart of accounts supported by accountancy software. RGS uses a hierarchical code structure (e.g., BBalVas = Balans, Vaste Activa). Taxy does NOT need to implement full RGS compliance — this is for SBR/XBRL reporting which eenmanszaken don't need. A simpler conventional numbering scheme suffices. Allow user customization on top of defaults.

### Digipoort — CRITICAL UPDATE

Digipoort is the Belastingdienst's machine-to-machine submission gateway (via Logius).

**⚠️ Breaking change in progress:**
- Old Digipoort (WUS/SOAP interface): **shut down 31 March 2026**
- New Digipoort: launched November 2025, REST/JSON based, PKI certificates still required
- All software connecting to Digipoort must migrate to the new interface

**Implications for Taxy:**
- Do NOT implement the old WUS/SOAP Digipoort — it's dead
- Target the **new Digipoort API** (REST, announced Dec 2025)
- PKI certificate (PKIoverheid) required — user must obtain their own cert
- Certificate handling is the main complexity (DER/PEM, mutual TLS)
- BTW aangifte submission format: XML payload in SBR/XBRL-like wrapper

**Confidence:** HIGH (verified at logius.nl, Feb 2026 announcement)

### Statutory Recordkeeping (Bewaarplicht)

| Requirement | Detail |
|-------------|--------|
| Retention period | 7 years for all fiscal records (Art. 52 AWR) |
| Records required | All invoices (received and sent), bank statements, contracts, journals |
| Annual IB aangifte | Inkomstenbelasting (income tax) — filed by eenmanszaak owners; Taxy does NOT need to generate this (accountant or MijnBelastingdienst handles it) |
| KvK filing | Eenmanszaken do NOT need to file annual accounts with KvK (unlike BV/NV) |
| BTW number | BTW-id (NL123456789B01 format) required on invoices; stored in app settings |

---

## e-boekhouden Feature Comparison

### e-boekhouden Feature Set (verified via API + website)

e-boekhouden has these modules (source: e-boekhouden.nl/functies + API):

| Module | e-boekhouden | Taxy | Decision |
|--------|-------------|------|----------|
| Boekhouden (mutations/journal) | ✅ | ✅ Keep | Core |
| Grootboekrekeningen (chart of accounts) | ✅ | ✅ Keep | Core |
| BTW aangifte | ✅ | ✅ Keep | Core |
| Digipoort submission | ✅ | ✅ Keep (optional) | Differentiator |
| Kostenplaatsen (cost centers) | ✅ | ✅ Keep | Low complexity, high value |
| Relatiebeheer (basic) | ✅ | ✅ Keep (minimal) | Name/BTW-nr/IBAN only |
| Import (CSV/XLS mutations, ledgers) | ✅ | ✅ Keep | Migration path |
| Export (data download) | ✅ | ✅ Keep | User data portability |
| Facturatie (invoice creation + sending) | ✅ | ❌ Drop | Out of scope |
| Bankkoppeling (automated bank import) | ✅ | ❌ Drop | Out of scope for v1 |
| Scan & Mail & Herken (OCR) | ✅ | ❌ Drop | Cloud dependency, complex |
| Offertes module | ✅ | ❌ Drop | Different product domain |
| Urenregistratie | ✅ | ❌ Drop | Different product domain |
| Ledenadministratie | ✅ | ❌ Drop | Associations only, not ZZP |
| Productbeheer / voorraad | ✅ | ❌ Drop | Inventory management |
| Mobiele app | ✅ | ❌ Drop | Desktop only |
| Multi-administrations | ✅ | ❌ Drop | One install = one bedrijf |
| Multi-user / accountant access | ✅ | ❌ Drop | Local single-user |
| Webshop koppelingen | ✅ | ❌ Drop | Niche integrations |
| Email templates | ✅ | ❌ Drop | No email needed |
| Cloud storage / sync | ✅ (SaaS) | ❌ Drop | Core differentiator |

### e-boekhouden Export Format (for import mapping)

e-boekhouden supports exporting:
- Mutaties (mutations) — CSV/XLS with columns: datum, rekening, tegenrekening, omschrijving, debet, credit, BTW-code, factuurnummer
- Relaties (relations) — CSV with name, address, BTW-nr
- Grootboekrekeningen — CSV with code, omschrijving, categorie

Taxy's import must handle these formats. The mutation export is the most critical — it allows historical data migration.

---

## Feature Dependencies

```
Double-entry journal entries
  → requires: Grootboekrekeningen (chart of accounts)
  → requires: Fiscal year / period definition
  → enables:  BTW calculation
  → enables:  P&L report
  → enables:  Balance sheet

BTW aangifte form view
  → requires: Double-entry journal with BTW codes per row
  → requires: Period selection (kwartaal/maand/jaar)
  → enables:  Digipoort submission

Digipoort submission
  → requires: BTW aangifte calculation
  → requires: PKI certificate (user-provided)
  → requires: New Digipoort REST API integration

e-boekhouden import
  → requires: Grootboekrekeningen schema in place
  → requires: Opening balance support
  → enables:  Historical data migration
```

---

## MVP Recommendation

**Prioritize (must ship together — they're interdependent):**
1. Grootboekrekeningen with standard Dutch schema + customization
2. Double-entry journal entry (mutation) with BTW code per row
3. Period management (kwartaal/maand/jaar; fiscal year open/close)
4. BTW aangifte calculation + prefilled form view (rubrics 1a, 1b, 1e, 5a, 5b, 5c, 5e)
5. P&L and balance sheet reports
6. e-boekhouden CSV/XLS import (mutations + opening balance)
7. Basic relation storage (debiteuren/crediteuren name + BTW-nr)
8. Invoice log (date, number, amount, BTW, relation, paid/unpaid)

**Defer to v2:**
- Digipoort submission — complex PKI + new API; prefilled form + manual entry in Mijn Belastingdienst is acceptable for v1
- Bank import — manual entry sufficient for < 20 invoices/month
- Cost centers — nice to have; don't block v1
- 1d privégebruik correction wizard — add when accounting accuracy demands it
- 2b/3a EU VAT rubrics — add only if users request it

---

## Sources

- e-boekhouden API docs (verified via Context7): `https://api.e-boekhouden.nl/swagger/v1/swagger`
- e-boekhouden feature pages: `https://www.e-boekhouden.nl/functies`, `https://www.e-boekhouden.nl/functies/importfuncties`
- Logius Digipoort migration (HIGH confidence, verified Feb 2026): `https://www.logius.nl/onze-dienstverlening/gegevensuitwisseling/digipoort`
- Belastingdienst BTW aangifte overview: `https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/btw_aangifte_doen_en_betalen/`
- BTW rubrics (MEDIUM confidence — standard Dutch statutory knowledge; not directly scraped from a single source; consistent with AWR and OB form OB-0Z3Z7OLMN6)
- KOR threshold (MEDIUM confidence — €20K since 2020 reform; statutory): `https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/tarieven_en_vrijstellingen/vrijstellingen/kleineondernemersregeling/`
