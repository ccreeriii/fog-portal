'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sqlite3 = require('sqlite3').verbose();
const { initializeAccountClaimSchema } = require('../lib/account-claim-security');
const {
    MEMBER_ACCESS_ACTIVATION_TTL_MS,
    hashMemberAccessActivationToken,
    initializeMemberAccessSchema,
    createMemberAccessStore
} = require('../lib/member-access-security');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function(error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => error ? reject(error) : resolve(row || null));
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows || []));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => database.close(error => error ? reject(error) : resolve()));
}

test('Member Access locator is stable and activation authority is short-lived, hash-only, and one-time',
    { concurrency: false }, async (t) => {
        const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'koinonia-member-access-store-'));
        const databasePath = path.join(temporaryRoot, 'member-access.db');
        const database = new sqlite3.Database(databasePath);
        let clock = 1_800_000_000_000;
        t.after(async () => {
            await closeDatabase(database);
            await fsp.rm(temporaryRoot, { recursive: true, force: true });
        });

        await initializeAccountClaimSchema(database);
        await initializeMemberAccessSchema(database);
        await initializeMemberAccessSchema(database);
        await run(database, 'CREATE TABLE mutation_probe (id INTEGER PRIMARY KEY, value TEXT)');
        const store = createMemberAccessStore({ database, now: () => clock });

        const first = await store.issueAccess({ youthId: 10, createdByUserId: 1 });
        assert.equal(first.created, true);
        assert.match(first.accessCode, /^[A-Za-z0-9_-]{43}$/);
        const repeated = await store.issueAccess({ youthId: 10, createdByUserId: 2 });
        assert.equal(repeated.created, false);
        assert.equal(repeated.accessCode, first.accessCode);
        assert.equal((await store.getActiveByCode(first.accessCode)).youthId, 10);

        const activation = await store.issueActivation({
            youthId: 10,
            sourceType: 'member_access',
            sourceId: first.id
        });
        assert.notEqual(activation.rawToken, first.accessCode);
        assert.equal(activation.expiresAt - activation.createdAt, MEMBER_ACCESS_ACTIVATION_TTL_MS);
        const persisted = await get(
            database,
            'SELECT token_hash FROM member_access_activation_tokens WHERE id = ?',
            [activation.id]
        );
        assert.equal(persisted.token_hash, hashMemberAccessActivationToken(activation.rawToken));
        assert.notEqual(persisted.token_hash, activation.rawToken);

        let mutationRuns = 0;
        const consumed = await store.consumeActivationWithMutation(
            { rawToken: activation.rawToken, consumedByUserId: 20 },
            async (authority, transaction) => {
                mutationRuns += 1;
                await transaction.run('INSERT INTO mutation_probe (id, value) VALUES (?, ?)', [
                    authority.id, 'committed'
                ]);
                return 'done';
            }
        );
        assert.equal(consumed.mutationResult, 'done');
        assert.equal((await get(database, 'SELECT value FROM mutation_probe WHERE id = ?', [activation.id])).value,
            'committed');
        assert.equal(await store.consumeActivationWithMutation(
            { rawToken: activation.rawToken, consumedByUserId: 20 },
            async () => { mutationRuns += 1; }
        ), null);
        assert.equal(mutationRuns, 1);

        const expiring = await store.issueActivation({
            youthId: 10,
            sourceType: 'member_access',
            sourceId: first.id
        });
        clock += MEMBER_ACCESS_ACTIVATION_TTL_MS;
        assert.equal(await store.getUsableActivation(expiring.rawToken), null);

        const beforeRotate = await store.issueActivation({
            youthId: 10,
            sourceType: 'member_access',
            sourceId: first.id
        });
        const rotated = await store.issueAccess({ youthId: 10, createdByUserId: 3, rotate: true });
        assert.equal(rotated.rotated, true);
        assert.notEqual(rotated.accessCode, first.accessCode);
        assert.equal(await store.getActiveByCode(first.accessCode), null);
        assert.equal(await store.getUsableActivation(beforeRotate.rawToken), null);

        const revokedActivation = await store.issueActivation({
            youthId: 10,
            sourceType: 'member_access',
            sourceId: rotated.id
        });
        assert.equal((await store.revokeAccess({ youthId: 10, revokedByUserId: 4 })).revoked, true);
        assert.equal(await store.getActiveByCode(rotated.accessCode), null);
        assert.equal(await store.getUsableActivation(revokedActivation.rawToken), null);

        const indexes = await all(database, "PRAGMA index_list('member_access_codes')");
        assert.ok(indexes.some(index => index.name === 'member_access_codes_one_active_idx' && index.unique === 1));
        const activationIndexes = await all(database, "PRAGMA index_list('member_access_activation_tokens')");
        assert.ok(activationIndexes.some(index => (
            index.name === 'member_access_activation_one_pending_idx' && index.unique === 1
        )));

        const persistedDatabase = await fsp.readFile(databasePath);
        for (const issued of [activation, expiring, beforeRotate, revokedActivation]) {
            assert.equal(persistedDatabase.includes(Buffer.from(issued.rawToken, 'utf8')), false);
        }
    });
