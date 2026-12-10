const db = require('./src/db');
const rows = db.db_raw('SELECT id, name, demo_url, website FROM leads ORDER BY id');
rows.forEach(r => console.log(`#${r.id} | ${r.name} | demo_url: ${r.demo_url || 'NULL'}`));