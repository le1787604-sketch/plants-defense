import 'dotenv/config';
import { pool } from './server/db';

async function main() {
  try {
    console.log('Starting DB migration...');
    await pool.query(`
      ALTER TABLE fusions
        ADD COLUMN IF NOT EXISTS ingredient1_image TEXT,
        ADD COLUMN IF NOT EXISTS ingredient2_image TEXT;
    `);
    console.log('Added columns.');

    await pool.query(`
      UPDATE fusions
      SET recipe = split_part(recipe, '~~IMG:', 1)
      WHERE recipe LIKE '%~~IMG:%';
    `);
    console.log('Cleaned up ~~IMG: recipes.');
    
    const res = await pool.query(`SELECT id, recipe, ingredient1_image, ingredient2_image FROM fusions ORDER BY id DESC LIMIT 5;`);
    console.log('Recent fusions:', res.rows);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    pool.end();
  }
}

main();
