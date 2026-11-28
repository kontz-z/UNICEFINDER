
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);
const pool = require('./config/database');

require('dotenv').config({ path: path.join(__dirname, '.env') });

// Importação das rotas da API
const authRoutes = require('./routes/auth');
const itemRoutes = require('./routes/items');
const claimRoutes = require('./routes/claims');
const userRoutes = require('./routes/users');
const logRoutes = require('./routes/logs');

// Inicialização do aplicativo Express
const app = express();
const PORT = process.env.PORT || 3000;

// Garante que o diretório de uploads exista
const uploadsPath = path.join(__dirname, 'uploads');

if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
  console.log('[Server] Diretório de uploads criado.');
}

// Configuração de middlewares globais
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir arquivos de uploads
app.use('/uploads', express.static(uploadsPath));

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/users', userRoutes);
app.use('/api/logs', logRoutes);

// Rota de status
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'UniceFinder Backend API'
  });
});

// Tratamento de rotas de API não encontradas
app.use('/api/*', (req, res) => {
  res.status(404).json({
    error: 'Endpoint da API não encontrado.'
  });
});

// Caminhos dos frontends
const mobilePath = path.join(__dirname, '../frontend');
const desktopPath = path.join(__dirname, '../desktop/dist');

function isMobileDevice(userAgent) {
  if (!userAgent) return false;

  const mobileRegex =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i;

  return mobileRegex.test(userAgent);
}

// Servir arquivos estáticos do desktop
if (fs.existsSync(desktopPath)) {
  app.use('/desktop', express.static(desktopPath));
}

// Servir arquivos estáticos do mobile
if (fs.existsSync(mobilePath)) {
  app.use('/mobile', express.static(mobilePath));
}

// Rota raiz
app.get('/', (req, res) => {
  const ua = req.headers['user-agent'] || '';

  if (isMobileDevice(ua)) {
    return res.sendFile(path.join(mobilePath, 'index.html'));
  }

  if (fs.existsSync(path.join(desktopPath, 'index.html'))) {
    return res.sendFile(path.join(desktopPath, 'index.html'));
  }

  return res.sendFile(path.join(mobilePath, 'index.html'));
});

// Rotas restantes
app.get('*', (req, res) => {
  const ua = req.headers['user-agent'] || '';
  const requestedPath = req.path;

  if (requestedPath.startsWith('/mobile')) {
    const filePath = path.join(
      mobilePath,
      requestedPath.replace('/mobile', '')
    );

    if (fs.existsSync(filePath)) {
      return res.sendFile(filePath);
    }
  }

  if (requestedPath.startsWith('/desktop')) {
    return res.sendFile(path.join(desktopPath, 'index.html'));
  }

  if (path.extname(requestedPath)) {
    const mobileFile = path.join(mobilePath, requestedPath);

    if (fs.existsSync(mobileFile)) {
      return res.sendFile(mobileFile);
    }

    const desktopFile = path.join(desktopPath, requestedPath);

    if (fs.existsSync(desktopFile)) {
      return res.sendFile(desktopFile);
    }
  }

  if (isMobileDevice(ua)) {
    const htmlFile = path.join(
      mobilePath,
      requestedPath.endsWith('.html')
        ? requestedPath
        : requestedPath + '.html'
    );

    if (fs.existsSync(htmlFile)) {
      return res.sendFile(htmlFile);
    }

    return res.sendFile(path.join(mobilePath, 'index.html'));
  }

  if (fs.existsSync(path.join(desktopPath, 'index.html'))) {
    return res.sendFile(path.join(desktopPath, 'index.html'));
  }

  return res.sendFile(path.join(mobilePath, 'index.html'));
});

// Middleware global de erros
app.use((err, req, res, next) => {
  console.error('[Server Error]', err);

  if (err.message && err.message.includes('permitidos')) {
    return res.status(400).json({ error: err.message });
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      error: 'O arquivo enviado excede o limite máximo permitido (10MB).'
    });
  }

  res.status(500).json({
    error: 'Ocorreu um erro interno no servidor. Por favor, tente novamente mais tarde.'
  });
});

// Criação automática da tabela de auditoria
async function initializeAuditLogs() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      user_name VARCHAR(100) NULL,
      user_email VARCHAR(150) NULL,
      action VARCHAR(100) NOT NULL,
      entity_type VARCHAR(50) NULL,
      entity_id INT NULL,
      details TEXT NULL,
      ip_address VARCHAR(45) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_audit_created_at (created_at),
      INDEX idx_audit_user_id (user_id),
      INDEX idx_audit_action (action)
    )
  `);

  console.log('[AuditLog] Tabela audit_logs verificada/criada com sucesso.');
}

// Inicialização do servidor
async function startServer() {
  try {
    console.log('[Database] Inicializando schema do banco...');
    const result = await execFileAsync(
      process.execPath,
      [path.join(__dirname, 'init-db.js')],
      { cwd: __dirname, maxBuffer: 10 * 1024 * 1024 }
    );

    if (result.stdout) console.log(result.stdout.trim());
    if (result.stderr) console.error(result.stderr.trim());

    await initializeAuditLogs();

    const HOST = process.env.HOST || '0.0.0.0';

    app.listen(PORT, HOST, () => {
      console.log('=======================================================');
      console.log(`  UniceFinder Backend rodando na porta ${PORT}`);
      console.log(`  URL: http://localhost:${PORT}`);
      console.log(`  Mobile: http://localhost:${PORT}/mobile`);
      console.log(`  Desktop: http://localhost:${PORT}/desktop`);
      console.log(`  Uploads: ${uploadsPath}`);
      console.log('=======================================================');
    });
  } catch (error) {
    console.error('[Database] Falha ao inicializar o banco. Servidor não será iniciado:', error.message);
    process.exit(1);
  }
}

startServer();

module.exports = app;
