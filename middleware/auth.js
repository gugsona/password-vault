const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'ავტორიზაცია საჭიროა' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'არასწორი ან ვადაგასული ტოკენი' });
  }
}

function adminMiddleware(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'მხოლოდ ადმინს აქვს წვდომა' });
  next();
}

module.exports = { authMiddleware, adminMiddleware };
