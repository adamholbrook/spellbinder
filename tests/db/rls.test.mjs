// Database security tests. They load the real SQL files into an in-memory Postgres (PGlite),
// then act as different users to prove who can read and write what. No Supabase account needed.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const sql = f => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b", C = "00000000-0000-0000-0000-00000000000c";
let db;

/** Run a statement as a user ("anon" for signed out). Returns rows for selects, rows affected otherwise. */
async function as(uid, statement) {
  await db.exec(`reset role; set t.uid = '${uid === "anon" ? "" : uid}'; set role ${uid === "anon" ? "anon" : "authenticated"};`);
  const r = await db.query(statement);
  return /^\s*select/i.test(statement) ? r.rows.length : r.affectedRows;
}
const denied = (uid, statement) => assert.rejects(as(uid, statement), /permission denied|violates row-level security|violates check constraint|duplicate key/);

before(async () => {
  db = new PGlite();
  // A minimal stand-in for Supabase's auth schema and roles.
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;`);
  for (const f of ["setup.sql", "friends.sql", "games.sql"]) await db.exec(sql(f));
  await db.exec(`insert into auth.users values ('${A}'), ('${B}'), ('${C}')`);
  await as(A, `insert into cards values ('${A}', 'a1', '{}')`);
  await as(A, `insert into games(id, data) values ('g1', '{"players":[]}')`);
  await as(A, `insert into profiles(name) values ('Adam')`);
  await as(B, `insert into cards values ('${B}', 'b1', '{}')`);
  await as(B, `insert into profiles(name) values ('Ben')`);
});

test("people only see their own cards until someone shares", async () => {
  assert.equal(await as(B, `select * from cards where user_id = '${A}'`), 0);
  assert.equal(await as(A, `select * from cards`), 1);
});

test("display names are unique regardless of case, and can't contain markup", async () => {
  await denied(C, `insert into profiles(name) values ('ADAM')`);
  await denied(C, `insert into profiles(name) values ('<script>')`);
});

test("a share is one-way and read-only", async () => {
  assert.equal(await as(A, `insert into shares(viewer) values ('${B}')`), 1);
  assert.equal(await as(B, `select * from cards where user_id = '${A}'`), 1, "Ben can now read Adam's cards");
  assert.equal(await as(B, `select * from games where user_id = '${A}'`), 1, "and his games and decks");
  assert.equal(await as(B, `update cards set data = '{"x":1}' where user_id = '${A}'`), 0, "but can't change them");
  assert.equal(await as(B, `delete from cards where user_id = '${A}'`), 0, "or delete them");
  assert.equal(await as(B, `delete from games where user_id = '${A}'`), 0);
  await denied(B, `insert into cards values ('${A}', 'sneaky', '{}')`);
  assert.equal(await as(A, `select * from cards where user_id = '${B}'`), 0, "and Adam still can't see Ben's");
});

test("nobody can create a share on someone else's behalf, or with themselves", async () => {
  await denied(A, `insert into shares(owner, viewer) values ('${B}', '${A}')`);
  await denied(A, `insert into shares(viewer) values ('${A}')`);
});

test("a stranger sees nothing, and the viewer can walk away from a share", async () => {
  assert.equal(await as(C, `select * from cards`), 0);
  assert.equal(await as(C, `select * from shares`), 0);
  assert.equal(await as(B, `delete from shares where owner = '${A}'`), 1);
  assert.equal(await as(B, `select * from cards where user_id = '${A}'`), 0);
});

test("signed-out visitors can only call the keep-alive ping", async () => {
  await denied("anon", `select * from cards`);
  await denied("anon", `select * from profiles`);
  assert.equal(await as("anon", `select public.ping()`), 1);
});
