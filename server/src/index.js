import { buildApp } from './app.js';
import { config } from './config.js';
import { getNetworkInfo } from './network.js';

const app = buildApp();

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `\n✖ Porti ${config.port} është tashmë i zënë.\n` +
      `  Ndoshta LIKAsys po funksionon tashmë? Provo: http://127.0.0.1:${config.port}\n` +
      `  Ose ndrysho portin: LIKASYS_PORT=3001 npm start\n`
    );
  } else {
    console.error('✖ Dështoi nisja e serverit:', err);
  }
  process.exit(1);
}

// Log i adresave që mund të përdorin telefonat
const net = getNetworkInfo();
app.log.info(`LIKAsys ${config.version} → http://127.0.0.1:${config.port} (UI + API)`);
if (net.lan) app.log.info(`Lokalisht (Wi-Fi)  → ${net.lan.url}`);
else app.log.warn('Nuk u gjet IP lokale — a është i lidhur rrjeti?');
if (net.tailscale) app.log.info(`Tailscale         → ${net.tailscale.url}`);
else app.log.info('Tailscale: jo aktiv (opsional — shih docs/Server-Architecture.md)');

// Mbyllje e pastër
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    app.log.info(`Duke ndaluar (${signal})…`);
    await app.close();
    process.exit(0);
  });
}
