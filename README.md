# LIKAsys

**Sistem menaxhimi biznesi me server të integruar në PC dhe qasje nga telefoni.**

LIKAsys-i instalohet si program në PC-në tuaj (Windows). Programi nis automatikisht serverin e tij të brendshëm, i cili dëgjon në rrjetin lokal (Wi-Fi) — telefonat dhe tabletët hyjnë direkt nga browser-i, pa instaluar asgjë. Kur jeni jashtë shtëpisë, **Tailscale** e bën të njëjtën gjë nga kudo në botë, pa hapur porte dhe pa IP publike.

> 📄 Specifikimi i plotë: [`docs/LIKAsys-Specification.md`](docs/LIKAsys-Specification.md) · 🏗️ Arkitektura e serverit: [`docs/Server-Architecture.md`](docs/Server-Architecture.md)

## Si funksionon

```
┌─────────────────────────────────────────────────────┐
│  PC — Aplikacioni LIKAsys (Electron)                │
│  ┌───────────────┐   ┌──────────────────────────┐   │
│  │ UI (React)    │◄──│ API Server (i brendshëm)  │   │
│  └───────────────┘   │ bind: 0.0.0.0:3000       │   │
│  ┌───────────────┐   │ SQLite + JWT auth        │   │
│  │ Tray + QR     │   └──────────────────────────┘   │
│  └───────────────┘                                  │
└─────────────────────────────────────────────────────┘
        ▲                                ▲
        │ Wi-Fi lokal (LAN)              │ Tailscale (WireGuard VPN)
   📱 http://192.168.x.x:3000       📱 http://100.x.y.z:3000
```

## Modulet (ndërtim një nga një)

| # | Module | Komponenti | Statusi |
|---|--------|-----------|---------|
| 01 | Klientët | `ClientAddForm` | ✅ Gati |
| 02 | Inventari | `InventoryManager` | ✅ Gati |
| 03 | Ofertat | `OfferBuilder` | ✅ Gati |
| 04 | Faturat · POS | `InvoiceWorkspace` | ✅ Gati |
| 05 | Shërbim & Kthim | `ServiceReturnManager` | ✅ Gati |
| 06 | Stafi | `StaffManager` | ✅ Gati |
| 07 | Shpenzimet | `ExpenseTracker` | ✅ Gati |
| 08 | Kalendari | `CalendarNotifier` | ✅ Gati |
| 09 | Cilësimet | `SystemSettingsPanel` | ✅ Gati |

## Stack-i

- **Server:** Node.js + Fastify + SQLite (better-sqlite3, WAL mode)
- **UI:** React + Vite + Tailwind CSS — responsive për PC dhe telefon
- **Desktop:** Electron — dritare, tray, nisje automatike e serverit
- **Rrjet:** LAN direkte + Tailscale (opsional) për qasje nga jashtë
- **Siguria:** Hyrje me JWT + bcrypt-equivalent (scrypt), asnjë pajisje pa fjalëkalim

## Struktura e repositorit

```
likasys/
├── server/     # API (Fastify) + SQLite + auth (JWT)
├── client/     # UI React (shërbehet nga vetë serveri)
├── desktop/    # Shell Electron (Windows)
└── docs/       # Specifikimi & dokumentimi
```

## Nisja për zhvillim

**Kërkesat:** Node.js ≥ 20 dhe npm.

```bash
# 1. Instalo varazat
npm run install:all

# 2. Nis serverin (terminal 1)
npm run dev:server        # → http://127.0.0.1:3000

# 3. Ndërto UI-në dhe shërbe nga serveri
npm run build && npm start

# 4. Ose UI në dev mode (terminal 2, proxy → :3000)
npm run dev:client        # → http://localhost:5173

# 5. Desktop (Electron)
npm run desktop
```

Hera e parë: hap `http://127.0.0.1:3000` → formulari i setup-it → krijo **administratorin e parë**.

## Qasja nga telefoni

**Në rrjetin lokal (Wi-Fi):**
1. PC-ja dhe telefoni në të njëjtën Wi-Fi
2. Në LIKAsys → **Rrjeti** → skano **QR**-in, ose shkruaj `http://192.168.x.x:3000`
3. Nuk duhet internet fare për përdorim lokal

