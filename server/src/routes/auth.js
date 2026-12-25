import { db, countUsers } from '../db.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  authenticate,
  requireAdmin,
} from '../auth.js';

/* ---------- Mbrojtje nga provimet e hyrjes (rate-limit) ----------
  5 dështime brenda15 minutave për (IP + përdorues) →429 me kohë pritjeje.
   Provimet e suksesshme pastrojnë numëres. */
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

function attemptKey(req, username) {
  const ip = req.ip || req.socket?.remoteAddress || '?';
  return `${ip}|${String(username).toLowerCase()}`;
}
function lockedForMs(key) {
  const rec = loginAttempts.get(key);
  if (!rec) return 0;
  if (Date.now() - rec.first > WINDOW_MS) {
    loginAttempts.delete(key);
    return 0;
  }
  return rec.count >= MAX_ATTEMPTS ? WINDOW_MS - (Date.now() - rec.first) : 0;
}
function recordFail(key) {
  const rec = loginAttempts.get(key);
  if (!rec || Date.now() - rec.first > WINDOW_MS) {
    loginAttempts.set(key, { count: 1, first: Date.now() });
  } else {
    rec.count += 1;
  }
}

/** Rreshti i përdoruesit → objekti publik (pa hash). */
function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
  };
}

export default async function authRoutes(app) {
  // A duhet setup-i i administratorit të parë? (publike)
  app.get('/api/auth/status', async () => ({
    needsSetup: countUsers() === 0,
  }));

  // Setup-i i parë — krijo administratorin (vetëm kur nuk ka asnjë përdorues)
  app.post('/api/auth/setup', async (req, reply) => {
    if (countUsers() > 0) {
      return reply.code(403).send({ error: 'Setup-i është kryer tashmë — përdor Hyrjen' });
    }

    const { fullName = '', username = '', password = '' } = req.body || {};
    const cleanUser = String(username).trim();
    const cleanPass = String(password);

    if (!cleanUser || cleanUser.length < 3) {
      return reply.code(400).send({ error: 'Përdoruesi duhet të ketë të paktën 3 karaktere' });
    }
    if (cleanPass.length < 6) {
      return reply.code(400).send({ error: 'Fjalëkalimi duhet të ketë të paktën 6 karaktere' });
    }

    const info = db
      .prepare(
        `INSERT INTO users (username, password_hash, full_name, role)
         VALUES (?, ?, ?, 'admin')`
      )
      .run(cleanUser, hashPassword(cleanPass), String(fullName).trim());

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    app.log.info(`Setup: u krijua admin-i "${cleanUser}"`);
    return {
      token: signToken(row),
      user: publicUser(row),
    };
  });

  // Hyrje
  app.post('/api/auth/login', async (req, reply) => {
    const { username = '', password = '' } = req.body || {};
    const cleanUser = String(username).trim();

    if (!cleanUser || !password) {
      return reply.code(400).send({ error: 'Plotëso përdoruesin dhe fjalëkalimin' });
    }

    const key = attemptKey(req, cleanUser);
    const lockedMs = lockedForMs(key);
    if (lockedMs > 0) {
      return reply
        .code(429)
        .send({
          error: `Shumë prova hyrjeje — provo përsëri pas ${Math.ceil(
            lockedMs / 60000
          )} minutash`,
        });
    }

    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanUser);
    if (!row || !verifyPassword(password, row.password_hash)) {
      recordFail(key);
      return reply.code(401).send({ error: 'Kredencialet nuk përputhen' });
    }
    if (row.status !== 'active') {
      recordFail(key);
      return reply.code(403).send({ error: 'Përdoruesi është joaktiv — kontakto administratorin' });
    }

    loginAttempts.delete(key);
    return {
      token: signToken(row),
      user: publicUser(row),
    };
  });

  // Përdoruesi autentikuar (kontrolli i sesionit në hapje)
  app.get('/api/auth/me', { preHandler: authenticate }, async (req, reply) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!row) {
      return reply.code(401).send({ error: 'Përdoruesi nuk ekziston më' });
    }
    return { user: publicUser(row) };
  });

  /* ---------- Përdoruesit (vetëm admin — moduli 09) ---------- */

  const ROLES = ['admin', 'manager', 'staff'];

  // Lista e përdoruesve
  app.get(
    '/api/auth/users',
    { preHandler: [authenticate, requireAdmin] },
    async () => ({
      users: db
        .prepare('SELECT * FROM users ORDER BY id')
        .all()
        .map(publicUser),
    })
  );

  // Krijo përdorues të ri
  app.post(
    '/api/auth/users',
    { preHandler: [authenticate, requireAdmin] },
    async (req, reply) => {
      const { username = '', password = '', fullName = '', role = 'staff' } =
        req.body || {};
      const cleanUser = String(username).trim();
      const cleanRole = String(role);

      if (!cleanUser || cleanUser.length < 3) {
        return reply.code(400).send({ error: 'Përdoruesi duhet të ketë të paktën 3 karaktere' });
      }
      if (String(password).length < 6) {
        return reply.code(400).send({ error: 'Fjalëkalimi duhet të ketë të paktën 6 karaktere' });
      }
      if (!ROLES.includes(cleanRole)) {
        return reply.code(400).send({ error: 'Roli i palejuar (admin / manager / staff)' });
      }

      try {
        const info = db
          .prepare(
            `INSERT INTO users (username, password_hash, full_name, role)
             VALUES (?, ?, ?, ?)`
          )
          .run(cleanUser, hashPassword(String(password)), String(fullName).trim(), cleanRole);
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
        app.log.info(`Përdorues i ri: "${cleanUser}" (${cleanRole}) nga "${req.user.username}"`);
        return reply.code(201).send({ user: publicUser(row) });
      } catch (e) {
        if (String(e.message).includes('UNIQUE')) {
          return reply.code(409).send({ error: 'Ky emër përdoruesi ekziston tashmë' });
        }
        throw e;
      }
    }
  );

  // Ndrysho përdorues: status, rol, emër ose fjalëkalim
  app.patch(
    '/api/auth/users/:id',
    { preHandler: [authenticate, requireAdmin] },
    async (req, reply) => {
      const id = Number(req.params.id);
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!row) {
        return reply.code(404).send({ error: 'Përdoruesi nuk u gjet' });
      }

      const { status, role, fullName, password } = req.body || {};
      const isSelf = id === req.user.id;

      // Mbrojtje: admin-i nuk mund të çaktivizojë veten ose të heqë rolin e vet
      if (isSelf && status !== undefined && status !== 'active') {
        return reply.code(400).send({ error: 'Nuk mund të çaktivizosh veten tënde' });
      }
      if (isSelf && role !== undefined && role !== 'admin') {
        return reply.code(400).send({ error: 'Nuk mund të ndryshosh rolin tënd' });
      }

      const sets = [];
      const args = [];
      if (status !== undefined) {
        if (!['active', 'inactive'].includes(status)) {
          return reply.code(400).send({ error: 'Status i palejuar (active / inactive)' });
        }
        sets.push('status = ?');
        args.push(status);
      }
      if (role !== undefined) {
        if (!ROLES.includes(role)) {
          return reply.code(400).send({ error: 'Roli i palejuar (admin / manager / staff)' });
        }
        sets.push('role = ?');
        args.push(role);
      }
      if (fullName !== undefined) {
        sets.push('full_name = ?');
        args.push(String(fullName).trim());
      }
      if (password !== undefined) {
        if (String(password).length < 6) {
          return reply.code(400).send({ error: 'Fjalëkalimi duhet të ketë të paktën 6 karaktere' });
        }
        sets.push('password_hash = ?');
        args.push(hashPassword(String(password)));
      }
      if (sets.length === 0) {
        return reply.code(400).send({ error: 'Asnjë ndryshim i dërguar' });
      }

      args.push(id);
      db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...args);
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      app.log.info(`Përdoruesi "${updated.username}" u përditësua nga "${req.user.username}"`);
      return { user: publicUser(updated) };
    }
  );
}
