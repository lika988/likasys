# LIKAsys — Full System Specification

> Master specification for the LIKAsys platform.
> Modules will be built **one by one**, in the order below.
> Status legend: `⬜ Not started` · `🔨 In progress` · `✅ Done`

---

## Build Order & Status

| # | Module | Component | Status |
|---|--------|-----------|--------|
| 01 | Client | `ClientAddForm` | ✅ Done |
| 02 | Inventory | `InventoryManager` (`ProductManager` + `CategoryManager`) | ✅ Done |
| 03 | Offer | `OfferBuilder` | ✅ Done |
| 04 | Invoices | `InvoiceWorkspace` | ✅ Done (v0.4.0) |
| 05 | Service & Return | `ServiceReturnManager` | ✅ Done (v1.0.0) |
| 06 | Staff | `StaffManager` | ✅ Done (v1.0.0) |
| 07 | Expenses | `ExpenseTracker` | ✅ Done (v1.0.0) |
| 08 | Calendar | `CalendarNotifier` | ✅ Done (v1.0.0) |
| 09 | Settings | `SystemSettingsPanel` | ✅ Done (v0.3.0) |

**Windows packaging (Electron):** ✅ `LIKAsys-<version>-Setup.exe` (≈134 MB) — real Electron desktop shell (own window/tray icon, close-to-tray, legacy data migration) built by GitHub Actions on `windows-latest` and uploaded to Release Assets (workflow `release-windows.yml`); electron-builder NSIS per-user installer. In-app one-click auto-update (`GET/POST /api/system/update/*`) downloads the new Setup.exe, runs `/S`, old app quits itself, installer relaunches the new version. Fallback local build: `packaging/windows/build.sh` (NSIS+Node+Edge window, legacy).

---

## 01. Client

**Component name:** `ClientAddForm`

**Purpose:** Add a new client with full contact, business, and system-linked data.

### Fields

| Field | Requirement |
|-------|-------------|
| Name | Required |
| Phone Number | Required, with **+ Add another number** button |
| Quick Contact Buttons | Toggle: WhatsApp, Viber, Phone, Email |
| Address | Optional |
| Location | Optional |
| Business Name | Optional |
| Note | Optional |
| Client Type | Dropdown: Individual / Business / VIP / Other |
| Tags | Add custom tags |
| Created Date | Auto-generated |
| Assigned Staff | Optional |
| Status | Toggle: Active / Inactive |

### Actions

- **Save Client** – Primary
- **Cancel** – Secondary
- **Preview** – View all entered data before saving
- **Delete** – Remove client record
- **Print** – Print client profile including system-linked data (e.g. purchases, history)

---

## 02. Inventory

**Module:** Products + Categories
**Component name:** `InventoryManager`

**Purpose:** Manage products and categories in one module, with separate buttons for each and full linkage between them.

### Section: Product Management

**Component name:** `ProductManager`

#### Fields

| Field | Requirement |
|-------|-------------|
| Product Name | Required |
| Model | Optional |
| Serial Number | Optional |
| Description | Optional |
| Category | Required dropdown (linked to `CategoryManager`) |
| Stock Quantity | Required |
| Purchase Price | Required |
| Selling Price | Required |
| Supplier | Optional |
| SKU | Optional |
| Barcode | Optional |
| Warranty Period | Optional |
| Date Added | Auto-generated |
| Tags | Optional |
| Status | Toggle: Active / Inactive |

#### Actions

- Add Product
- Edit Product
- Delete Product
- Preview Product
- **Print Product** – Includes linked data (e.g. sales, movement)

### Section: Category Management

**Component name:** `CategoryManager`

#### Fields

| Field | Requirement |
|-------|-------------|
| Category Name | Required |
| Description | Optional |
| Status | Active / Inactive |

#### Actions

- Add Category
- Edit Category
- Delete Category

#### Behavior

- Categories are instantly available in the Product dropdown
- Prevent deletion if category is in use

