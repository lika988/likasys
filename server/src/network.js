import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { config } from './config.js';

/** Interfaca virtuale / VPN që nuk duhet të merren si "IP lokale". */
const VIRTUAL_IFACE = /^(docker|veth|br-|virbr|vmnet|vboxnet|tailscale|tun|tap|wg|vethernet|hyper-v)/i;

function isIPv4(entry) {
  return entry.family === 'IPv4' || entry.family === 4;
}

/** Tailscale jeton në range-in CGNAT 100.64.0.0/10. */
function isTailscaleAddr(addr) {
  const [a, b] = addr.split('.').map(Number);
  return a === 100 && b >= 64 && b <= 127;
}

/** Të gjitha interfac-et IPv4 (emri, adresa, a është virtual). */
export function listInterfaces() {
  const out = [];
  const ifaces = os.networkInterfaces();
  for (const [name, entries] of Object.entries(ifaces)) {
    for (const entry of entries || []) {
      if (!isIPv4(entry)) continue;
      out.push({
        name,
        address: entry.address,
        internal: entry.internal,
        virtual: VIRTUAL_IFACE.test(name) || isTailscaleAddr(entry.address),
        tailscale: isTailscaleAddr(entry.address),
      });
    }
  }
  return out;
}

/** IP-ja lokale (Wi-Fi/Ethernet) për qasje nga telefoni në LAN. */
export function getLanIp() {
  const ifaces = listInterfaces().filter((i) => !i.internal);
  const isApipa = (addr) => addr.startsWith('169.254.'); // pa DHCP — alternativa e fundit
  // Prioriteti: fizike reale → fizike APIPA → virtuale
  return (
    ifaces.find((i) => !i.virtual && !isApipa(i.address))?.address ||
    ifaces.find((i) => !i.virtual)?.address ||
    ifaces.find((i) => !isApipa(i.address))?.address ||
    ifaces[0]?.address ||
    null
  );
}

/** IP-ja Tailscale (100.x) — përmes interfac-it ose CLI, nëse instaluar. */
export function getTailscaleIp() {
  const fromIface = listInterfaces().find((i) => !i.internal && i.tailscale);
  if (fromIface) return fromIface.address;

  try {
    const out = execFileSync('tailscale', ['ip', '-4'], {
      timeout: 2000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const first = out.trim().split(/\r?\n/)[0];
    if (first && isTailscaleAddr(first)) return first;
  } catch { /* tailscale jo i instaluar / jo në PATH */ }

  return null;
}

/** Info e plotë e rrjetit — përdoret nga /api/system/network, tray dhe faqja Rrjeti. */
export function getNetworkInfo() {
  const lanIp = getLanIp();
  const tailscaleIp = getTailscaleIp();
  const port = config.port;
  const withUrl = (ip) => (ip ? { ip, url: `http://${ip}:${port}` } : null);

  return {
    port,
    hostname: os.hostname(),
    lan: withUrl(lanIp),
    tailscale: withUrl(tailscaleIp),
    interfaces: listInterfaces().map(({ name, address, internal, tailscale }) => ({
      name, address, internal, tailscale,
    })),
    updatedAt: new Date().toISOString(),
  };
}
