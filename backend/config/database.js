
const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const ssl = process.env.TIDB_ENABLE_SSL === 'true'
  ? { minVersion: 'TLSv1.2' }
  : undefined;

// Configuração do pool de conexões MySQL
const dbConfig = process.env.MYSQL_URL
  ? {
      uri: process.env.MYSQL_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
      ssl
    }
  : {
      host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
      port: parseInt(process.env.DB_PORT || process.env.MYSQLPORT, 10) || 3306,
      user: process.env.DB_USER || process.env.MYSQLUSER || 'admin',
      password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '123',
      database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'achados_perdidos',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
      ssl
    };

const pool = mysql.createPool(dbConfig);

(async () => {
  try {
    const connection = await pool.getConnection();
    console.log('[Database] Conexão com MySQL estabelecida com sucesso.');
    connection.release();
  } catch (error) {
    console.error('[Database] Erro ao conectar ao MySQL:', error.message);
  }
})();

module.exports = pool;
