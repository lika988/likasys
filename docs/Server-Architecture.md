# LIKAsys — Arkitektura e Serverit

> Dokumenti teknik i serverit. Specifikimi i moduleve: [`LIKAsys-Specification.md`](./LIKAsys-Specification.md)

## Përmbledhje

PC-ja është *vetë* serveri. Programi LIKAsys (Electron) nis automatikisht serverin e tij të brendshëm (embedded), i cili:

- dëgjon në `0.0.0.0:3000` → arritshëm nga të gjitha pajisjet në Wi-Fi (LAN)
- shërben UI-në (React build) dhe API-në nga e njëjta portë
- ruan të dhënat lokalisht në SQLite — pa internet, pa shërbime cloud
- zbulon automatikisht IP-në lokale dhe IP-në Tailscale (nëse instaluar)

Telefonat nuk instalojnë asgjë: hapin `http://<IP-PC>:3000` në browser (ose skanojnë QR).

```
┌─────────────────────────────────────────────────────┐
│  PC — Aplikacioni LIKAsys (Electron)                │
│  ┌───────────────┐   ┌──────────────────────────┐   │
│  │ UI (React)    │◄──│ API Server (Fastify)      │   │
│  └───────────────┘   │ bind: 0.0.0.0:3000       │   │
│  ┌───────────────┐   │ SQLite (WAL) + JWT       │   │
│  │ Tray + QR     │   └──────────────────────────┘   │
│  └───────────────┘                                  │
└─────────────────────────────────────────────────────┘
         ▲                              ▲
         │ LAN (Wi-Fi)                  │ Tailscale (WireGuard)
   📱 http://192.168.x.x:3000      📱 http://100.x.y.z:3000
```

## Stack-i

| Shtresa | Teknologji | Arsyeja |
|---------|-----------|---------|
| Server | Node.js + Fastify 5 | I integruar në Electron, i shpejtë, një gjuhë me UI-në |
| Databazë | SQLite via better-sqlite3 (WAL) | Zero konfigurim, skedar i vetëm, backup i thjeshtë |
| Auth | JWT (HS256) + scrypt password hash | Standard i sigurt, pa varësi native |
| UI | React 19 + Vite + Tailwind CSS 4 | Responsive — i njëjti UI për PC dhe telefon |
| Desktop | Electron | Program i vetëm në Windows, tray, nisje automatike e serverit |
| Rrjet | Tailscale (opsional) | Qasje nga jashtë pa port-forwarding, enkriptim WireGuard |

## Struktura

```
server/
├── package.json
├── data/                    # runtime (i ignoruar nga git)
│   ├── likasys.db           # databazë
│   ├── likasys.db-wal       # WAL
│   └── jwt-secret           # sekreti i JWT (gjenerohet vetë)
└── src/
    ├── index.js             # nisja: listen + log të adresave
    ├── app.js               # Fastify: rregjistrim rrugësh + static UI
    ├── config.js            # port, host, data dir, client dist
    ├── db.js                # lidhja SQLite + skema (migrations)
    ├── auth.js              # hash/verify fjalëkalimesh, JWT, middleware
    ├── network.js           # zbulim IP lokale & Tailscale
    └── routes/
        ├── auth.js          # /api/auth/*
        └── system.js        # /api/system/*
```

## Endpointat (Faza 1–2)

| Metoda | Rruga | Auth | Përshkrimi |
|--------|-------|------|-----------|
| GET | `/api/system/health` | publike | Statusi i serverit (për tray, preview, shëndet) |
| GET | `/api/system/network` | publike | IP lokale + Tailscale + URL (për QR dhe login hint) |
| GET | `/api/auth/status` | publike | A duhet setup-i i administratorit të parë |
| POST | `/api/auth/setup` | publike (vetëm herën e parë) | Krijo administratorin e parë |
| POST | `/api/auth/login` | publike | Kthën `token` + përdoruesin |
| GET | `/api/auth/me` | Bearer | Përdoruesi autentikuar |
| GET | `/*` (SPA) | — | Shërben UI-në; `/api/*` i panjohur → JSON 404 |

Të dhënat: `/api/clients`, `/api/products`, … shtohen me secilin modul (shih specifikimin).

## Konfigurimi (variabla ambienti)

| Variabla | Defaulti | Përshkrimi |
|----------|----------|-----------|
| `LIKASYS_PORT` | `3000` | Porti i serverit |
| `LIKASYS_HOST` | `0.0.0.0` | Adresa e dëgjimit (lejon LAN) |
| `LIKASYS_DATA_DIR` | `server/data` | Dosja e databazës dhe sekreteve |
| `LIKASYS_CLIENT_DIST` | `client/dist` | Build-i i UI-së që shërbehet |
| `LOG_LEVEL` | `info` | Niveli i logimit të Fastify |

## Rrjeti

### 1. Lokalisht (LAN) — pa konfigurim

- PC-ja dhe telefonat në të njëjtën Wi-Fi
- `getLanIp()` zgjidh interfac-in e parë jo-virtual ( përjashton docker/veth/br-/tailscale/100.x )
- Adresa + QR shfaqen te **Rrjeti** në UI dhe në tray-in e Electron

### 2. Tailscale — qasje nga jashtë (opsional)

1. Instalo [Tailscale](https://tailscale.com/download) në PC dhe telefon
2. Kyçu me të njëjtin llogari në të dy
3. Serveri zbulon IP `100.64.0.0/10` (range-i CGNAT i Tailscale) automatikisht — përmes interfac-it ose CLI (`tailscale ip -4`)
4. Telefoni hap `http://100.x.y.z:3000` nga kudo

Pa Tailscale: gjithçka funksionon normalisht në LAN. Pa internet: gjithçka funksionon lokalshëm.

## Siguria

- **Login i detyrueshëm** — edhe në LAN (JWT 7 ditë, ruhet në localStorage të klientit)
- **scrypt** për fjalëkalimet (salt 16 bajtë, timing-safe compare)
- **Sekreti JWT** gjenerohet rasti i parë në `server/data/jwt-secret` (mode 600, i ignoruar nga git)
- **CORS** reflekton origjinën (për dev mode Vite); në prodhim UI dhe API janë same-origin
- Tailscale = rrjet privat i enkriptuar; asnjë port i hapur në router

## Fazat e ndërtimit

| Faza | Përmbajtja | Statusi |
|------|-----------|---------|
| 1 | Server bazë + SQLite + struktura | ✅ |
| 2 | Auth (setup/login/JWT) | ✅ |
| 3 | UI shell (React, login, dashboard, module, rrjet) | ✅ |
| 4 | Shell Electron (dritare, tray, nisje automatike) | ✅ |
| 5 | Integrimi Tailscale (zbulim + QR) | ✅ |
| 6+ | Modulet 01–09 të specifikimit | ⬜ Një nga një |

## Testimi i shpejtë

```bash
npm --prefix server install
npm --prefix server start
curl http://127.0.0.1:3000/api/system/health
curl http://127.0.0.1:3000/api/system/network
```
