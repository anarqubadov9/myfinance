
import 'fake-indexeddb/auto';

import {
  beforeEach,
  afterEach,
} from 'vitest';

import { db } from '../db/database';

import {
  initializeDatabase,
} from '../db/initialize';

beforeEach(async () => {
  await db.open();

  await db.transaction(
    'rw',
    db.tables,
    async () => {
      for (const table of db.tables) {
        await table.clear();
      }
    },
  );

  await initializeDatabase();
});

afterEach(() => {
  db.close();
});
