/**
 * MySQL connection pool — promise interface (mysql2/promise).
 * Use db.query() everywhere; never new connections per request.
 */
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'auditly_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  multipleStatements: false,
  // JSON columns auto-parse to JS objects
  typeCast: function (field, next) {
    if (field.type === 'JSON') {
      const v = field.string();
      return v == null ? null : JSON.parse(v);
    }
    return next();
  },
});

module.exports = pool;
