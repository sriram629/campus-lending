import { readFile } from 'node:fs/promises';
import db from './db.js';
import * as sample from '../database/sample-data.mjs';

const tables = ['loan_items', 'loans', 'equipment', 'borrowers', 'categories'];
let connection;
try {
  connection = await db.getConnection();
  if (process.argv.includes('--reset')) {
    for (const table of tables) await connection.query('DROP TABLE IF EXISTS ??', [table]);
    console.log('Removed the five application tables. Recreating from schema.sql.');
  }
  const sql = await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8');
  for (const statement of sql.split(';').filter(part => part.trim())) await connection.query(statement);
  const [[counts]] = await connection.query(`SELECT
    (SELECT COUNT(*) FROM categories) + (SELECT COUNT(*) FROM borrowers) +
    (SELECT COUNT(*) FROM equipment) + (SELECT COUNT(*) FROM loans) +
    (SELECT COUNT(*) FROM loan_items) AS total`);
  if (counts.total > 0) {
    console.log('Existing records preserved. Sample data was not reloaded.');
  } else {
    await connection.beginTransaction();
    const categoryIds = new Map();
    const borrowerIds = new Map();
    const equipmentIds = new Map();
    for (const name of sample.categories) {
      const [result] = await connection.execute('INSERT INTO categories (name) VALUES (?)', [name]);
      categoryIds.set(name, result.insertId);
    }
    for (const person of sample.borrowers) {
      const [result] = await connection.execute(
        'INSERT INTO borrowers (campus_id, name, email, department) VALUES (?, ?, ?, ?)',
        [person.campusId, person.name, person.email, person.department]);
      borrowerIds.set(person.campusId, result.insertId);
    }
    for (const item of sample.equipment) {
      const [result] = await connection.execute(`INSERT INTO equipment
        (asset_tag, name, category_id, location, quantity, maintenance_quantity) VALUES (?, ?, ?, ?, ?, ?)`,
        [item.code, item.name, categoryIds.get(item.category), item.location, item.quantity, item.maintenance]);
      equipmentIds.set(item.code, result.insertId);
    }
    for (const loan of sample.loans) {
      const [result] = await connection.execute(`INSERT INTO loans (borrower_id, issued_on, due_on, notes)
        VALUES (?, DATE_ADD(CURRENT_DATE, INTERVAL ? DAY), DATE_ADD(CURRENT_DATE, INTERVAL ? DAY), ?)`,
        [borrowerIds.get(loan.campusId), loan.issuedOffset, loan.dueOffset, loan.purpose]);
      for (const code of loan.equipmentCodes) await connection.execute(`INSERT INTO loan_items
        (loan_id, equipment_id, returned_on) VALUES (?, ?, DATE_ADD(CURRENT_DATE, INTERVAL ? DAY))`,
        [result.insertId, equipmentIds.get(code), loan.returnedOffset]);
    }
    await connection.commit();
    console.log('Loaded sample categories, borrowers, equipment and loans.');
  }
} catch (error) {
  if (connection) await connection.rollback();
  console.error('Database setup failed:', error.code || error.message);
  process.exitCode = 1;
} finally {
  if (connection) connection.release();
  await db.end();
}