### Layout & Integration

- `InventoryManager` contains two buttons:
  - **Manage Products** → opens `ProductManager`
  - **Manage Categories** → opens `CategoryManager`
- Both components share the same module and data context
- Changes in `CategoryManager` reflect immediately in `ProductManager`

---

## 03. Offer

**Component name:** `OfferBuilder`

**Purpose:** Create, manage, and send product offers to clients with pricing, quantity, and linked inventory data.

### Section: Offer Details

| Field | Requirement |
|-------|-------------|
| Client | Dropdown or search (linked to Client Module) |
| Offer Date | Auto-generated or selectable |
| Offer Number | Auto-generated (e.g. `OFR-0001`) |
| Valid Until | Optional expiry date |
| Note | Optional message or terms |
| Offer Status | Dropdown: Draft / Sent / Accepted / Rejected |

### Section: Product List (per product row)

| Field | Requirement |
|-------|-------------|
| Product | Dropdown (linked to Inventory Module) |
| Model | Auto-filled from inventory |
| Description | Auto-filled or editable |
| Quantity | Required |
| Unit Price | Editable (default from inventory) |
| Total | Auto-calculated |

**Actions:** `+ Add Product`, Remove Product

### Section: Summary

| Field | Requirement |
|-------|-------------|
| Subtotal | Auto-calculated |
| Discount | Optional (% or fixed) |
| Tax | Optional (%) |
| Total Offer Value | Auto-calculated |

### Actions

- Save Offer
- Edit Offer
- Delete Offer
- Preview Offer
- **Print Offer** – Includes full client and product details
- **Send Offer** – Email or export option
- **Convert to Invoice** – One-click conversion to Invoice Module
- **Attach Files** – Upload PDFs or images
- **Use Template** – Apply saved offer layout

> 🔔 Print logic is scaffolded to include full offer-linked data.

### Behavior

- All fields optional except **Client**, **Product**, **Quantity**, **Unit Price**
- Responsive layout
- Linked to Inventory and Client modules
- Offer status updates automatically based on actions (e.g. Sent → Accepted)

---

## 04. Invoices

**Component name:** `InvoiceWorkspace`

**Purpose:** A full-screen, POS-style invoice builder that supports fast checkout, smart product search, live stock, installment plans, and QR-linked client access — all while generating professional invoices.

### POS-Like Enhancements (Built into Invoice Flow)

#### Smart Product Entry

- **Search-as-you-type:** Type product name, model, or barcode to instantly filter inventory
- **Keyboard-first UX:** Navigate with arrows, Enter to select, Tab to jump fields
- **Barcode-ready:** Scan barcode to auto-fill product row
- **Live Stock Display:** Show current stock next to each product
- **Auto-fill Price:** Pull default selling price from inventory, but allow override

#### Live Cart Behavior

- Products appear instantly in a live cart table
- Totals update in real time
- Optional sound or visual feedback when product is added (beep or flash)

#### Fast Actions

- **New Invoice** – Clears screen instantly
- **Hold Invoice** – Save as draft for later
- **Resume Invoice** – Load held invoice
- **Quick Pay** – Jump to payment section
- **Print & Done** – One-click finalize + print

### Payment Section (POS Style)

| Field | Requirement |
|-------|-------------|
| Payment Method | Dropdown: Cash / Card / Mobile / Split |
| Amount Paid | Input |
| Change Due | Auto-calculated |
| Mark as Paid | Button to finalize |

**Optional:**

- Auto-convert to Receipt after full payment
- Auto-deduct stock from inventory

### Installment Plan (Optional)

- Can be triggered from **Quick Pay** if client chooses to pay in parts
- First payment recorded immediately
- Remaining payments tracked in `InstallmentTracker`

### QR Code & Client Portal

- QR generated instantly after invoice is finalized
- Client can scan it at checkout to:
  - View invoice
  - Track installments
  - Download PDF
  - Confirm payment
  - Contact support

