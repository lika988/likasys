> **VERSIONI KRYESOR tashmë ndërtohet me Electron** te GitHub Actions
> (`.github/workflows/release-windows.yml`) → `LIKAsys-<v>-Setup.exe` te Release
> Assets. Ky skript mbetet si **rrugë alternativë/fallback** (NSIS + Node +
> dritare Edge).

# Ndërtim për Windows (v0.2.1)

Pakoja gjeneron **`LIKAsys-<version>-Setup.exe`** — instalues per-user (pa admin)
qe vendos programin te `%LOCALAPPDATA%\LIKAsys`.

## Pse NSIS + Node (jo Electron)?

Sandbox-i i ndertimit bllokon host-et e shkarkimeve te GitHub Releases
(`release-assets.githubusercontent.com`, `media.githubusercontent.com`), pra
Electron-i nuk mund te merret si binare. Per kete version:

- **Runtime**: `node.exe` (Node.js 24 per Win) nga PyPI (`nodejs-wheel-binaries`)
- **Instalues + launcher**: NSIS (makensis linux nga bundle zyrtar i
  `electron-builder-binaries`, i arkivuar ketu si `nsis-bundle-3.13.tar.gz`)
- **Dritarja**: hapet me Edge/Chrome/Brave ne modalitetin `--app`
  (dritare pa shfletues, si program i vertete)
- Serveri (Fastify + SQLite) niset fshehur ne sfond dhe **vazhdon te punoje**
  edhe pas mbylljes se dritares (si me tray-ne e Electron-it) — keshtu telefoni
  ne LAN/Tailscale mbetet i lidhur.

Konfigurimi i Electron-it (`desktop/`) mbetet i paprekur per ndertimet e ardhshme.

## Ndërtimi

```bash
# 1) UI-ja duhet te jete e ndertuar
npm --prefix client run build

# 2) Instaluesi
bash packaging/windows/build.sh
# -> desktop/release/LIKAsys-0.2.1-Setup.exe
```

Perdorime te nevojshme ne internet vetem per shkarkimin e `node.exe` nga
`files.pythonhosted.org` (heren e pare; ruhet ne `packaging/windows/.cache/`).

## Përditësimi me një klik (në-program)

Serveri kontrollohet te GitHub Releases në çdo hapje të aplikacionit (dhe çdo 6h).
Kur del version i ri: banner amber → `POST /api/system/update/install` → shkarkon
instaluesin (api.github.com, verifikim MZ) → e ekzekuton me `/S` (silent).
Instaluesi ndalon serverin e vjetër (stop-server.ps1), vendos skedarët e rinj dhe
hap vetë LIKAsys.exe të ri (`.onInstSuccess`).

## Struktura

| Skedari | Roli |
|---|---|
| `build.sh` | pipelines: NSIS + node.exe + payload + kompilim |
| `installer.nsi` | instaluesi (shortcuts, registry, uninstaller) |
| `launcher.nsi` | `LIKAsys.exe` — nis serverin, pret health, hap dritaren |
| `payload/start-server.vbs` | nis `node.exe` pa dritare konsolle |
| `payload/stop-server.ps1` | ndal serverin (shortcuts "Ndalo" + uninstall) |
| `nsis-bundle-3.13.tar.gz` | NSIS + plugins (burim zyrtar electron-builder) |

## Në makine Windows

1. Instalo `LIKAsys-0.2.1-Setup.exe` (nese SmartScreen paralajmeron: More info -> Run anyway — eshte i pasiguruar per mungese certificate).
2. Kliko ikonen **LIKAsys** ne desktop.
3. here e pare: krijo llogarine administratore (setup JWT).
4. Per telefonat: lejo firewall-in per node.exe kur pyet Windows-i.
