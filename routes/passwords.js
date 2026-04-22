const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { encrypt, decrypt } = require('../middleware/crypto');

router.get('/mine', authMiddleware, (req, res) => {
  try {
    const db = getDb();
    const pws = db.prepare(`
      SELECT p.id, p.name, p.username, p.encrypted_password, p.icon, p.url, p.category, p.created_at,
        GROUP_CONCAT(ps.user_id) as shared_with
      FROM passwords p
      LEFT JOIN password_shares ps ON ps.password_id = p.id
      WHERE p.owner_id = ?
      GROUP BY p.id ORDER BY p.created_at DESC
    `).all(req.user.id);

    const result = pws.map(p => ({
      ...p,
      password: decrypt(p.encrypted_password),
      encrypted_password: undefined,
      shared_with: p.shared_with ? p.shared_with.split(',').map(Number) : []
    }));
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/shared', authMiddleware, (req, res) => {
  try {
    const db = getDb();
    const pws = db.prepare(`
      SELECT p.id, p.name, p.username, p.encrypted_password, p.icon, p.url, p.category,
             u.name as owner_name, u.id as owner_id
      FROM passwords p
      JOIN password_shares ps ON ps.password_id = p.id
      JOIN users u ON u.id = p.owner_id
      WHERE ps.user_id = ?
      ORDER BY p.name
    `).all(req.user.id);

    const result = pws.map(p => ({
      ...p,
      password: decrypt(p.encrypted_password),
      encrypted_password: undefined
    }));
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', authMiddleware, (req, res) => {
  try {
    const { name, username, password, icon, url, category } = req.body;
    if (!name) return res.status(400).json({ error: 'სახელი საჭიროა' });
    const encryptedPassword = encrypt(password || '');
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO passwords (name, username, encrypted_password, icon, url, category, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(name, username || '', encryptedPassword, category || 'Other', url || '', category || 'Other', req.user.id);
    res.json({ id: result.lastInsertRowid, message: 'პაროლი დაემატა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/:id/share', authMiddleware, (req, res) => {
  try {
    const { userIds } = req.body;
    const pwId = parseInt(req.params.id);
    const db = getDb();
    const pw = db.prepare('SELECT id FROM passwords WHERE id = ? AND owner_id = ?').get(pwId, req.user.id);
    if (!pw) return res.status(403).json({ error: 'წვდომა აკრძალულია' });
    db.prepare('DELETE FROM password_shares WHERE password_id = ?').run(pwId);
    const insert = db.prepare('INSERT INTO password_shares (password_id, user_id) VALUES (?, ?)');
    for (const userId of (userIds || [])) insert.run(pwId, userId);
    res.json({ message: 'გაზიარება განახლდა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', authMiddleware, (req, res) => {
  try {
    const db = getDb();
    const result = db.prepare('DELETE FROM passwords WHERE id = ? AND owner_id = ?').run(req.params.id, req.user.id);
    if (result.changes === 0) return res.status(403).json({ error: 'წვდომა აკრძალულია' });
    res.json({ message: 'პაროლი წაიშალა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
