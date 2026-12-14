import * as SQLite from 'expo-sqlite';

import { LATEST_SCHEMA_VERSION, MIGRATIONS } from '@/lib/database/migrations';

/**
 * The only module in the app that imports `expo-sqlite` (RULES.md §7.1).
 *
 * Opening runs the connection pragmas and every pending migration in one
 * transaction per version. A failed migration leaves the previous version
 * intact and surfaces as `DatabaseMigrationError`, which the boot screen turns
 * into a blocking state rather than running on a half-schema.
 */

const DATABASE_NAME = 'clipmate.db';

export class DatabaseMigrationError extends Error {
  constructor(
    readonly version: number,
    readonly migrationName: string,
    cause: unknown,
  ) {
    super(`Migration ${version} (${migrationName}) failed.`);
    this.name = 'DatabaseMigrationError';
    this.cause = cause;
  }
}

let database: SQLite.SQLiteDatabase | null = null;
let opening: Promise<SQLite.SQLiteDatabase> | null = null;

export async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (database) return database;
  if (opening) return opening;

  opening = openAndMigrate().finally(() => {
    opening = null;
  });

  return opening;
}

async function openAndMigrate(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
  `);

  await runMigrations(db);
  database = db;
  return db;
}

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  if (current > LATEST_SCHEMA_VERSION) {
    throw new Error(
      `Database schema ${current} is newer than this build (${LATEST_SCHEMA_VERSION}).`,
    );
  }

  const pending = MIGRATIONS.filter((migration) => migration.version > current).sort(
    (a, b) => a.version - b.version,
  );

  for (const migration of pending) {
    try {
      await db.withTransactionAsync(async () => {
        for (const statement of migration.statements) {
          await db.execAsync(statement);
        }
        // `version` comes from a local constant, never from input.
        await db.execAsync(`PRAGMA user_version = ${migration.version}`);
      });
    } catch (cause) {
      throw new DatabaseMigrationError(migration.version, migration.name, cause);
    }
  }
}

/** Repository accessor. Throws when called before `initDatabase`. */
export function getDatabase(): SQLite.SQLiteDatabase {
  if (!database) {
    throw new Error('Database accessed before initDatabase() completed.');
  }
  return database;
}

/**
 * Destructive reset for the "database could not be opened" recovery path.
 * Published media is untouched: only rows and the database files go away.
 */
export async function resetDatabase(): Promise<void> {
  await closeDatabase();
  await SQLite.deleteDatabaseAsync(DATABASE_NAME);
}

export async function closeDatabase(): Promise<void> {
  if (!database) return;
  await database.closeAsync();
  database = null;
}