**Jashtë shtëpisë (Tailscale):**
1. Instalo [Tailscale](https://tailscale.com/download) në PC dhe në telefon
2. Kyçu me të njëjtin llogari në të dy pajisjet
3. Në LIKAsys → **Rrjeti** → kopjo adresën `http://100.x.y.z:3000` dhe hap në telefon
4. Pa port-forwarding, pa IP publik — trafiku enkriptohet me WireGuard

## Siguria

- Hyrje me **JWT + scrypt** — asnjë pajisje nuk hyn pa fjalëkalim
- Serveri dëgjon vetëm në rrjetin tënd (LAN) ose në rrjetin Tailscale privat
- Databazë lokale SQLite: `server/data/likasys.db` — backup = kopje e thjeshtë e skedarit
- Sekreti i JWT-gjenerohet automatikisht në `server/data/jwt-secret` (i ignoruar nga git)

## Ndërtimi i .exe për Windows (Electron)

**Shkarkim i gatshëm:**
[`LIKAsys-0.2.3-Setup.exe`](https://github.com/lika988/likasys/releases/download/v0.2.3/LIKAsys-0.2.3-Setup.exe)
(134 MB) — te faqja [Releases → Assets](https://github.com/lika988/likasys/releases/tag/v0.2.3).

**Program i vërtetë Electron**: dritarja e vetme me ikonën LIKAsys në taskbar
(pa shfletues), tray me statusin e rrjetit, mbyllja e dritares e fshihet në
tray (serveri vazhdon për telefonat), instalues i vërtetë Windows (wizard,
Apps & Features, Uninstall). Të dhënat ruhen te `%APPDATA%\LIKAsys` dhe
migrojnë vetë nga versionet e mëparshme.

**Ndërtimi automatik (CI):** GitHub Actions (`windows-latest`) ndërton
Electron-in dhe e ngarkon te Assets sa herë publikohet një tag `v*` — ose
>manualisht: `gh workflow run "Release Windows installer"`.
Ndërtim lokal (fallback): `npm --prefix client run build && bash packaging/windows/build.sh`.

**Përditësimet e ardhshme (pa prekur asgjë):** publiko versionin e ri në GitHub →
CI-ja e ndërton dhe e ngarkon vetë te Assets → programi e shfaq vetë bannerin
*"🔄 Përditësim i ri — Instalo me një klik"* → kliko → shkarkohet, programi i
vjetër mbyllvetë, instaluesi vendos skedarët e rinj dhe **hap vetë versionin e ri**.

## Statusi i ndërtimit

- ✅ **Faza 1–5:** Server, Auth, UI Shell, Electron, zbulim Tailscale
- ✅ **Moduli 01 — Klientët:** CRUD i plotë, parapamje, print, kërkim/filtra
- ✅ **Moduli 02 — Inventari:** Produkte + Kategori me lidhje të plotë, stats, print, fshirje e mbrojtur
- ✅ **Moduli 03 — Ofertat:** OfferBuilder me zbritje/taksa, modelet, bashkëngjitje, print A4, status flow
- ✅ **Paketimi Windows (Electron) v0.2.3:** `LIKAsys-0.2.3-Setup.exe` nga CI → GitHub Assets — shih "Ndërtimi i .exe për Windows"
- ✅ **Moduli 09 — Cilësimet:** profili i biznesit, parazgjedhjet, togglet e moduleve (sidebar), përdoruesit & rolet, eksporti JSON, historiku i auditimit
- ✅ **Moduli 04 — Faturat · POS:** kërkim produktesh me tastierë, karrocë live, pagesa (cash/kartë/mobil), kmbim automatik, draft/ë/shlyerje, zbritje stoki në pagim, print A4 me të dhënat e biznesit
- ✅ **Moduli 05 — Shërbim & Kthim:** raportet e reparimit me status flow + zbritje pjesësh, kthimet me aprovim dhe rikthim automatik stoki
- ✅ **Moduli 06 — Stafi:** profile, statistika, pagesa (punë/ditë/mujor) me logim automatik te shpenzimet, kartë e printueshme
- ✅ **Moduli 07 — Shpenzimet:** regjistrim me lloje/time, përmbledhje mujore me grafik, logim automatik nga Inventari + Stafi
- ✅ **Moduli 08 — Kalendari:** shfaqje mujore me ngjyra sipas moduleve, ngjarje + përsëritje, **panel njoftimesh** te Kryefaqja
- 🎉 **Të gjitha modulet 01–09 të specifikimit janë ndërtuar (v1.0.0)**
- ✅ **Përditësim me një klik:** kontroll automatik në GitHub çdo hapje → banner → instalim silent + rihapje vetë

### Përmirësimet v1.1.0

- ✅ **Backup automatik ditor + rikthim me një klik** (Cilësimet → Siguria; skedarët te `backups/`)
- ✅ **Mbrojtje hyrjeje:**5 prova /15 min → bllokim + regjistër auditi për çdo ndryshim (admin)
- ✅ **Teste automatike të serverit në CI** (`server/tests/run-tests.mjs`,49 teste — ndalim nëse dështojnë)
- ✅ **Ofertë → Faturë me një klik** (numërimi i faturës sipas formës te Cilësimet)
- ✅ **Kredinotë:** kthim artikujsh nga fatura e paguar → stok + faturë kthimi
- ✅ **Logo + branding në print** (ngarko logon te Cilësimet → Profili i biznesit)
- ✅ **Eksport CSV** (faturat, klientët, produktet, shpenzimet, stafi) + **import CSV** (produkte/klientë me model për shkarkim)
- ✅ **Numërim faturash me format të personalizueshëm** (p.sh. `FAT-mm-yy-####`)
- ✅ **Progres shkarkimi gjatë përditësimit** (shfaq % reale në banner)
- ✅ **Kërkim global Ctrl+K** (klientë, produkte, fatura, oferta)
- ✅ **Email:** fushë email te klienti + buton "📨 Email" te fatura (hap programin e postës me përmbajtjen gati)
- ✅ **QR + portali publik i faturës:** skanim → fatura në telefon pa hyrje (`/p/invoice/:token`)
- ✅ **PWA:** instalim si aplikacion në desktop/telefon + hapje e shpejtë (cache)
- ✅ **Grafik shpenzimesh6 muaj** te Kryefaqja + **njoftime desktop** (aktivizohen me një klik)
- ✅ **Inventarizim (stocktake):** numërim real i stokut për çdo produkt
- ✅ **Rifreskim në kohë reale:** kur përdorues tjerë ndryshojnë të dhënat → njoftim "Rifresko"
- ✅ **Rikthim i sigurt nga backup** (pastrim WAL + kopje paraprake e sigurisë)
- ✅ **Statistika shpenzimesh për grafik** (`last6Months` në API)
