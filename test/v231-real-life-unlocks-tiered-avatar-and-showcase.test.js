'use strict';

/**
 * FOG Portal v231 — Server-Authoritative Real-Life + Digital 5-Tier Claimable Unlocks,
 * Expanded Avatar Wardrobe ("Try On" + Claim), Tappable Avatar Showcase Cards,
 * Exact 31 Koinonia Tables & fog-portal-v250 Parity
 * test/v231-real-life-unlocks-tiered-avatar-and-showcase.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const {
    UNLOCK_TIERS,
    UNLOCK_MILESTONES
} = require('../lib/koinonia-unlocks');
const {
    AVATAR_EXTENDED_ROBE_COLORS,
    AVATAR_EXTENDED_ACCESSORIES,
    AVATAR_HEADWEAR_IDS,
    AVATAR_BACK_GEAR_IDS,
    AVATAR_AURA_IDS
} = require('../lib/koinonia-schema');
const KoinoniaAvatar = require('../public/js/koinonia-avatar.js');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function closeDatabase(db) {
    return new Promise((resolve, reject) => {
        db.close((err) => (err ? reject(err) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor() {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = '127.0.0.1';
        this.encrypted = false;
        this.chunks = [];
    }
    _read() {}
    _write(chunk, encoding, callback) {
        this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
        callback();
    }
    destroy() {
        return this;
    }
}

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test' };
        for (const [k, v] of Object.entries(headers)) {
            req.headers[k.toLowerCase()] = v;
        }
        if (cookie) req.headers.cookie = cookie;

        let payloadBuf = null;
        if (body !== undefined) {
            payloadBuf = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuf.length);
        }

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);

        const bodyBuffers = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        const finishResponse = () => {
            if (settled) return;
            settled = true;
            const buffer = Buffer.concat(bodyBuffers);
            const text = buffer.toString('utf8');
            let json = null;
            try {
                json = JSON.parse(text);
            } catch (_err) {
                json = null;
            }
            const responseHeaders = {};
            const rawHeaders = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [hk, hv] of Object.entries(rawHeaders)) {
                responseHeaders[hk.toLowerCase()] = hv;
            }
            resolve({ status: res.statusCode, headers: responseHeaders, json, text });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            originalWrite(chunk, encoding, callback);
            return true;
        };
        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            const result = originalEnd(chunk, encoding, callback);
            finishResponse();
            return result;
        };
        res.once('finish', finishResponse);
        res.once('error', (err) => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        app(req, res, (err) => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else {
                    res.statusCode = 404;
                    resolve({ status: 404, headers: {}, json: null, text: '' });
                }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function assertZeroPii(payload, piiTokens, label) {
    const serialized = JSON.stringify(payload || {});
    for (const token of piiTokens) {
        assert.equal(serialized.includes(token), false, `${label}: must NEVER leak PII token "${token}"`);
    }
}

function createMockThree() {
    let createdGeos = 0;
    let disposedGeos = 0;
    let createdMats = 0;
    let disposedMats = 0;

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
    }
    class MockColor {
        constructor(hex = 0xffffff) { this.hex = hex; }
        setHex(hex) { this.hex = hex; return this; }
        set(val) { this.hex = val; return this; }
    }
    class Obj3D {
        constructor() {
            this.name = '';
            this.position = new Vec3();
            this.rotation = new Vec3();
            this.scale = new Vec3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.userData = {};
            this.visible = true;
        }
        add(...items) {
            for (const item of items) {
                if (!item) continue;
                item.parent = this;
                this.children.push(item);
            }
            return this;
        }
        traverse(cb) {
            cb(this);
            for (const child of this.children) {
                if (child && typeof child.traverse === 'function') child.traverse(cb);
            }
        }
    }
    class MockGeo {
        constructor() {
            createdGeos += 1;
            this.disposed = false;
        }
        dispose() {
            assert.equal(this.disposed, false, 'Geometry must not be double-disposed');
            this.disposed = true;
            disposedGeos += 1;
        }
    }
    class MockMat {
        constructor(opts = {}) {
            createdMats += 1;
            this.disposed = false;
            Object.assign(this, opts);
            this.color = new MockColor(opts.color !== undefined ? opts.color : 0xffffff);
        }
        dispose() {
            assert.equal(this.disposed, false, 'Material must not be double-disposed');
            this.disposed = true;
            disposedMats += 1;
        }
    }
    class MockMesh extends Obj3D {
        constructor(geometry, material) {
            super();
            this.geometry = geometry;
            this.material = material;
        }
    }

    return {
        THREE: {
            Group: Obj3D,
            Object3D: Obj3D,
            Mesh: MockMesh,
            CylinderGeometry: MockGeo,
            SphereGeometry: MockGeo,
            BoxGeometry: MockGeo,
            ConeGeometry: MockGeo,
            TorusGeometry: MockGeo,
            OctahedronGeometry: MockGeo,
            DodecahedronGeometry: MockGeo,
            MeshStandardMaterial: MockMat
        },
        stats: () => ({ createdGeos, disposedGeos, createdMats, disposedMats })
    };
}

async function createIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v231-unlocks-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(ROOT, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(ROOT, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.cp(
            path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'),
            path.join(temporaryRoot, 'public', 'js', 'koinonia-avatar.js')
        );
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(path.join(ROOT, 'public', directory), path.join(temporaryRoot, 'public', directory), { recursive: true });
        }

        const nodeModulesDir = path.join(ROOT, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(ROOT, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    app,',
            '    db,',
            '    sessionStore,',
            '    legalAcceptanceStore,',
            '    ready: applyDeterministicRuntimeMigration()',
            '};'
        ].join('\n');
        const isolatedSource = serverSource
            .replace('void runDatabaseBackup();', 'void Promise.resolve();')
            .replace(
                'setInterval(() => { void runDatabaseBackup(); }, 1000 * 60 * 60);',
                'setInterval(() => {}, 1000 * 60 * 60).unref();'
            )
            .replace(
                "cron.schedule('0 9 * * 1',",
                "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"
            )
            .replace('startServerAfterRuntimeSchemaReady();', exportHook);

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        let seq = 0;
        async function createMemberSession({ name, username, permissions = [] }) {
            seq += 1;
            const qrCode = `FOG-SECRET-V231-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-v231.test`;
            const mobile = `0917888${String(1000 + seq)}`;
            const birthday = '2004-08-14';
            const parentsName = `Guardian V231 ${seq}`;

            const yRes = await runSql(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    19,
                    email,
                    mobile,
                    birthday,
                    parentsName,
                    qrCode,
                    'secret-hash-v231',
                    'data:image/png;base64,iVBORw0KGgo=',
                    'Committed Member',
                    '2026-10-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await runSql(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-pass-v231', JSON.stringify(permissions), youthId, '2026-10-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v231-${username}-${Date.now()}-${seq}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });

            return {
                userId,
                youthId,
                username,
                name,
                cookie: `koinonia_session=${sessionId}`,
                piiTokens: [email, mobile, birthday, parentsName, qrCode, 'secret-hash-v231']
            };
        }

        return {
            app: application.app,
            db: application.db,
            request: (pathname, opts) => dispatchExpressRequest(application.app, pathname, opts),
            createMemberSession,
            async cleanup() {
                if (application && application.app && application.app.locals && application.app.locals.emberHavenCoop) {
                    application.app.locals.emberHavenCoop.destroy();
                }
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                for (const key of Object.keys(require.cache)) {
                    if (key.startsWith(temporaryRoot)) {
                        delete require.cache[key];
                    }
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
            }
        };
    } catch (err) {
        if (application && application.db) await closeDatabase(application.db).catch(() => {});
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw err;
    }
}

test('v231 — Real-Life Unlocks, 5-Tier Value Ladder, Expanded Wardrobe & Avatar Showcase Card', async (t) => {
    const ctx = await createIsolatedApp();
    t.after(async () => {
        await ctx.cleanup();
    });

    const memberA = await ctx.createMemberSession({ name: 'Joshua Mendoza', username: 'joshua_v231' });
    const memberB = await ctx.createMemberSession({ name: 'Grace Villanueva', username: 'grace_v231' });
    const memberIncog = await ctx.createMemberSession({ name: 'Quiet Mateo', username: 'mateo_v231' });
    const allPii = [...memberA.piiTokens, ...memberB.piiTokens, ...memberIncog.piiTokens];

    // -----------------------------------------------------------------------
    // 1. 5-Tier Unlock Engine & Real-Life > Digital Value Hierarchy Proof
    // -----------------------------------------------------------------------
    await t.test('1. 5-Tier Value Ladder Hierarchy, SQLite Milestone Computation, Claim Guard & Avatar Lock Enforcement', async () => {
        // Strict 5-Tier value hierarchy: every Real-Life Gatherer/Steward/Legend item strictly outranks every Digital Keepsake
        assert.deepEqual(Object.keys(UNLOCK_TIERS), ['starter', 'digital_keepsake', 'gatherer', 'steward', 'legend']);
        const digitalMilestones = UNLOCK_MILESTONES.filter((m) => m.tier === 'digital_keepsake');
        const realLifeMilestones = UNLOCK_MILESTONES.filter((m) => ['gatherer', 'steward', 'legend'].includes(m.tier));
        assert.ok(digitalMilestones.length >= 4, 'Expected at least 4 Digital Keepsake milestones');
        assert.ok(realLifeMilestones.length >= 12, 'Expected real-life Gatherer, Steward & Legend milestones');

        const maxDigitalValue = Math.max(...digitalMilestones.map((m) => m.value));
        const minRealLifeValue = Math.min(...realLifeMilestones.map((m) => m.value));
        assert.ok(
            minRealLifeValue > maxDigitalValue,
            `Every Real-Life tier (${minRealLifeValue}) MUST strictly outrank every Digital Keepsake (${maxDigitalValue})`
        );

        const maxGatherer = Math.max(...UNLOCK_MILESTONES.filter((m) => m.tier === 'gatherer').map((m) => m.value));
        const minSteward = Math.min(...UNLOCK_MILESTONES.filter((m) => m.tier === 'steward').map((m) => m.value));
        const maxSteward = Math.max(...UNLOCK_MILESTONES.filter((m) => m.tier === 'steward').map((m) => m.value));
        const minLegend = Math.min(...UNLOCK_MILESTONES.filter((m) => m.tier === 'legend').map((m) => m.value));
        assert.ok(minSteward > maxGatherer, 'Steward must strictly outrank Gatherer');
        assert.ok(minLegend > maxSteward, 'Legend must strictly outrank Steward');

        // Seed real SQLite Portal + Koinonia records for memberA:
        // - 3 real-life gatherings attended (1 pre-registered & checked in early)
        // - 1 event role served (event_roles)
        // - 1 ministry membership (ministry_members)
        // - 1 Fire Circle membership (small_groups + small_group_members)
        // - TorchLabs tester access (koinonia_user_access)
        // - Digital: 1 story rescue completion, 3 dawnbreak days, Sports Fest Gold, Summit Gold
        const evIds = [];
        for (let i = 1; i <= 3; i += 1) {
            const ev = await runSql(
                ctx.db,
                `INSERT INTO events (name, event_date, time_start, venue, created_at) VALUES (?, ?, ?, ?, ?)`,
                [`Saturday GiG #${i}`, `2026-10-0${i}`, '16:00', 'FOG Center', '2026-10-01 08:00:00']
            );
            evIds.push(ev.lastID);
            await runSql(
                ctx.db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, ?, ?)`,
                [memberA.youthId, ev.lastID, i === 1 ? 0 : 1, `2026-10-0${i} 15:50:00`]
            );
        }
        await runSql(
            ctx.db,
            `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, ?)`,
            [memberA.youthId, evIds[0], '2026-09-28 12:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name, assigned_at) VALUES (?, ?, ?, ?)`,
            [evIds[0], memberA.youthId, 'Host', '2026-10-01 08:00:00']
        );
        const minRes = await runSql(
            ctx.db,
            `INSERT INTO ministries (name, description, created_at) VALUES (?, ?, ?)`,
            ['Levites', 'Worship & Arts', '2026-10-01 08:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO ministry_members (ministry_id, youth_id, role, assigned_at) VALUES (?, ?, ?, ?)`,
            [minRes.lastID, memberA.youthId, 'Member', '2026-10-01 08:00:00']
        );
        const grpRes = await runSql(
            ctx.db,
            `INSERT INTO small_groups (name, leader_id, group_type, created_at) VALUES (?, ?, ?, ?)`,
            ['Ember Fire Circle', memberB.youthId, 'fire_circle', '2026-10-01 08:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO small_group_members (group_id, youth_id, joined_at) VALUES (?, ?, ?)`,
            [grpRes.lastID, memberA.youthId, '2026-10-01 08:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO koinonia_user_access (youth_id, scopes_json, note, updated_at) VALUES (?, ?, ?, ?)`,
            [memberA.youthId, JSON.stringify({ preview_coming_soon: true }), 'Founding beta tester', '2026-10-01 08:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO koinonia_story_progress (youth_id, story_slug, completions, bronze_unlocked, last_played_at) VALUES (?, ?, ?, ?, ?)`,
            [memberA.youthId, 'good-samaritan', 1, 1, '2026-10-02 10:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO koinonia_season_progress (season_slug, actor_type, youth_id, started_date, highest_completed_day, completed_days_json, created_at, updated_at)
             VALUES ('jan-2027-dawnbreak', 'member', ?, '2026-10-01', 3, '[1,2,3]', '2026-10-01 08:00:00', '2026-10-03 08:00:00')`,
            [memberA.youthId]
        );
        await runSql(
            ctx.db,
            `INSERT INTO koinonia_sports_fest_scores (sport_slug, actor_type, youth_id, best_score, medal, updated_at)
             VALUES ('hoops', 'member', ?, 135, 'gold', '2026-10-03 08:00:00')`,
            [memberA.youthId]
        );
        await runSql(
            ctx.db,
            `INSERT INTO koinonia_summit_scores (course_slug, tier, actor_type, youth_id, best_ms, best_falls, medal, updated_at)
             VALUES ('sky-ridge-run', 'master', 'member', ?, 41000, 0, 'gold', '2026-10-03 08:00:00')`,
            [memberA.youthId]
        );

        // Fetch GET /api/koinonia/unlocks
        const unauthRes = await ctx.request('/api/koinonia/unlocks');
        assert.equal(unauthRes.status, 401);

        const unlocksRes = await ctx.request('/api/koinonia/unlocks', { cookie: memberA.cookie });
        assert.equal(unlocksRes.status, 200);
        assert.ok(String(unlocksRes.headers['cache-control'] || '').includes('no-store'));
        assertZeroPii(unlocksRes.json, allPii, 'GET /api/koinonia/unlocks');

        assert.equal(unlocksRes.json.realLifeCounts.attendedEvents, 3);
        assert.equal(unlocksRes.json.realLifeCounts.preRegCheckedIn, 1);
        assert.equal(unlocksRes.json.realLifeCounts.servedEvents, 1);
        assert.equal(unlocksRes.json.realLifeCounts.ministriesCount, 1);
        assert.equal(unlocksRes.json.realLifeCounts.fireCirclesCount, 1);

        const expectedUnclaimed = [
            'story-seeker', 'harbor-voyager', 'court-striker', 'ridge-runner',
            'first-spark', 'early-bird', 'promise-keeper', 'harbor-regular',
            'circle-keeper', 'servants-heart', 'crew-builder', 'torchlabs-founder'
        ];
        for (const slug of expectedUnclaimed) {
            assert.ok(unlocksRes.json.unclaimedSlugs.includes(slug), `Expected ${slug} to be earned & claimable`);
        }
        assert.equal(unlocksRes.json.unclaimedSlugs.includes('faithful-flame'), false, '5+ gatherings not earned yet (only 3)');
        assert.equal(unlocksRes.json.unclaimedSlugs.includes('torchbearer-veteran'), false, '20+ gatherings not earned yet');

        // Attempting to equip earned-but-UNCLAIMED gear returns HTTP 403 ITEM_LOCKED
        const lockedBeforeClaim = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { robeColor: 'coastal-navy' }
        });
        assert.equal(lockedBeforeClaim.status, 403);
        assert.equal(lockedBeforeClaim.json.error, 'ITEM_LOCKED');

        // Attempting to equip totally unearned Legend gear returns HTTP 403 ITEM_LOCKED
        const lockedUnearned = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { backGear: 'ceremonial-cape' }
        });
        assert.equal(lockedUnearned.status, 403);
        assert.equal(lockedUnearned.json.error, 'ITEM_LOCKED');

        // Attempting to claim a spoofed unearned milestone returns HTTP 403 MILESTONE_NOT_EARNED
        const spoofClaim = await ctx.request('/api/koinonia/unlocks/claim', {
            method: 'POST',
            cookie: memberA.cookie,
            body: { slug: 'torchbearer-veteran' }
        });
        assert.equal(spoofClaim.status, 403);
        assert.equal(spoofClaim.json.error, 'MILESTONE_NOT_EARNED');

        // Invalid slug returns HTTP 400 INVALID_UNLOCK_SLUG
        const badSlugClaim = await ctx.request('/api/koinonia/unlocks/claim', {
            method: 'POST',
            cookie: memberA.cookie,
            body: { slug: 'holiness-score-9000' }
        });
        assert.equal(badSlugClaim.status, 400);
        assert.equal(badSlugClaim.json.error, 'INVALID_UNLOCK_SLUG');

        // Claim earned milestones -> HTTP 200 & persisted into koinonia_avatars.claims_json
        for (const slug of ['harbor-regular', 'crew-builder', 'torchlabs-founder']) {
            const cRes = await ctx.request('/api/koinonia/unlocks/claim', {
                method: 'POST',
                cookie: memberA.cookie,
                headers: { 'X-Idempotency-Key': `claim-${slug}-${Date.now()}` },
                body: { slug }
            });
            assert.equal(cRes.status, 200);
            assert.equal(cRes.json.ok, true);
            assert.ok(cRes.json.claimedNow.includes(slug));
        }

        const avRow = await getSql(ctx.db, `SELECT claims_json FROM koinonia_avatars WHERE youth_id = ?`, [memberA.youthId]);
        const savedClaims = JSON.parse(avRow.claims_json);
        assert.ok(savedClaims.includes('harbor-regular') && savedClaims.includes('crew-builder') && savedClaims.includes('torchlabs-founder'));

        // Equip claimed real-life gear + pin up to 3 claimed badges -> HTTP 200!
        const equipRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': `equip-v231-${Date.now()}` },
            body: {
                robeColor: 'coastal-navy',
                hairStyle: 'short',
                hairColor: 'warm-black',
                skinTone: 'tone-3',
                accessory: 'stage-mic',
                headwear: 'spark-visor',
                backGear: 'steward-sash',
                aura: 'none',
                pinnedBadges: ['torchlabs-founder', 'crew-builder', 'harbor-regular'],
                hideBadges: false
            }
        });
        assert.equal(equipRes.status, 200);
        assert.equal(equipRes.json.avatar.robeColor, 'coastal-navy');
        assert.equal(equipRes.json.avatar.accessory, 'stage-mic');
        assert.equal(equipRes.json.extras.headwear, 'spark-visor');
        assert.equal(equipRes.json.extras.backGear, 'steward-sash');
        assert.deepEqual(equipRes.json.extras.pinnedBadges, ['torchlabs-founder', 'crew-builder', 'harbor-regular']);
        assert.equal(equipRes.json.showcase.highestTitle, 'TorchLabs Founder');

        // Free-text key still blocked with HTTP 400 INVALID_AVATAR_OPTION
        const freeTextBlocked = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { robeColor: 'coastal-navy', customBio: 'No free text allowed' }
        });
        assert.equal(freeTextBlocked.status, 400);
        assert.equal(freeTextBlocked.json.error, 'INVALID_AVATAR_OPTION');
    });

    // -----------------------------------------------------------------------
    // 2. Presence Showcase Carry-Over, Humility Controls & Exact 31 Tables Proof
    // -----------------------------------------------------------------------
    await t.test('2. Presence Showcase Carry-Over, hideBadges Humility Toggle, Incognito Exclusion & Exact 31 Tables', async () => {
        // Set Member A's safe IGN
        await ctx.request('/api/koinonia/alias', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { alias: 'JoshPH' }
        });

        // Member A & Member B join live presence; Member C enables Matthew 6 incognito
        assert.equal((await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: memberA.cookie, body: { seatIndex: 1, state: 'seated' } })).status, 200);
        assert.equal((await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: memberB.cookie, body: { seatIndex: 2, state: 'seated' } })).status, 200);
        assert.equal((await ctx.request('/api/koinonia/preferences', { method: 'PUT', cookie: memberIncog.cookie, body: { incognito_mode: true } })).status, 200);
        assert.equal((await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: memberIncog.cookie, body: { seatIndex: 3, state: 'seated' } })).status, 200);

        const poll1 = await ctx.request('/api/koinonia/presence', { cookie: memberB.cookie });
        assert.equal(poll1.status, 200);
        assertZeroPii(poll1.json, allPii, 'GET /api/koinonia/presence');

        const aPeer = poll1.json.innerCircle.find((m) => m.youthId === memberA.youthId);
        assert.ok(aPeer, 'Member A must appear in innerCircle');
        assert.equal(aPeer.firstName, 'JoshPH');
        assert.deepEqual(Object.keys(aPeer.avatar).sort(), ['accessory', 'hairColor', 'hairStyle', 'robeColor', 'skinTone']);
        assert.equal(aPeer.avatarExtras.headwear, 'spark-visor');
        assert.equal(aPeer.avatarExtras.backGear, 'steward-sash');
        assert.ok(aPeer.showcase, 'Presence entry must carry public-safe showcase');
        assert.equal(aPeer.showcase.hideBadges, false);
        assert.equal(aPeer.showcase.highestTitle, 'TorchLabs Founder');
        assert.equal(aPeer.showcase.attendedEvents, 3);
        assert.equal(aPeer.showcase.servedEvents, 1);
        assert.equal(aPeer.showcase.pinnedBadges.length, 3);

        // Incognito member C MUST stay hidden
        const seenIds = new Set([
            ...poll1.json.innerCircle.map((m) => m.youthId),
            ...poll1.json.outerCrowd.map((m) => m.youthId),
            ...poll1.json.roster.map((m) => m.youthId)
        ]);
        assert.equal(seenIds.has(memberIncog.youthId), false, 'Matthew 6 incognito member must stay excluded from presence');

        // Enable Leader Badge Visibility Policy (v235 default OFF) before testing Member A hideBadges: true humility toggle
        await runSql(ctx.db, `UPDATE koinonia_screentime_settings SET allow_hide_badges = 1 WHERE id = 1`);

        // Member A enables hideBadges: true humility toggle -> showcase clears immediately in presence
        const hideRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { hideBadges: true }
        });
        assert.equal(hideRes.status, 200);
        assert.equal(hideRes.json.showcase.hideBadges, true);
        assert.equal(hideRes.json.showcase.highestTitle, null);
        assert.deepEqual(hideRes.json.showcase.pinnedBadges, []);
        assert.equal(hideRes.json.showcase.attendedEvents, null);

        const poll2 = await ctx.request('/api/koinonia/presence', { cookie: memberB.cookie });
        const aPeerHidden = poll2.json.innerCircle.find((m) => m.youthId === memberA.youthId);
        assert.ok(aPeerHidden && aPeerHidden.showcase);
        assert.equal(aPeerHidden.showcase.hideBadges, true);
        assert.equal(aPeerHidden.showcase.highestTitle, null);
        assert.deepEqual(aPeerHidden.showcase.pinnedBadges, []);
        assert.equal(aPeerHidden.showcase.attendedEvents, null);
        assert.equal(aPeerHidden.showcase.servedEvents, null);

        // GET /api/koinonia/mirror hydrates extras & showcase with zero PII
        const mirrorRes = await ctx.request('/api/koinonia/mirror', { cookie: memberA.cookie });
        assert.equal(mirrorRes.status, 200);
        assert.ok(mirrorRes.json.extras && mirrorRes.json.showcase);
        assert.equal(mirrorRes.json.showcase.hideBadges, true);
        assertZeroPii(mirrorRes.json, allPii, 'GET /api/koinonia/mirror');

        // Exact 31 koinonia_* SQLite tables + 3 additive columns on koinonia_avatars
        const koinoniaTables = await allSql(
            ctx.db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        );
        assert.equal(koinoniaTables.length, 31, `Expected exact 31 koinonia_* tables, found ${koinoniaTables.length}`);

        const avatarCols = await allSql(ctx.db, `PRAGMA table_info(koinonia_avatars)`);
        const colNames = new Set(avatarCols.map((c) => c.name));
        assert.ok(colNames.has('extras_json'), 'koinonia_avatars must have extras_json');
        assert.ok(colNames.has('claims_json'), 'koinonia_avatars must have claims_json');
        assert.ok(colNames.has('room_frames_json'), 'koinonia_avatars must have room_frames_json');
    });

    // -----------------------------------------------------------------------
    // 3. Expanded Avatar Renderer, Wardrobe "Try On" & Parity Proof
    // -----------------------------------------------------------------------
    await t.test('3. Expanded Avatar Renderer (Build + Clean Dispose), Wardrobe & Showcase Hooks, SW/FAQ v231 & v189 CSS Guardrail', async () => {
        const mock = createMockThree();
        const group = KoinoniaAvatar.buildAvatarParts(mock.THREE, {
            robeColor: 'coastal-navy',
            hairStyle: 'short',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'scroll-charm',
            headwear: 'harbor-beanie',
            backGear: 'woven-scarf',
            aura: 'soft-ember'
        });

        for (const robeColor of AVATAR_EXTENDED_ROBE_COLORS) {
            KoinoniaAvatar.applyAvatarAppearance(group, mock.THREE, { robeColor, accessory: 'none', headwear: 'none', backGear: 'none', aura: 'none' });
            assert.equal(group.userData.koinoniaAvatar.config.robeColor, robeColor);
            assert.ok(/^#[0-9A-F]{6}$/i.test(KoinoniaAvatar.getRobeHex(robeColor)));
        }
        for (const accessory of AVATAR_EXTENDED_ACCESSORIES) {
            KoinoniaAvatar.applyAvatarAppearance(group, mock.THREE, { robeColor: 'ember-orange', accessory, headwear: 'none', backGear: 'none', aura: 'none' });
            assert.equal(group.userData.koinoniaAvatar.config.accessory, accessory);
        }
        for (const headwear of AVATAR_HEADWEAR_IDS) {
            KoinoniaAvatar.applyAvatarAppearance(group, mock.THREE, { robeColor: 'ember-orange', accessory: 'none', headwear, backGear: 'none', aura: 'none' });
            assert.equal(group.userData.koinoniaAvatar.config.headwear, headwear);
        }
        for (const backGear of AVATAR_BACK_GEAR_IDS) {
            KoinoniaAvatar.applyAvatarAppearance(group, mock.THREE, { robeColor: 'ember-orange', accessory: 'none', headwear: 'none', backGear, aura: 'none' });
            assert.equal(group.userData.koinoniaAvatar.config.backGear, backGear);
        }
        for (const aura of AVATAR_AURA_IDS) {
            KoinoniaAvatar.applyAvatarAppearance(group, mock.THREE, { robeColor: 'ember-orange', accessory: 'none', headwear: 'none', backGear: 'none', aura });
            assert.equal(group.userData.koinoniaAvatar.config.aura, aura);
        }

        KoinoniaAvatar.disposeAvatarParts(group);
        const s = mock.stats();
        assert.ok(s.createdGeos > 0 && s.createdMats > 0);
        assert.equal(s.disposedGeos, s.createdGeos, 'All created geometries across expanded wardrobe must dispose cleanly');
        assert.equal(s.disposedMats, s.createdMats, 'All created materials across expanded wardrobe must dispose cleanly');

        // Frontend UI hooks & hygiene in ember-haven-3d.js
        const [ehJs, ehCss, sw, indexHtml, playHtml, playJoinHtml, faqHtml, faqJs] = await Promise.all([
            fsp.readFile(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'play.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'play-join.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8')
        ]);

        assert.ok(ehJs.includes('data-eh-claim-banner="1"'), 'Wardrobe must include claimable reward banner');
        assert.ok(ehJs.includes('data-eh-claim-unlock-all="1"'), 'Wardrobe must include 1-tap Claim All button');
        assert.ok(ehJs.includes('data-eh-avatar-lock-strip="1"'), 'Wardrobe must include Try-On locked preview strip');
        assert.ok(ehJs.includes('data-eh-open-upcoming-events="1"'), 'Locked strip must include 1-Tap Upcoming Events CTA');
        assert.ok(ehJs.includes('data-eh-toggle-pin-badge='), 'Badges tab must support pinning up to 3 claimed badges');
        assert.ok(ehJs.includes('data-eh-toggle-hide-badges="1"'), 'Settings must mirror Hide My Badges & Counts toggle');
        assert.ok(ehJs.includes('data-eh-avatar-showcase="1"'), 'Greet popover & peer modal must render Avatar Showcase Card');
        assert.ok(ehJs.includes('data-eh-showcase-badge='), 'Showcase card must support tap-to-explain badge tooltips');
        assert.ok(ehJs.includes("fetch('/api/koinonia/unlocks'"), 'Engine must fetch /api/koinonia/unlocks');
        assert.ok(ehJs.includes("fetch('/api/koinonia/unlocks/claim'"), 'Engine must post /api/koinonia/unlocks/claim');
        assert.equal(/\bon(?:click|change|input|submit)=/i.test(ehJs), false, 'ember-haven-3d.js must have zero inline handlers');

        // SW & Asset v231 Parity
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v250';"), 'public/sw.js must use fog-portal-v250');
        assert.equal(sw.includes('?v=230'), false, 'public/sw.js must have zero stale ?v=230 refs');
        assert.equal(indexHtml.includes('?v=230'), false, 'public/index.html must have zero stale ?v=230 refs');
        assert.equal(playHtml.includes('?v=230'), false, 'public/play.html must have zero stale ?v=230 refs');
        assert.equal(playJoinHtml.includes('?v=230'), false, 'public/play-join.html must have zero stale ?v=230 refs');
        assert.ok(indexHtml.includes('/js/koinonia-avatar.js?v=250'), 'index.html must reference koinonia-avatar.js?v=250');

        const jsDir = path.join(ROOT, 'public', 'js');
        for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
            const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
            assert.equal(src.includes('?v=230'), false, `public/js/${f} must have zero stale ?v=230 refs`);
        }

        // FAQ v231 parity + Clean Copy Rule (zero unnecessary "3D" labels in new v231 FAQ guide)
        assert.equal(FAQ_ASSET_VERSION, '250', 'FAQ_ASSET_VERSION must be 231');
        assert.ok(faqJs.includes('?v=250'), 'public/faq/faq.js must reference ?v=250');
        assert.ok(faqHtml.includes('Synced · v250'), 'public/faq/index.html must show Synced · v250');
        assert.ok(faqHtml.includes('growth-koinonia-real-life-unlocks-and-showcase'), 'FAQ must include Real-Life Unlocks & Showcase guide');
        assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');

        const newGuideIdx = faqHtml.indexOf('id="growth-koinonia-real-life-unlocks-and-showcase"');
        const newGuideEnd = faqHtml.indexOf('</article>', newGuideIdx);
        const newGuideHtml = faqHtml.slice(newGuideIdx, newGuideEnd);
        assert.equal(/\b3D\b/i.test(newGuideHtml), false, 'New v231 FAQ guide must avoid unnecessary "3D" labels');
        assert.ok(newGuideHtml.includes('holiness score'), 'New v231 FAQ guide must state badges are never a holiness score');

        // v189 CSS guardrail intact
        const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
        assert.ok(landIdx > 0, 'ember-haven-3d.css must contain landscape media query');
        assert.equal(
            ehCss.slice(landIdx).includes('margin-left: auto'),
            false,
            'v189 CSS guardrail: zero margin-left: auto after landscape media query'
        );
    });
});
