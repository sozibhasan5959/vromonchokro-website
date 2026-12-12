// Loads database/seed.sql. Safe to run repeatedly: it only inserts rows that do not exist yet.
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { dbConfig } from './db-config.mjs';

const file = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../database/seed.sql');
const conn = await mysql.createConnection(dbConfig({ multipleStatements: true }));
await conn.query(fs.readFileSync(file, 'utf8'));
const [[t]] = await conn.query('SELECT (SELECT COUNT(*) FROM tours) tours, (SELECT COUNT(*) FROM events) events, (SELECT COUNT(*) FROM visas) visas, (SELECT COUNT(*) FROM properties) properties');
console.log('Seed loaded:', t);
await conn.end();
