const { generateMasterSeed } = require('./generate-demo');
const { generateDemoSqlite } = require('./generate-demo-sqlite');

function seedDemoData() {
  console.log('Seeding KotaMitra demo data from master seed generator...');
  generateMasterSeed();
  console.log('Generating isolated demo SQLite database for Business Panel...');
  generateDemoSqlite();
}

if (require.main === module) {
  seedDemoData();
}

module.exports = { seedDemoData };
