import { db, countUsers } from '../db.js';
import { hashPassword, verifyPassword, signToken, authenticate } from '../auth.js';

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

    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanUser);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return reply.code(401).send({ error: 'Kredencialet nuk përputhen' });
    }
    if (row.status !== 'active') {
      return reply.code(403).send({ error: 'Përdoruesi është joaktiv — kontakto administratorin' });
    }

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
}
