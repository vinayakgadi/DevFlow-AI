import path from 'path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const EmbeddedPostgres = require('embedded-postgres').default || require('embedded-postgres');

async function startLocalDatabase() {
  const dbDir = path.resolve(__dirname, '../../postgres-data');
  const port = 5432;
  const user = 'postgres';
  const password = 'postgres';
  const dbName = 'devflow_db';

  console.log(`\n🐘 Initializing local PostgreSQL instance...`);
  console.log(`📁 Data Directory: ${dbDir}`);
  console.log(`🔌 Port:           ${port}`);
  console.log(`👤 User:           ${user}`);
  console.log(`📦 Database:       ${dbName}\n`);

  const PgClass = typeof EmbeddedPostgres === 'function' ? EmbeddedPostgres : EmbeddedPostgres.default;
  const pg = new PgClass({
    databaseDir: dbDir,
    user,
    password,
    port,
    persistent: true,
    autoRehydrateSymlinks: true,
  });

  try {
    const fs = require('fs');
    const isAlreadyInitialized = fs.existsSync(path.join(dbDir, 'PG_VERSION'));
    if (!isAlreadyInitialized) {
      console.log('📦 First-time initialization of cluster...');
      await pg.initialise();
    } else {
      console.log('⚡ Existing PostgreSQL cluster detected, skipping initdb...');
    }
    await pg.start();
    console.log(`✅ PostgreSQL server successfully started and listening on port ${port}!`);

    try {
      await pg.createDatabase(dbName);
      console.log(`✅ Database '${dbName}' verified/created.`);
    } catch {
      console.log(`ℹ️ Database '${dbName}' is ready.`);
    }

    console.log(`\n🟢 Database is ready! Press Ctrl+C to shut down cleanly.\n`);

    const stop = async () => {
      console.log(`\n🛑 Stopping PostgreSQL server...`);
      await pg.stop();
      console.log(`✅ PostgreSQL stopped.`);
      process.exit(0);
    };

    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  } catch (err: any) {
    console.error('❌ Failed to start local PostgreSQL:', err.message || err);
    process.exit(1);
  }
}

startLocalDatabase();
