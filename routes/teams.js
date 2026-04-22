const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

router.get('/', authMiddleware, (req, res) => {
  try {
    const db = getDb();
    const teams = db.prepare('SELECT * FROM teams ORDER BY name').all();
    const members = db.prepare(`
      SELECT tm.team_id, u.id, u.name, u.email, u.role
      FROM team_members tm JOIN users u ON u.id = tm.user_id
      WHERE u.status = 'active'
    `).all();
    const result = teams.map(t => ({
      ...t,
      members: members.filter(m => m.team_id === t.id)
    }));
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'სახელი საჭიროა' });
    const db = getDb();
    const result = db.prepare('INSERT INTO teams (name) VALUES (?)').run(name);
    res.json({ id: result.lastInsertRowid, message: 'გუნდი შეიქმნა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'სახელი საჭიროა' });
    const db = getDb();
    db.prepare('UPDATE teams SET name = ? WHERE id = ?').run(name, req.params.id);
    res.json({ message: 'გუნდი განახლდა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/:id/members', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const { userIds } = req.body;
    const teamId = parseInt(req.params.id);
    const db = getDb();
    db.prepare('DELETE FROM team_members WHERE team_id = ?').run(teamId);
    const insert = db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?)');
    for (const userId of (userIds || [])) insert.run(teamId, userId);
    res.json({ message: 'წევრები განახლდა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM teams WHERE id = ?').run(req.params.id);
    res.json({ message: 'გუნდი წაიშალა' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