### Signature & Print

- **Created By** and **Client Signature** lines
- Digital signature optional
- Print Invoice auto-formats for A4 or POS thermal printer (configurable)
- QR code embedded in printout

### POS-Style Flow Summary

1. Search or scan product
2. Add to cart
3. Client auto-filled or selected
4. Quick Pay or Installment
5. Print + QR + Signature
6. Stock auto-updated

---

## 05. Service & Return

**Component name:** `ServiceReturnManager`

**Purpose:** Manage product returns and service repairs with automatic inventory updates, smart diagnostics, and professional reporting.

### Section: Return Products

| Field | Requirement |
|-------|-------------|
| Client | Linked to Client Module |
| Return Date | Auto-filled |
| Invoice Reference | Optional (linked to Invoice Module) |
| Product | Smart search (linked to Inventory) |
| Model, Serial Number | Auto-filled |
| Reason for Return | Dropdown: Defective / Wrong Item / Warranty / Other |
| Condition | Dropdown: New / Used / Damaged |
| Restock to Inventory | Toggle (default: ON) |
| Restock Location | Dropdown: Main / Repair / Scrap / Other |
| Return Status | Dropdown: Pending / Approved / Rejected / Completed |
| Note | Optional |

**Actions:**

- **Process Return** – Auto-updates inventory if toggle is ON
- **Print Return Slip** – Includes client, product, and restock info
- **Send Confirmation** – Email or QR portal access

### Section: Service Repair Report

| Field | Requirement |
|-------|-------------|
| Client | Linked to Client Module |
| Device/Product | Smart search (linked to Inventory) |
| Model, Serial Number | Auto-filled |
| Received Date | Auto-filled |
| Assigned Technician | Dropdown |
| Problem Description | Text field |
| Diagnostics | Multi-line notes or checklist |
| Parts Used | Linked to Inventory (auto-deduct stock) |
| Repair Status | Dropdown: Received / Diagnosed / In Progress / Repaired / Delivered |
| Repair Cost | Manual or auto-calculated |
| Warranty Applied | Toggle |
| Delivery Date | Optional |
| Client Signature | Optional digital sign field |
| QR Code | Links to service report portal |

**Actions:**

- Save Report
- Print Report
- Send to Client
- **Convert to Invoice** – For paid repairs
- Export PDF

### Smart Features

- **Auto-restock logic** – Returned items go directly to selected inventory location
- **Warranty check** – Auto-flag if product is within warranty period
- **Parts tracking** – Deduct used parts from inventory, link to repair report
- **QR-linked portal** – Client can scan QR to view service status, return confirmation, or download report
- **Technician dashboard** – Filter repairs by status, technician, or urgency
- **Return analytics** – Track most returned products, reasons, and resolution time
- **Service history** – View full repair history per client or product

### Expansion Features (Built-In)

- **Return Authorization** – Require approval before restocking
- **Repair SLA** – Set service-level targets (e.g. 48h turnaround)
- **Client Feedback** – Optional rating or comment after service
- **Service Tags** – Categorize repairs by type (e.g. screen, battery, software)
- **Photo Upload** – Attach before/after images to report
- **Technician Notes** – Private field for internal comments
- **Auto-notify client** – When status changes (e.g. "Your device is ready")

---

## 06. Staff

**Component name:** `StaffManager`

**Purpose:** Create and manage staff profiles, track their jobs and payments, and generate printable reports for accountability and payroll.

### Section: Add Staff

| Field | Requirement |
|-------|-------------|
| Full Name | Required |
| Phone Number | Required |
| Location | Optional (City, Region, GPS) |
| Role | Dropdown: Technician / Installer / Driver / Supervisor / Other |
| Status | Active / Inactive |
| Note | Optional |

**Actions:** Create Staff · Edit Staff · Delete Staff · **Print Staff Card** (contact + role) · **Assign to Job** (opens `JobServiceManager` with staff pre-selected)

### Section: Staff Job History

