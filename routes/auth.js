const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../db');

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'ელ-ფოსტა და პაროლი საჭიროა' });
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) return res.status(401).json({ error: 'მომხმარებელი არ მოიძებნა' });
    if (user.status === 'pending') return res.status(401).json({ error: 'შენი ანგარიში ჯერ არ დადასტურებულა. მოიცადე ადმინის თანხმობა.' });
    if (user.status === 'rejected') return res.status(401).json({ error: 'შენი რეგისტრაცია უარყოფილია.' });
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'არასწორი პაროლი' });
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, teamId } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'ყველა ველი საჭიროა' });
    if (password.length < 6) return res.status(400).json({ error: 'პაროლი მინიმუმ 6 სიმბოლო' });
    const hash = await bcrypt.hash(password, 10);
    const db = getDb();
    const result = db.prepare(
      "INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'user', 'pending')"
    ).run(name, email, hash);
    if (teamId) {
      db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?)').run(teamId, result.lastInsertRowid);
    }
    res.json({ message: 'რეგისტრაცია წარმატებით დასრულდა! ადმინის დადასტურებას მოიცადე.' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(400).json({ error: 'ეს ელ-ფოსტა უკვე გამოყენებულია' });
    res.status(500).json({ error: err.message });
  }
});

router.get('/teams', (req, res) => {
  try {
    const db = getDb();
    res.json(db.prepare('SELECT id, name FROM teams ORDER BY name').all());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/setup', async (req, res) => {
  try {
    const db = getDb();
    const count = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
    if (count.cnt > 0) return res.status(400).json({ error: 'სეტაპი უკვე გაკეთებულია' });
    const { name, email, password } = req.body;
    const hash = await bcrypt.hash(password, 10);
    db.prepare("INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')").run(name, email, hash);
    res.json({ message: 'ადმინი შეიქმნა!' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
