const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { getDb } = require('../db');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

router.put('/change-password', authMiddleware, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) return res.status(400).json({ error: 'ორივე ველი საჭიროა' });
    if (newPassword.length < 6) return res.status(400).json({ error: 'პაროლი მინიმუმ 6 სიმბოლო' });
    const db = getDb();
    const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    const valid = await bcrypt.compare(oldPassword, user.password_hash);
    if (!valid) return res.status(400).json({ error: 'ძველი პაროლი არასწორია' });
    const hash = await bcrypt.hash(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
    res.json({ message: 'პაროლი შეიცვალა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/pending', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const db = getDb();
    const users = db.prepare(`
      SELECT u.id, u.name, u.email, u.created_at,
        GROUP_CONCAT(t.name, ', ') as teams
      FROM users u
      LEFT JOIN team_members tm ON tm.user_id = u.id
      LEFT JOIN teams t ON t.id = tm.team_id
      WHERE u.status = 'pending'
      GROUP BY u.id ORDER BY u.created_at
    `).all();
    res.json(users);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/:id/approve', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const { action } = req.body;
    const status = action === 'approve' ? 'active' : 'rejected';
    const db = getDb();
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, req.params.id);
    res.json({ message: action === 'approve' ? 'დადასტურდა' : 'უარყოფილია' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/my-team', authMiddleware, (req, res) => {
  try {
    const db = getDb();
    const members = db.prepare(`
      SELECT u.id, u.name, u.email, u.role, t.name as team_name, t.id as team_id
      FROM users u
      JOIN team_members tm ON tm.user_id = u.id
      JOIN teams t ON t.id = tm.team_id
      WHERE t.id IN (SELECT team_id FROM team_members WHERE user_id = ?)
      AND u.status = 'active'
      ORDER BY t.name, u.name
    `).all(req.user.id);
    res.json(members);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const db = getDb();
    const users = db.prepare(`
      SELECT u.id, u.name, u.email, u.role, u.status, u.created_at,
        GROUP_CONCAT(t.name, ', ') as teams
      FROM users u
      LEFT JOIN team_members tm ON tm.user_id = u.id
      LEFT JOIN teams t ON t.id = tm.team_id
      WHERE u.status != 'pending'
      GROUP BY u.id ORDER BY u.created_at
    `).all();
    res.json(users);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/list', authMiddleware, (req, res) => {
  try {
    const db = getDb();
    const users = db.prepare(`
      SELECT u.id, u.name, u.email, u.role,
        GROUP_CONCAT(t.name, ', ') as teams
      FROM users u
      LEFT JOIN team_members tm ON tm.user_id = u.id
      LEFT JOIN teams t ON t.id = tm.team_id
      WHERE u.id != ? AND u.status = 'active'
      GROUP BY u.id ORDER BY u.name
    `).all(req.user.id);
    res.json(users);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'ყველა ველი საჭიროა' });
    const hash = await bcrypt.hash(password, 10);
    const db = getDb();
    db.prepare("INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, 'active')")
      .run(name, email, hash, role || 'user');
    res.json({ message: 'იუზერი დაემატა' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(400).json({ error: 'ეს ელ-ფოსტა უკვე გამოყენებულია' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const { name, email, role } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'სახელი და ელ-ფოსტა საჭიროა' });
    const db = getDb();
    db.prepare('UPDATE users SET name=?, email=?, role=? WHERE id=?').run(name, email, role || 'user', req.params.id);
    res.json({ message: 'იუზერი განახლდა' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(400).json({ error: 'ეს ელ-ფოსტა უკვე გამოყენებულია' });
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/reset-password', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: 'პაროლი მინიმუმ 6 სიმბოლო' });
    const hash = await bcrypt.hash(newPassword, 10);
    const db = getDb();
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id);
    res.json({ message: 'პაროლი დარესეტდა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  try {
    if (parseInt(req.params.id) === req.user.id) return res.status(400).json({ error: 'საკუთარ თავს ვერ წაშლი' });
    const db = getDb();
    const id = parseInt(req.params.id);
    db.prepare('DELETE FROM password_shares WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM password_shares WHERE password_id IN (SELECT id FROM passwords WHERE owner_id = ?)').run(id);
    db.prepare('DELETE FROM passwords WHERE owner_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    res.json({ message: 'იუზერი წაიშალა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
