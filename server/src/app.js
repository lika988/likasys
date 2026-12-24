import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { config } from './config.js';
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
