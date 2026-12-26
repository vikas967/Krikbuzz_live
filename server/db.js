import {DatabaseSync} from 'node:sqlite';
import {dirname} from 'node:path';
import {mkdirSync} from 'node:fs';
import {initialState} from './engine.js';
export function openDb(path) {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true});
  const db=new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('fan','admin')));
    CREATE TABLE IF NOT EXISTS match_state(id TEXT PRIMARY KEY, state_json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS balls(match_id TEXT NOT NULL, seq INTEGER NOT NULL, cycle INTEGER NOT NULL, innings INTEGER NOT NULL, over_no INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(match_id,seq));
    CREATE INDEX IF NOT EXISTS balls_over ON balls(match_id,cycle,innings,over_no);
    CREATE TABLE IF NOT EXISTS predictions(id INTEGER PRIMARY KEY, match_id TEXT NOT NULL, cycle INTEGER NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), innings INTEGER NOT NULL, over_no INTEGER NOT NULL, bucket TEXT NOT NULL, points INTEGER, UNIQUE(match_id,cycle,user_id,innings,over_no));
    CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY, match_id TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), text TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS chat_rate ON chat(user_id,created_at);
  `);
  db.prepare('INSERT OR IGNORE INTO match_state VALUES (?,?)').run('demo', JSON.stringify(initialState()));
  return db;
}
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {const result=fn(); db.exec('COMMIT'); return result;}
  catch(error){db.exec('ROLLBACK'); throw error;}
}
