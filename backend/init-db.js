
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '.env') });

async function initDatabase() {
  const host = process.env.DB_HOST || process.env.MYSQLHOST || 'localhost';
  const port = parseInt(process.env.DB_PORT || process.env.MYSQLPORT, 10) || 3306;
  const user = process.env.DB_USER || process.env.MYSQLUSER || 'admin';
  const password = process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '123';
  const dbName = process.env.DB_NAME || process.env.MYSQLDATABASE || 'achados_perdidos';

  const ssl = process.env.TIDB_ENABLE_SSL === 'true'
    ? { minVersion: 'TLSv1.2' }
    : undefined;

  console.log('-------------------------------------------------------');
  console.log('[Init-DB] Iniciando configuração do banco de dados...');
  console.log(`[Init-DB] Conectando a ${user}@${host}:${port}`);
  console.log('-------------------------------------------------------');

  let connection;

  try {
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      ssl,
      multipleStatements: true
    });

    console.log('[Init-DB] Conexão com o servidor realizada com sucesso.');

    const schemaPath = path.join(__dirname, '../database/schema.sql');

    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Arquivo de esquema não encontrado: ${schemaPath}`);
    }

    const schemaSql = fs.readFileSync(schemaPath, 'utf8');

    console.log('[Init-DB] Executando schema.sql...');

    await connection.query(schemaSql);

    console.log('[Init-DB] Tabelas criadas com sucesso.');

    await connection.query(`USE \`${dbName}\`;`);

    console.log('[Init-DB] Configurando administrador...');

    const adminEmail = 'admin@unicefinder.com';
    const adminPasswordPlain = 'admin123';
    const adminPasswordHash = await bcrypt.hash(adminPasswordPlain, 10);

    const [adminCheck] = await connection.query(
      'SELECT id FROM users WHERE email = ?',
      [adminEmail]
    );

    if (adminCheck.length === 0) {
      await connection.query(
        `INSERT INTO users (name, email, password_hash, role, department)
         VALUES (?, ?, ?, 'employee', ?)`,
        ['Administrador', adminEmail, adminPasswordHash, 'Administração']
      );

      console.log('[Init-DB] Administrador criado.');
    } else {
      await connection.query(
        `UPDATE users
         SET password_hash = ?, role = 'employee', department = ?
         WHERE email = ?`,
        [adminPasswordHash, 'Administração', adminEmail]
      );

      console.log('[Init-DB] Administrador atualizado.');
    }

    console.log('-------------------------------------------------------');
    console.log('[Init-DB] Banco inicializado com sucesso!');
    console.log(`E-mail: ${adminEmail}`);
    console.log(`Senha: ${adminPasswordPlain}`);
    console.log('-------------------------------------------------------');

  } catch (error) {
    console.error('[Init-DB] Erro:', error.message);
    process.exitCode = 1;

  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

initDatabase();