| Field | Requirement |
|-------|-------------|
| Job Title | Linked from `JobServiceManager` |
| Client | Linked from Client Module |
| Job Date | Auto-filled |
| Job Type | Installation / Repair / Maintenance / Other |
| Linked Invoice | Optional |
| Products Used | Auto-linked |
| Job Status | Completed / In Progress / Cancelled |
| Staff Role | From assignment |
| Staff Notes | Optional |

**Actions:** View Job Details · **Print Job History** · Filter by Date Range · **Export Job Report** (PDF/CSV)

### Section: Staff Payment Tracker

| Field | Requirement |
|-------|-------------|
| Payment Type | Per Job / Per Day / Monthly |
| Amount | Manual or auto-calculated |
| Payment Date | Required |
| Payment Status | Paid / Unpaid / Pending |
| Linked Job | Auto-filled |
| Notes | Optional |
| Receipt Attached | Optional file upload |

**Actions:** Add Payment · Mark as Paid · View Payment History · **Print Payment Summary** · **Export Payroll Report** (PDF/CSV)

### Section: Staff Expense Tracker

| Field | Requirement |
|-------|-------------|
| Expense Type | Fuel / Food / Tools / Transport / Other |
| Amount | Required |
| Paid By | Company / Staff / Client |
| Linked Job | Optional |
| Expense Date | Auto-filled |
| Receipt Attached | Optional |
| Notes | Optional |

**Actions:** Add Expense · View Expense Summary · **Print Expense Report** · **Export Expense Breakdown**

### Section: Staff Dashboard (Widgets)

- Total Jobs Completed
- Total Earnings
- Pending Payments
- Monthly Breakdown
- Expense Summary
- Top Clients Served
- **QR Code** – Optional for staff profile or job access

### Smart Features

- Auto-link jobs and payments from `JobServiceManager`
- Filter by month, job type, or client
- Print-ready reports for payroll, job history, and expenses
- **Quick Add Staff** from Invoice or Job modules
- **Staff QR Code** – Scan to view profile, job history, or contact
- **Digital Signature** – Optional for job sheets or payment receipts

---

## 07. Expenses

**Component name:** `ExpenseTracker`

**Purpose:** Track all business expenses across modules (Inventory, Staff, Service, Jobs, Returns), with manual entry, smart categorization, and full reporting.

### Section: Expense Entry (Manual + Auto-Linked)

