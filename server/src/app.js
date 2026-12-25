import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { config } from './config.js';
import { state } from './db.js';
import authRoutes from './routes/auth.js';
import systemRoutes from './routes/system.js';
import settingsRoutes from './routes/settings.js';
import clientRoutes from './routes/clients.js';
import categoryRoutes from './routes/categories.js';
import productRoutes from './routes/products.js';
import offerRoutes from './routes/offers.js';
import invoiceRoutes from './routes/invoices.js';
import serviceRoutes from './routes/service.js';
import staffRoutes from './routes/staff.js';
import expenseRoutes from './routes/expenses.js';
import eventRoutes from './routes/events.js';
import supplierRoutes from './routes/suppliers.js';
import reportRoutes from './routes/reports.js';

/**
 * Ndërto instancën e Fastify-së.
 * - /api/*  → auth + system (+ module në të ardhmen)
 * - /*      → shërben build-in e UI-së (nëse ekziston) me SPA fallback
 */
export function buildApp({ logger = true } = {}) {
  const app = Fastify({
    logger: logger
      ? { level: process.env.LOG_LEVEL || 'info' }
      : false,
    trustProxy: true, // pranë Tailscale/proxy — IP reale e klientit
  });

  // CORS: reflekto origjinën (dev mode: Vite në :5173 → API në :3000)
  app.register(cors, { origin: true });

  // JSON bosh = objekt bosh: POST pa trup (p.sh. butonat "kryej veprim") me
  // content-type application/json nuk duhet të dështojë te parser-i i Fastify.
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (req, body, done) => {
      const raw = typeof body === 'string' ? body.trim() : '';
      if (!raw) return done(null, {});
      try {
        done(null, JSON.parse(raw));
      } catch (e) {
        e.statusCode = 400;
        done(e, undefined);
      }
    }
  );

  // Audit + version i të dhësave: çdo shkrim regjistrohet dhe rrit dataVersion
  // (klientët e tjerë marrin njoftim për refresh në kohë reale)
  app.addHook('onResponse', async (req, reply) => {
    const m = req.method;
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) return;
    try {
      state.dataVersion += 1;
      const dbmod = await import('./db.js');
      dbmod.db
        .prepare(
          `INSERT INTO audit_log (method, path, username, status)
           VALUES (?, ?, ?, ?)`
        )
        .run(
          m,
          String(req.url || '').slice(0, 200),
          req.user?.username || '',
          reply.statusCode
        );
    } catch {
      /* audit nuk duhet të prishë kryerjen e kërkesës */
    }
  });

  // Errore → JSON me { error } (jo HTML)
  app.setErrorHandler((err, req, reply) => {
    const status = err.statusCode || 500;
    if (status >= 500) req.log.error(err);
    reply.code(status).send({
      error: status >= 500 ? 'Gabim i brendshëm i serverit' : err.message,
    });
  });

  // API
  app.register(systemRoutes);
  app.register(authRoutes);
  app.register(settingsRoutes);
  app.register(clientRoutes);
  app.register(categoryRoutes);
  app.register(productRoutes);
  app.register(supplierRoutes);
  app.register(reportRoutes);
  app.register(offerRoutes);
  app.register(invoiceRoutes);
  app.register(serviceRoutes);
  app.register(staffRoutes);
  app.register(expenseRoutes);
  app.register(eventRoutes);

  // UI (nëse client/dist është ndërtuar)
  const indexFile = path.join(config.clientDist, 'index.html');
  const hasClient = fs.existsSync(indexFile);

  if (hasClient) {
    app.register(fastifyStatic, {
      root: config.clientDist,
      prefix: '/',
      index: ['index.html'],
    });
    // Asetet me hash (/assets/*) → cache i gjatë; index.html → no-cache (versioni i ri merret menjëherë)
    app.addHook('onSend', async (req, reply, payload) => {
      const url = req.url.split('?')[0];
      if (url.startsWith('/assets/')) {
        reply.header('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (!url.startsWith('/api/') && reply.statusCode < 400 && !reply.hasHeader('Cache-Control')) {
        reply.header('Cache-Control', 'no-cache');
      }
      return payload;
    });
  }

  // 404: /api/* → JSON; gjithçka tjetër → SPA index.html (routing anësor në React)
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) {
      return reply.code(404).send({ error: `Rruga ${req.url} nuk u gjet` });
    }
    if (hasClient) {
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({
      error: 'UI-ja nuk është ndërtuar ende — rrëzo `npm run build` në client/',
    });
  });

  return app;
}
