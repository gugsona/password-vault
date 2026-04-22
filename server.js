require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { setupDatabase } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/passwords', require('./routes/passwords'));
app.use('/api/teams', require('./routes/teams'));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

async function start() {
  try {
    setupDatabase();
    app.listen(PORT, () => {
      console.log(`\n🔐 Password Vault გაშვებულია!`);
      console.log(`📡 მისამართი: http://localhost:${PORT}`);
      console.log(`\n⚠️  პირველი ადმინის შესაქმნელად:`);
      console.log(`   POST http://localhost:${PORT}/api/auth/setup`);
      console.log(`   { "name": "სახელი", "email": "email", "password": "პაროლი" }\n`);
    });
  } catch (err) {
    console.error('❌ შეცდომა:', err.message);
    process.exit(1);
  }
}

start();
