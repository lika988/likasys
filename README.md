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
| 04 | Faturat · POS | `InvoiceWorkspace` | ⬜ Së shpejti |
| 05 | Shërbim & Kthim | `ServiceReturnManager` | ⬜ Së shpejti |
| 06 | Stafi | `StaffManager` | ⬜ Së shpejti |
| 07 | Shpenzimet | `ExpenseTracker` | ⬜ Së shpejti |
| 08 | Kalendari | `CalendarNotifier` | ⬜ Së shpejti |
| 09 | Cilësimet | `SystemSettingsPanel` | ⬜ Së shpejti |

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

## Ndërtimi i .exe për Windows

```bash
npm --prefix client run build      # UI-ja duhet të jetë e ndërtuar
bash packaging/windows/build.sh
# -> desktop/release/LIKAsys-0.2.1-Setup.exe
```

**Shkarkim i gatshëm (pa ndërtuar):**
[`LIKAsys-0.2.1-Setup.exe`](https://github.com/lika988/likasys/releases/download/v0.2.1/LIKAsys-0.2.1-Setup.exe)
— shkarkim direkt nga faqja [Releases → Assets](https://github.com/lika988/likasys/releases/tag/v0.2.1).

Instaluesi (NSIS, per-user pa admin) vendos programin te `%LOCALAPPDATA%\LIKAsys`,
krijon shortcuts në desktop dhe Start Menu, nis serverin në sfond pa dritare
konsolle dhe hap dritaren me Edge/Chrome/Brave në modalitetin `--app`
(dritare e pastër pa shfletues). Serveri vazhdon të punojë edhe pas mbylljes
së dritares — telefonat në LAN/Tailscale mbeten të lidhur. Detajet teknike:
`packaging/windows/README.md`.

**Përditësimet e ardhshme (pa prekur asgjë):** publiko versionin e ri në GitHub →
programi e shfaq vetë bannerin *"🔄 Përditësim i ri — Instalo me një klik"* →
kliko → shkarkohet instaluesi, instaluesi ndalon serverin e vjetër, vendos skedarët
e rinj dhe hap vetë programin e ri. Asnjë hap tjetër.

> **Shënim:** ndërtimi përdor Node.js24 (PyPI) + NSIS në vend të Electron-it,
> sepse sandbox-i i ndërtimit bllokon shkarkimet e GitHub Releases ku strehohet
> Electron-i. Konfigurimi i Electron-it (`desktop/`) mbetet i gatshëm për
> ndërtimet e ardhshme.

## Statusi i ndërtimit

- ✅ **Faza 1–5:** Server, Auth, UI Shell, Electron, zbulim Tailscale
- ✅ **Moduli 01 — Klientët:** CRUD i plotë, parapamje, print, kërkim/filtra
- ✅ **Moduli 02 — Inventari:** Produkte + Kategori me lidhje të plotë, stats, print, fshirje e mbrojtur
- ✅ **Moduli 03 — Ofertat:** OfferBuilder me zbritje/taksa, modelet, bashkëngjitje, print A4, status flow
- ✅ **Paketimi Windows v0.2.1:** `LIKAsys-0.2.1-Setup.exe` (NSIS + Node.js24 + dritare `--app`) — shih "Ndërtimi i .exe për Windows"
- ⬜ **Modulet 04–09:** ndërtim një nga një (shih specifikimin)
- ✅ **Përditësim me një klik:** kontroll automatik në GitHub çdo hapje → banner → instalim silent + rihapje vetë
- 🔄 **Në plan:** rikthim i shell-it Electron kur të mundet (sandbox-i bllokon shkarkimet e tij)
