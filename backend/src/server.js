require('dotenv').config();

const express = require('express');
const cors = require('cors');
const fs = require('node:fs');
const path = require('node:path');
const { initDb, getDbInfo } = require('./db');
const invoicesRouter = require('./routes/invoices');

function createApp() {
  initDb();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.use('/api/invoices', invoicesRouter);

  // Serve built React frontend in production if present
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  // Multer and generic error handler
  app.use((err, req, res, next) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Request failed.' });
    }
    next();
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Council Invoice Triage API listening on http://localhost:${port}`);
    console.log(`SQLite database initialized at: ${getDbInfo().path}`);
  });
}

module.exports = { createApp };