| Field | Requirement |
|-------|-------------|
| Expense Type | Dropdown: Inventory Purchase · Staff Payment · Job Expense · Service Repair · Return Handling · Fuel / Transport · Food / Hospitality · Tools / Equipment · Marketing / Ads · Rent / Utilities · Software / Hosting · Office Supplies · Legal / Accounting · Other |
| Amount | Required |
| Paid By | Dropdown: Company / Staff / Client |
| Linked Module | Auto-filled: Inventory / Job / Staff / Service / Return / Invoice |
| Linked Record | Auto-filled (e.g. Invoice #, Job #, Staff Name) |
| Payment Method | Cash / Card / Bank / Mobile / Other |
| Receipt Attached | Optional file upload |
| Expense Date | Auto-filled |
| Notes | Optional |

**Actions:** Add Expense · Edit Expense · Delete Expense · **Print Expense Entry** · **Export Expense Record**

### Section: Expense Dashboard (Widgets)

- Total Expenses This Month
- Top Expense Categories – Pie chart
- Linked Expenses – Filter by module
- Unlinked Expenses – Manual entries
- Pending Receipts – Expenses missing proof
- Staff Expenses – Filter by person
- Job Expenses – Filter by job
- Inventory Purchases – Auto-logged from `InventoryManager`
- Expense Trends – Line chart over time

### Section: Expense Reports

**Filters:** Date Range · Module · Staff · Expense Type · Payment Method · Client (if reimbursable)

**Actions:** Generate Summary Report · Generate Detailed Report · Export PDF/CSV · Print Report · **Send to Accountant** (optional email)

### Smart Features

- ✅ **Auto-log inventory purchases:** Every product added in `InventoryManager` with a purchase price is logged as an expense
- ✅ **Auto-log staff payments:** From `StaffManager` and `JobServiceManager`
- ✅ **Auto-log job expenses:** Fuel, food, tools linked to `JobServiceManager`
- ✅ **Auto-link service repair costs:** Parts used and technician fees
- ✅ **Auto-link returns:** Handling fees or restocking costs
- ✅ **Expense tagging:** Custom tags for filtering (e.g. "urgent", "client-paid")
- ✅ **Receipt OCR (optional):** Extract amount and vendor from uploaded receipts
- ✅ **Recurring expenses:** Mark rent, hosting, or subscriptions as monthly
- ✅ **Expense approval flow:** Optional toggle for manager review
- ✅ **Reimbursable flag:** Mark expenses to be billed to client
- ✅ **Expense alerts:** Notify when category exceeds budget
- ✅ **Staff expense limits:** Daily or job-based caps
- ✅ **QR-linked expense sheet:** Scan to view job-linked expenses

---

## 08. Calendar

**Component name:** `CalendarNotifier`

**Purpose:** Centralize all deadlines, payments, jobs, and service events across LIKAsys with smart alerts, auto-sync, and a live notification panel.

### Section: Smart Calendar View

**Features:**

- Monthly / Weekly / Daily toggle
- Color-coded events by module:
  - 🔵 Invoice Due
  - 🟢 Job Scheduled
  - 🟠 Staff Payment
  - 🔴 Service Delivery
  - 🟣 Expense Review
  - ⚪ Manual Reminder

**Event Cards:**

| Field | Requirement |
|-------|-------------|
| Title | Auto-filled or manual |
| Linked Module | Invoice / Job / Staff / Service / Expense / Return |
| Linked Record | e.g. `INV-11-05-25-001` |
| Client | Auto-filled if applicable |
| Assigned Staff | Optional |
| Location | Optional |
| Start Date & Time / End Date & Time | — |
| Status | Scheduled / Completed / Cancelled |
| Notes | Optional |

**Actions:** Create Manual Event · Edit Event · Delete Event · **Print Calendar** · **Export Calendar** · Filter by Module / Staff / Client

### Section: Smart Notifications (Auto-generated alerts)

**Invoice Module**

- "Client X must pay INV-11-05-25-001 in 2 days"
- "Invoice INV-11-05-25-001 is overdue"
- "Invoice INV-11-05-25-001 is in process to pay"

**Job Module**

- "Job #J-2025-003 starts in 1 hour"
- "Technician A has 2 jobs today"

**Staff Module**

- "Staff B's payment is pending for Job #J-2025-002"

**Service Module**

- "Repair for Client Y is due for delivery"

**Return Module**

- "Return #R-2025-004 needs approval"

**Expenses Module**

- "Rent payment due tomorrow"
- "Hosting expense exceeds budget"
- "Food expense added for Job #J-2025-005"

**Manual Notifications**

- **Create Reminder** – Title, Date, Time, Notes
- **Repeat** – Daily / Weekly / Monthly / Custom
- **Notify By** – App / Email / SMS / QR Portal
- **Assigned To** – Staff / Client / Admin

**Actions:** Mark as Done · Snooze · Reschedule · View Notification History

### Section: Live Notification Panel (Bottom Dock)

Always visible at bottom of dashboard.

**Smart Cards (examples):**

- 🔔 "Client Arben must pay INV-11-05-25-001 (Due in 2 days)"
- 🔔 "You need to pay Rent (€250) tomorrow"
- 🔔 "Staff Luan's payment for Job #J-2025-004 is pending"
- 🔔 "Invoice INV-11-05-25-002 is marked 'In Process to Pay'"
- 🔔 "Return #R-2025-006 is awaiting approval"
- 🔔 "Hosting bill exceeded budget by €30"

**Actions:** Click to View · Mark as Done · Remind Me Later · Send Reminder · **Print Alert Summary**

### Smart Features

- ✅ Auto-sync from all modules — no manual duplication
- ✅ **Invoice countdown alerts** – 7 days, 2 days, 1 day, overdue
- ✅ **"In Process to Pay" tracking** – shows in panel until marked paid
- ✅ **Job reminders** – notify staff 1 hour before
- ✅ **Staff payment alerts** – per job, day, or month
- ✅ **Service delivery countdown** – notify client and technician
- ✅ **Expense budget triggers** – alert when category exceeds threshold
- ✅ **Recurring events** – rent, hosting, subscriptions
- ✅ **Manual override** – add custom events or reminders
- ✅ **QR-linked calendar** – scan to view job or invoice schedule
- ✅ **Client portal sync** – show upcoming appointments or payments
- ✅ **Staff dashboard sync** – show assigned jobs and payment status
- ✅ **Export to Google Calendar / Outlook** (optional integration)

---

## 09. Settings

**Component name:** `SystemSettingsPanel`

**Purpose:** Centralize all configuration options for LIKAsys, including business info, user roles, module toggles, automation rules, branding, and integrations.

### Section: Business Profile

| Field | Requirement |
|-------|-------------|
| Business Name | — |
| Logo Upload | — |
| Legal Entity Type | Sole Proprietor / LLC / Corporation / Other |
| Tax ID / VAT Number | — |
| Business Address | — |
| Phone / Email | — |
| Website | — |
| Currency | EUR / USD / Custom |
| Timezone | Auto-detect or manual |

**Actions:** Update Profile · **Print Business Info** · **Export for Legal Use**

### Section: User Roles & Permissions

| Field | Requirement |
|-------|-------------|
| Create Role | e.g. Admin, Technician, Accountant |
| Assign Permissions | Per module: View / Create / Edit / Delete / Export |
| Assign Users | Link staff to roles |
| Audit Logs | Track changes by user |
| Login Access | Enable/disable per user |
| Two-Factor Auth | Optional toggle |

**Actions:** Add Role · Edit Role · **View Role Matrix** · **Export Role Report**

### Section: Module Toggles & Defaults

| Field | Requirement |
|-------|-------------|
| Enable/Disable Modules | Invoice / POS / Service / Returns / Jobs / Expenses / Calendar |
| Default Invoice Format | `INV-mm-dd-yy-###` |
| Default Currency | — |
| Default Tax Rate | — |
| Default Payment Terms | e.g. Net 7 / Net 30 |
| Default QR Behavior | Online / Offline / Expiry |
| Default Installment Plan | Monthly / Custom |

**Actions:** Save Defaults · Reset to Factory · **Export Settings Snapshot**

### Section: Branding & UI Customization

| Field | Requirement |
|-------|-------------|
| Primary Color | — |
| Accent Color | — |
| Font Style | Sans / Serif / Custom |
| Logo Position | Top Left / Center / Footer |
| Invoice Header Style | Minimal / Detailed / Custom |
| Print Layout | A4 / POS Thermal / Custom |

**Actions:** Preview Branding · Apply Theme · **Export Branded Invoice**

### Section: Automation & Smart Rules

| Field | Requirement |
|-------|-------------|
| Invoice Alerts | Notify X days before due |
| Job Reminders | Notify staff 1 hour before |
| Staff Payment Alerts | Weekly / Monthly |
| Expense Budget Alerts | Per category |
| Auto-Restock Returns | Toggle |
| Auto-Generate QR | On invoice creation |
| Auto-Link Invoice to Job | Toggle |
| Recurring Expenses | Rent / Hosting / Subscriptions |

**Actions:** Add Rule · Edit Rule · **View Rule Log** · **Export Automation Map**

### Section: Integrations

| Field | Requirement |
|-------|-------------|
| Accounting Software | Optional API key |
| SMS Gateway | For client/staff alerts |
| Email Server | SMTP settings |
| Cloud Backup | TrueNAS / Google Drive / OneDrive |
| Calendar Sync | Google / Outlook |
| QR Portal Branding | Custom domain / logo |

**Actions:** Connect Service · **Test Connection** · **Export Integration Settings**

### Smart Features

- ✅ Auto-sync settings across modules
- ✅ **Role-based visibility** – Only show relevant settings per user
- ✅ **Audit trail** – Every change logged with timestamp and user
- ✅ **Exportable snapshots** – For legal, backup, or migration
- ✅ **Mobile-friendly layout** – For quick edits on the go
- ✅ **QR-linked settings portal** – Scan to view or update config
- ✅ **Version control** – Track changes over time
- ✅ **System health monitor** – Optional uptime and sync status

---

## 10. Përmirësimet v1.1.0 (të gjitha të dorëzuara)

| # | Përmirësim | Statusi |
|---|---|---|
| 1 | Backup automatik ditor + rikthim me një klik (me kopje sigurie para rikthimit) | ✅ Done (v1.1.0) |
| 2 | Mbrojtje hyrjeje (rate-limit5/15min) + regjistër auditi për çdo ndryshim | ✅ Done (v1.1.0) |
| 3 | Teste automatike të serverit në CI (49 teste, ndalin ndërtimin nëse dështojnë) | ✅ Done (v1.1.0) |
| 4 | Ofertë → Faturë me një klik (kursor i vetëm, pa humbur të dhëna) | ✅ Done (v1.1.0) |
| 5 | Kredinotë: kthim artikujsh nga fatura e paguar → stok + faturë kthimi | ✅ Done (v1.1.0) |
| 6 | Logo + branding në printimet e faturave dhe ofertave | ✅ Done (v1.1.0) |
| 7 | Eksport CSV (faturat, klientët, produktet, shpenzimet, stafi) | ✅ Done (v1.1.0) |
| 8 | Numërim faturash me format të personalizueshëm (defaults.invoiceFormat) | ✅ Done (v1.1.0) |
| 9 | Progres i shkarkimit gjatë përditësimit me një klik (% reale) | ✅ Done (v1.1.0) |
| 10 | Kërkim global me tastierë Ctrl+K | ✅ Done (v1.1.0) |
| 11 | Email: fushë te klienti + dërgim i faturës përmes programit të postës | ✅ Done (v1.1.0) |
| 12 | QR + portali publik i faturës (pa hyrje, /p/invoice/:token) | ✅ Done (v1.1.0) |
| 13 | PWA (manifest + service worker + regjistrim) | ✅ Done (v1.1.0) |
| 14 | Grafik i shpenzimeve6 muajt e fundit te Kryefaqja | ✅ Done (v1.1.0) |
| 15 | Njoftime desktop (Notification API) për njoftimet e reja | ✅ Done (v1.1.0) |
| 16 | Inventarizim (stocktake): numërim real i stokut | ✅ Done (v1.1.0) |
| 17 | Import CSV i produkteve dhe klientëve (me model për shkarkim) | ✅ Done (v1.1.0) |
| 18 | Rifreskim në kohë reale (dataVersion → njoftim "Rifresko") | ✅ Done (v1.1.0) |

## Cross-Module Notes

- **Client** (01) is referenced by: Offer, Invoices, Service & Return, Staff, Calendar.
- **Inventory** (02) is referenced by: Offer, Invoices (POS), Service & Return (restock/parts), Expenses (auto-purchase log).
- **Invoices** (04) can be generated from: Offer (Convert to Invoice), Service & Return (Convert to Invoice).
- **Expenses** (07) auto-receives entries from: Inventory, Staff, Service, Returns, Jobs.
- **Calendar** (08) auto-receives events from: Invoices, Jobs, Staff, Service, Returns, Expenses.
- **Settings** (09) controls module toggles, defaults, branding, and automation rules for all modules.
