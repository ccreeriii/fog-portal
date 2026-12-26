'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const {
    NEW_FACILITATOR_COURSE_SLUG,
    RETURNING_FACILITATOR_COURSE_SLUG,
    initializeFogEquipSchema
} = require('../lib/fog-equip-schema');
const { getManilaTodayYmd } = require('../routes/embercare');

function shiftYmd(ymd, deltaDays) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d) + deltaDays * 24 * 60 * 60 * 1000);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => (error ? reject(error) : resolve(row || null)));
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, rawBody, headers = {} } = {}) {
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
        if (rawBody !== undefined) {
            payloadBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody);
            req.headers['content-length'] = String(payloadBuf.length);
        } else if (body !== undefined) {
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
            } catch {
                json = null;
            }
            resolve({
                status: res.statusCode,
                contentType: String(res.getHeader('content-type') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
                contentRange: String(res.getHeader('content-range') || ''),
                acceptRanges: String(res.getHeader('accept-ranges') || ''),
                contentLength: String(res.getHeader('content-length') || ''),
                contentDisposition: String(res.getHeader('content-disposition') || ''),
                buffer,
                json,
                text
            });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            originalWrite(chunk, encoding, callback);
            return true;
        };

        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            const result = originalEnd(chunk, encoding, callback);
            finishResponse();
            return result;
        };

        res.once('finish', finishResponse);
        res.once('error', err => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        app(req, res, err => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else {
                    res.statusCode = 404;
                    resolve({
                        status: 404,
                        contentType: '',
                        cacheControl: '',
                        contentRange: '',
                        acceptRanges: '',
                        contentLength: '',
                        contentDisposition: '',
                        buffer: Buffer.alloc(0),
                        json: null,
                        text: ''
                    });
                }
            }
        });

        // Push body asynchronously on next tick so stream listeners in handlers attach first
        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function buildFakeMp4Buffer(extraBytes = 128) {
    // Minimal valid MP4 header: [size:4][ftyp:4][isom:4][version:4] + payload
    const header = Buffer.from([
        0x00, 0x00, 0x00, 0x18,
        0x66, 0x74, 0x79, 0x70, // 'ftyp'
        0x69, 0x73, 0x6f, 0x6d, // 'isom'
        0x00, 0x00, 0x02, 0x00,
        0x69, 0x73, 0x6f, 0x6d,
        0x6d, 0x70, 0x34, 0x31
    ]);
    const payload = Buffer.alloc(extraBytes);
    for (let i = 0; i < extraBytes; i++) payload[i] = i % 251;
    return Buffer.concat([header, payload]);
}

function buildMultipartBody(boundary, fieldName, filename, mime, fileBuffer) {
    const preamble = Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\n` +
        `Content-Type: ${mime}\r\n\r\n`,
        'utf8'
    );
    const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
    return Buffer.concat([preamble, fileBuffer, epilogue]);
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-sprint3-equip-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'fog-equip.css'),
            path.join(temporaryRoot, 'public', 'css', 'fog-equip.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'embercare-roles.css'),
            path.join(temporaryRoot, 'public', 'css', 'embercare-roles.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-equip.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-equip.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'embercare.js'),
            path.join(temporaryRoot, 'public', 'js', 'embercare.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-pass.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-pass.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'sw.js'),
            path.join(temporaryRoot, 'public', 'sw.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'index.html'),
            path.join(temporaryRoot, 'public', 'index.html')
        );

        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        assert.ok(
            fs.existsSync(path.join(nodeModulesDir, 'express', 'package.json')),
            'repository node_modules must be installed'
        );
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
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
        assert.notEqual(isolatedSource, serverSource);

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        async function createUserSession({ name, username, permissions = [] }) {
            const qrCode = `QR-${username.toUpperCase()}`;
            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, qr_code, created_at) VALUES (?, ?, ?)`,
                [name, qrCode, '2026-01-01 10:00:00']
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at) VALUES (?, ?, ?, ?, ?)`,
                [username, 'hash-placeholder', JSON.stringify(permissions), youthId, '2026-01-01 10:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-${username}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });
            return {
                youthId,
                userId,
                username,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        return {
            temporaryRoot,
            app: application.app,
            db: application.db,
            createUserSession,
            request: (pathname, options) => dispatchExpressRequest(application.app, pathname, options),
            async close() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, {
                    recursive: true,
                    force: true,
                    maxRetries: 5,
                    retryDelay: 100
                }).catch(() => {});
            }
        };
    } catch (error) {
        if (application && application.db) {
            await closeDatabase(application.db).catch(() => {});
        }
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

test('Sprint 3 FOG Equip: Idempotent 2027 seeding & quiz answer keys never leak to learners', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const learner = await isolated.createUserSession({
            name: 'Hannah Learner',
            username: 'hannah.learner',
            permissions: []
        });

        // Re-running schema seeding must be 100% idempotent
        const secondSeed = await initializeFogEquipSchema(isolated.db);
        assert.equal(secondSeed.seededCourses, 0);
        assert.equal(secondSeed.seededModules, 0);

        const listRes = await isolated.request('/api/equip/courses', { cookie: learner.cookie });
        assert.equal(listRes.status, 200);
        assert.equal(listRes.json.success, true);
        assert.equal(listRes.json.can_manage, false);

        const newTrack = listRes.json.courses.find(c => c.slug === NEW_FACILITATOR_COURSE_SLUG);
        const retTrack = listRes.json.courses.find(c => c.slug === RETURNING_FACILITATOR_COURSE_SLUG);
        assert.ok(newTrack, '2027 Brand-New Facilitator track must be seeded');
        assert.ok(retTrack, '2027 Returning Facilitator Refresher track must be seeded');
        assert.equal(newTrack.module_count, 5, 'Brand-New track must have 5 seeded modules');
        assert.equal(retTrack.module_count, 3, 'Returning track must have 3 seeded modules');
        assert.equal(newTrack.track_type, 'new_facilitator');
        assert.equal(retTrack.track_type, 'returning_facilitator');

        // Learner detail must NEVER leak correctIndex
        const detailRes = await isolated.request(`/api/equip/courses/${newTrack.id}`, { cookie: learner.cookie });
        assert.equal(detailRes.status, 200);
        assert.equal(detailRes.json.modules.length, 5);
        assert.equal(
            detailRes.text.includes('correctIndex'),
            false,
            'Learner GET /api/equip/courses/:id must NEVER leak quiz correctIndex'
        );

        // Even if learner appends ?include_answers=1, correctIndex MUST still be stripped
        const sneakyRes = await isolated.request(`/api/equip/courses/${newTrack.id}?include_answers=1`, {
            cookie: learner.cookie
        });
        assert.equal(sneakyRes.status, 200);
        assert.equal(
            sneakyRes.text.includes('correctIndex'),
            false,
            'Non-admin learner must NEVER receive correctIndex even with include_answers=1'
        );
    } finally {
        await isolated.close();
    }
});

test('Sprint 3 FOG Equip: Anti-skip watch verification, quiz gating, once-only Growth XP & auto-certification', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const trainee = await isolated.createUserSession({
            name: 'Daniel Trainee',
            username: 'daniel.trainee',
            permissions: ['access_facilitator_trainee']
        });

        const coursesRes = await isolated.request('/api/equip/courses', { cookie: trainee.cookie });
        const newTrack = coursesRes.json.courses.find(c => c.slug === NEW_FACILITATOR_COURSE_SLUG);
        const retTrack = coursesRes.json.courses.find(c => c.slug === RETURNING_FACILITATOR_COURSE_SLUG);

        // Idempotent self-enrollment
        const e1 = await isolated.request(`/api/equip/courses/${newTrack.id}/enroll`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: {}
        });
        assert.equal(e1.status, 201);
        assert.equal(e1.json.already_enrolled, false);

        const e2 = await isolated.request(`/api/equip/courses/${newTrack.id}/enroll`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: {}
        });
        assert.equal(e2.status, 200);
        assert.equal(e2.json.already_enrolled, true);

        const newDetail = await isolated.request(`/api/equip/courses/${newTrack.id}`, { cookie: trainee.cookie });
        const videoMod = newDetail.json.modules.find(m => m.content_type === 'youtube');
        assert.ok(videoMod, 'Brand-New track must include the Alpha Youth YouTube video module');

        // Anti-Skip Guard: giant synthetic jump (delta_seconds: 500, duration spoof: 10) MUST be clamped
        const jumpRes = await isolated.request(`/api/equip/modules/${videoMod.id}/progress`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: {
                delta_seconds: 500,
                current_position: 295,
                duration_seconds: 10
            }
        });
        assert.equal(jumpRes.status, 200);
        assert.equal(jumpRes.json.progress.clamped, true, 'Synthetic 500s jump must be clamped');
        assert.ok(jumpRes.json.progress.watched_seconds <= 20, 'First heartbeat must be capped <= 20s');
        assert.equal(jumpRes.json.progress.watch_verified, 0, 'watch_verified must remain 0 after synthetic jump');

        // Quiz submission before watch_verified === 1 MUST fail with 400
        const blockedQuiz = await isolated.request(`/api/equip/modules/${videoMod.id}/quiz`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: { answers: [1, 0] }
        });
        assert.equal(blockedQuiz.status, 400);
        assert.match(blockedQuiz.json.error, /finish watching\/reading/i);

        // Legitimate incremental watch progress on a short 20s private video module unlocks quiz cleanly
        const shepherd = await isolated.createUserSession({
            name: 'Coach Lead',
            username: 'coach.lead.video',
            permissions: ['access_shepherd_lead']
        });
        const shortVidModRes = await isolated.request(`/api/equip/courses/${newTrack.id}/modules`, {
            method: 'POST',
            cookie: shepherd.cookie,
            body: {
                title: 'Quick 20s Welcome Clip',
                content_type: 'video_file',
                video_url: '/api/equip/media/welcome-clip.mp4',
                duration_seconds: 20,
                min_watch_pct: 85,
                xp_reward: 15,
                quiz: [
                    {
                        prompt: 'Did you watch the welcome clip?',
                        options: ['Yes, ready to host!', 'Skipped it'],
                        correctIndex: 0,
                        feedback: 'Awesome, let us go!'
                    }
                ]
            }
        });
        assert.equal(shortVidModRes.status, 201);
        const shortVidModId = shortVidModRes.json.module.id;

        const inc1 = await isolated.request(`/api/equip/modules/${shortVidModId}/progress`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: { delta_seconds: 12, current_position: 12 }
        });
        assert.equal(inc1.status, 200);
        assert.equal(inc1.json.progress.watch_verified, 0);

        const inc2 = await isolated.request(`/api/equip/modules/${shortVidModId}/progress`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: { delta_seconds: 5, current_position: 17 }
        });
        assert.equal(inc2.status, 200);
        assert.equal(inc2.json.progress.watch_pct, 85);
        assert.equal(inc2.json.progress.watch_verified, 1, 'Reaching 85% via incremental heartbeats must unlock quiz');

        const vidQuizPass = await isolated.request(`/api/equip/modules/${shortVidModId}/quiz`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: { answers: [0] }
        });
        assert.equal(vidQuizPass.status, 200);
        assert.equal(vidQuizPass.json.passed, true);
        assert.equal(vidQuizPass.json.xp_awarded_now, 15);

        // Now complete all 3 modules of Returning Refresher to verify reading verification,
        // once-only Growth XP awarding, and automatic course certification
        const retDetail = await isolated.request(`/api/equip/courses/${retTrack.id}`, { cookie: trainee.cookie });
        assert.equal(retDetail.status, 200);
        assert.equal(retDetail.json.modules.length, 3);

        // Correct answers for Returning Track M1=[1,1], M2=[1,0], M3=[1,2]
        const correctAnswersByIndex = [[1, 1], [1, 0], [1, 2]];
        let expectedTotalXp = 0;

        for (let i = 0; i < retDetail.json.modules.length; i++) {
            const mod = retDetail.json.modules[i];

            // Quiz before reading acknowledgement must fail with 400
            const preQuiz = await isolated.request(`/api/equip/modules/${mod.id}/quiz`, {
                method: 'POST',
                cookie: trainee.cookie,
                body: { answers: correctAnswersByIndex[i] }
            });
            assert.equal(preQuiz.status, 400);

            // Acknowledge reading guide
            const ackRes = await isolated.request(`/api/equip/modules/${mod.id}/progress`, {
                method: 'POST',
                cookie: trainee.cookie,
                body: { reading_acknowledged: true }
            });
            assert.equal(ackRes.status, 200);
            assert.equal(ackRes.json.progress.watch_verified, 1);

            // On Module 1, test failing attempt first (0 XP)
            if (i === 0) {
                const failRes = await isolated.request(`/api/equip/modules/${mod.id}/quiz`, {
                    method: 'POST',
                    cookie: trainee.cookie,
                    body: { answers: [0, 0] }
                });
                assert.equal(failRes.status, 200);
                assert.equal(failRes.json.passed, false);
                assert.equal(failRes.json.xp_awarded_now, 0);
                assert.ok(failRes.json.results[0].feedback.length > 0, 'Coaching feedback must be returned');
            }

            // Passing quiz submission
            const passRes = await isolated.request(`/api/equip/modules/${mod.id}/quiz`, {
                method: 'POST',
                cookie: trainee.cookie,
                body: { answers: correctAnswersByIndex[i] }
            });
            assert.equal(passRes.status, 200);
            assert.equal(passRes.json.passed, true);
            assert.equal(passRes.json.xp_awarded_now, mod.xp_reward);
            expectedTotalXp += mod.xp_reward;

            if (i < retDetail.json.modules.length - 1) {
                assert.equal(passRes.json.course_completed, false);
            } else {
                assert.equal(passRes.json.course_completed, true, 'Completing final module must complete course');
                assert.ok(passRes.json.certified_at, 'certified_at timestamp must be set upon course completion');
            }

            // Re-submitting passing quiz MUST NOT double-award XP
            const retryPass = await isolated.request(`/api/equip/modules/${mod.id}/quiz`, {
                method: 'POST',
                cookie: trainee.cookie,
                body: { answers: correctAnswersByIndex[i] }
            });
            assert.equal(retryPass.status, 200);
            assert.equal(retryPass.json.passed, true);
            assert.equal(retryPass.json.xp_awarded_now, 0, 'Re-submitting quiz must never double-award XP');
        }

        // Verify exact Growth XP in gamification_points & point_transactions (3 returning mods + 15 XP short video mod)
        const expectedWithShortVid = expectedTotalXp + 15;
        const gpRow = await get(
            isolated.db,
            `SELECT growth_xp, points FROM gamification_points WHERE youth_id = ?`,
            [trainee.youthId]
        );
        assert.ok(gpRow, 'gamification_points row must be populated');
        assert.equal(gpRow.growth_xp, expectedWithShortVid);
        assert.equal(gpRow.points, expectedWithShortVid);

        const txRows = await all(
            isolated.db,
            `SELECT * FROM point_transactions WHERE youth_id = ? AND type = 'growth'`,
            [trainee.youthId]
        );
        assert.equal(txRows.length, 4, 'Exactly 4 once-only growth XP transactions must be logged');

        // Verify enrollment row is marked completed with certified_at
        const enrollRow = await get(
            isolated.db,
            `SELECT status, certified_at FROM equip_enrollments WHERE course_id = ? AND youth_id = ?`,
            [retTrack.id, trainee.youthId]
        );
        assert.equal(enrollRow.status, 'completed');
        assert.ok(enrollRow.certified_at);
    } finally {
        await isolated.close();
    }
});

test('Sprint 3 FOG Equip: Private video upload, 401 auth gate, traversal block & 206 Range streaming', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const shepherd = await isolated.createUserSession({
            name: 'Shepherd Lead',
            username: 'shepherd.lead',
            permissions: ['access_shepherd_lead']
        });
        const learner = await isolated.createUserSession({
            name: 'Regular Member',
            username: 'regular.member',
            permissions: []
        });

        const mp4Bytes = buildFakeMp4Buffer(200);
        const boundary = '----FogEquipTestBoundary77';
        const mp4Multipart = buildMultipartBody(boundary, 'video', 'myalpha-training.mp4', 'video/mp4', mp4Bytes);

        // Non-admin upload must be 403
        const nonAdminUpload = await isolated.request('/api/equip/upload-video', {
            method: 'POST',
            cookie: learner.cookie,
            rawBody: mp4Multipart,
            headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` }
        });
        assert.equal(nonAdminUpload.status, 403);

        // Invalid disguised file (bad extension / fake magic bytes) must be rejected 400
        const badMultipart = buildMultipartBody(
            boundary,
            'video',
            'evil.exe',
            'application/octet-stream',
            Buffer.from('MZ fake executable payload')
        );
        const badUpload = await isolated.request('/api/equip/upload-video', {
            method: 'POST',
            cookie: shepherd.cookie,
            rawBody: badMultipart,
            headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` }
        });
        assert.equal(badUpload.status, 400);

        const fakeMp4Multipart = buildMultipartBody(
            boundary,
            'video',
            'spoofed.mp4',
            'video/mp4',
            Buffer.from('<html><script>alert(1)</script></html>')
        );
        const spoofUpload = await isolated.request('/api/equip/upload-video', {
            method: 'POST',
            cookie: shepherd.cookie,
            rawBody: fakeMp4Multipart,
            headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` }
        });
        assert.equal(spoofUpload.status, 400);

        // Legitimate Shepherd Lead MP4 upload succeeds
        const uploadRes = await isolated.request('/api/equip/upload-video', {
            method: 'POST',
            cookie: shepherd.cookie,
            rawBody: mp4Multipart,
            headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` }
        });
        assert.equal(uploadRes.status, 200);
        assert.equal(uploadRes.json.success, true);
        assert.ok(uploadRes.json.url.startsWith('/api/equip/media/'));
        const filename = uploadRes.json.filename;

        // Verify stored in private_uploads/equip and NOT inside public/
        const privatePath = path.join(isolated.temporaryRoot, 'private_uploads', 'equip', filename);
        assert.equal(fs.existsSync(privatePath), true, 'Uploaded video must reside in private_uploads/equip/');
        assert.equal(
            fs.existsSync(path.join(isolated.temporaryRoot, 'public', filename)),
            false,
            'Private training video must NEVER be stored in public/'
        );

        // Unauthenticated media request MUST return 401
        const unauthMedia = await isolated.request(uploadRes.json.url);
        assert.equal(unauthMedia.status, 401);

        // Path traversal attempts MUST be rejected (400)
        const trav1 = await isolated.request('/api/equip/media/..%2F..%2Fserver.js', { cookie: learner.cookie });
        assert.equal(trav1.status, 400);
        const trav2 = await isolated.request('/api/equip/media/.env.mp4', { cookie: learner.cookie });
        assert.equal(trav2.status, 400);

        // Authenticated Range request MUST stream 206 Partial Content
        const rangeRes = await isolated.request(uploadRes.json.url, {
            cookie: learner.cookie,
            headers: { Range: 'bytes=0-15' }
        });
        assert.equal(rangeRes.status, 206);
        assert.equal(rangeRes.contentType, 'video/mp4');
        assert.equal(rangeRes.acceptRanges, 'bytes');
        assert.equal(rangeRes.contentRange, `bytes 0-15/${mp4Bytes.length}`);
        assert.equal(rangeRes.contentLength, '16');
        assert.deepEqual(rangeRes.buffer, mp4Bytes.subarray(0, 16));

        // Authenticated full request returns 200 with exact bytes
        const fullRes = await isolated.request(uploadRes.json.url, { cookie: learner.cookie });
        assert.equal(fullRes.status, 200);
        assert.deepEqual(fullRes.buffer, mp4Bytes);
    } finally {
        await isolated.close();
    }
});

test('Sprint 3 FOG Equip: Admin RBAC, 1-click 2027 Form Sync, Facilitator Promotion & CSV formula safety', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const shepherd = await isolated.createUserSession({
            name: 'Shepherd Lead',
            username: 'shepherd.admin',
            permissions: ['access_shepherd_lead']
        });
        const trainee = await isolated.createUserSession({
            name: 'Marco Newcomer',
            username: 'marco.trainee',
            permissions: ['access_facilitator_trainee']
        });
        const returningMember = await isolated.createUserSession({
            name: 'Chloe Veteran',
            username: 'chloe.veteran',
            permissions: []
        });
        const formulaMember = await isolated.createUserSession({
            name: '=CMD|\' /C calc\'!A0',
            username: 'formula.member',
            permissions: []
        });

        // Ordinary member & Trainee MUST receive 403 on every Admin endpoint
        for (const actor of [returningMember, trainee]) {
            const mRes = await isolated.request('/api/equip/admin/matrix', { cookie: actor.cookie });
            assert.equal(mRes.status, 403);

            const sRes = await isolated.request('/api/equip/admin/sync-facilitator-form', {
                method: 'POST',
                cookie: actor.cookie,
                body: {}
            });
            assert.equal(sRes.status, 403);

            const pRes = await isolated.request('/api/equip/enrollments/1/promote', {
                method: 'POST',
                cookie: actor.cookie,
                body: {}
            });
            assert.equal(pRes.status, 403);

            const csvRes = await isolated.request('/api/equip/admin/export.csv', { cookie: actor.cookie });
            assert.equal(csvRes.status, 403);
        }

        // Seed 3 responses into 2027-facilitator-signup:
        // 1. new_facilitator linked by youth_id (Marco Newcomer)
        // 2. returning_facilitator matched case-insensitively by respondent_name (chloe veteran)
        // 3. unknown external guest (Unmatched Guest)
        const formRow = await get(isolated.db, `SELECT id FROM fog_forms WHERE slug = ?`, ['2027-facilitator-signup']);
        assert.ok(formRow, '2027-facilitator-signup form must exist');

        await run(
            isolated.db,
            `INSERT INTO fog_form_responses (form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [formRow.id, trainee.youthId, 'Marco Newcomer', 'new_facilitator', JSON.stringify({ full_name: 'Marco Newcomer' }), '2026-12-16 10:00:00']
        );
        await run(
            isolated.db,
            `INSERT INTO fog_form_responses (form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [formRow.id, null, '  chloe veteran  ', 'returning_facilitator', JSON.stringify({ full_name: 'Chloe Veteran' }), '2026-12-16 10:05:00']
        );
        await run(
            isolated.db,
            `INSERT INTO fog_form_responses (form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [formRow.id, null, 'Unmatched External Guest', 'new_facilitator', JSON.stringify({ full_name: 'Unmatched External Guest' }), '2026-12-16 10:10:00']
        );

        // 1-Click Sync by Shepherd Lead
        const sync1 = await isolated.request('/api/equip/admin/sync-facilitator-form', {
            method: 'POST',
            cookie: shepherd.cookie,
            body: {}
        });
        assert.equal(sync1.status, 200);
        assert.equal(sync1.json.success, true);
        assert.equal(sync1.json.synced, 2);
        assert.equal(sync1.json.already_enrolled, 0);
        assert.deepEqual(sync1.json.unmatched_names, ['Unmatched External Guest']);

        // Re-running sync is idempotent
        const sync2 = await isolated.request('/api/equip/admin/sync-facilitator-form', {
            method: 'POST',
            cookie: shepherd.cookie,
            body: {}
        });
        assert.equal(sync2.status, 200);
        assert.equal(sync2.json.synced, 0);
        assert.equal(sync2.json.already_enrolled, 2);

        // Verify matrix shows exact track placements
        const matrixRes = await isolated.request('/api/equip/admin/matrix', { cookie: shepherd.cookie });
        assert.equal(matrixRes.status, 200);
        assert.equal(matrixRes.json.kpis.total_enrolled, 2);

        const marcoRow = matrixRes.json.rows.find(r => r.youth_id === trainee.youthId);
        const chloeRow = matrixRes.json.rows.find(r => r.youth_id === returningMember.youthId);
        assert.ok(marcoRow, 'Marco must be enrolled via form sync');
        assert.equal(marcoRow.course_slug, NEW_FACILITATOR_COURSE_SLUG);
        assert.equal(marcoRow.enrolled_via, 'form_sync');
        assert.ok(chloeRow, 'Chloe must be enrolled via case-insensitive name match');
        assert.equal(chloeRow.course_slug, RETURNING_FACILITATOR_COURSE_SLUG);

        // Promote Marco Trainee -> Active Facilitator (grants access_facilitator_care while preserving trainee perm)
        const promoteRes = await isolated.request(`/api/equip/enrollments/${marcoRow.enrollment_id}/promote`, {
            method: 'POST',
            cookie: shepherd.cookie,
            body: {}
        });
        assert.equal(promoteRes.status, 200);
        assert.equal(promoteRes.json.success, true);
        assert.ok(promoteRes.json.promoted_to_care_at);
        assert.ok(promoteRes.json.permissions.includes('access_facilitator_care'));
        assert.ok(promoteRes.json.permissions.includes('access_facilitator_trainee'));

        const auditRow = await get(
            isolated.db,
            `SELECT action, details FROM activity_logs WHERE action = 'EQUIP_FACILITATOR_PROMOTED' ORDER BY id DESC LIMIT 1`
        );
        assert.ok(auditRow, 'EQUIP_FACILITATOR_PROMOTED must be recorded in activity_logs');

        // Manually enroll formula-injection member & verify CSV neutralization
        const enrollFormula = await isolated.request('/api/equip/admin/enroll', {
            method: 'POST',
            cookie: shepherd.cookie,
            body: { course_id: marcoRow.course_id, youth_ids: [formulaMember.youthId] }
        });
        assert.equal(enrollFormula.status, 200);
        assert.equal(enrollFormula.json.enrolled_count, 1);

        const csvRes = await isolated.request('/api/equip/admin/export.csv', { cookie: shepherd.cookie });
        assert.equal(csvRes.status, 200);
        assert.match(csvRes.contentType, /text\/csv/i);
        assert.ok(csvRes.text.startsWith('\uFEFF'), 'CSV export must start with UTF-8 BOM');
        assert.ok(
            csvRes.text.includes("'=CMD|"),
            'CSV export must neutralize leading formula prefix (=, +, -, @)'
        );
        assert.equal(
            csvRes.text.includes('\n=CMD|'),
            false,
            'Raw unneutralized formula prefix must never appear in CSV'
        );

        // Admin Course + Module CRUD
        const createCourse = await isolated.request('/api/equip/courses', {
            method: 'POST',
            cookie: shepherd.cookie,
            body: {
                title: '2027 Worship Sound Basics',
                subtitle: 'Practical audio checks for Levites',
                track_type: 'ministry',
                status: 'draft'
            }
        });
        assert.equal(createCourse.status, 201);
        const createdCourseId = createCourse.json.course.id;

        const createMod = await isolated.request(`/api/equip/courses/${createdCourseId}/modules`, {
            method: 'POST',
            cookie: shepherd.cookie,
            body: {
                title: 'Gain Staging 101',
                content_type: 'reading',
                guide_markdown: '# Check your meters',
                quiz: [{ prompt: 'Should input clip red?', options: ['No', 'Yes'], correctIndex: 0, feedback: 'Keep headroom!' }]
            }
        });
        assert.equal(createMod.status, 201);

        const delCourse = await isolated.request(`/api/equip/courses/${createdCourseId}`, {
            method: 'DELETE',
            cookie: shepherd.cookie
        });
        assert.equal(delCourse.status, 200);
    } finally {
        await isolated.close();
    }
});

test('Sprint 3 FOG Equip: Video real-duration sync (163s replacing seeded 300s) & video_ended completion while blocking scrubs', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const trainee = await isolated.createUserSession({
            name: 'Video Sync Trainee',
            username: 'video.sync.trainee',
            permissions: ['access_facilitator_trainee']
        });

        const coursesRes = await isolated.request('/api/equip/courses', { cookie: trainee.cookie });
        assert.equal(coursesRes.status, 200);
        const newTrack = coursesRes.json.courses.find(c => c.slug === NEW_FACILITATOR_COURSE_SLUG);
        assert.ok(newTrack);

        const detailRes = await isolated.request(`/api/equip/courses/${newTrack.id}`, { cookie: trainee.cookie });
        assert.equal(detailRes.status, 200);
        const ytMod = detailRes.json.modules.find(m => m.content_type === 'youtube');
        assert.ok(ytMod, 'Seeded YouTube module must exist');
        assert.equal(Number(ytMod.duration_seconds), 300, 'Seeded placeholder starts at 300s');

        // 1. Synthetic scrubbing jump + tiny spoof duration MUST be clamped and MUST NOT shrink DB duration
        const spoofJump = await isolated.request(`/api/equip/modules/${ytMod.id}/progress`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: { delta_seconds: 400, current_position: 280, duration_seconds: 10 }
        });
        assert.equal(spoofJump.status, 200);
        assert.equal(spoofJump.json.progress.clamped, true);
        assert.equal(spoofJump.json.progress.watch_verified, 0);
        const modAfterSpoof = await get(isolated.db, `SELECT duration_seconds FROM equip_modules WHERE id = ?`, [ytMod.id]);
        assert.equal(Number(modAfterSpoof.duration_seconds), 300, 'Spoofed clamped jump must never overwrite DB duration');

        // 2. Legitimate learner opens the real 2:43 (163s) YouTube clip and sends metadata duration sync
        const learner2 = await isolated.createUserSession({
            name: 'Honest Video Learner',
            username: 'honest.video.learner',
            permissions: []
        });
        const metaSync = await isolated.request(`/api/equip/modules/${ytMod.id}/progress`, {
            method: 'POST',
            cookie: learner2.cookie,
            body: { delta_seconds: 0, current_position: 0, duration_seconds: 163 }
        });
        assert.equal(metaSync.status, 200);
        assert.equal(metaSync.json.progress.duration_seconds, 163);
        assert.equal(metaSync.json.progress.watch_verified, 0);

        const modAfterSync = await get(isolated.db, `SELECT duration_seconds FROM equip_modules WHERE id = ?`, [ytMod.id]);
        assert.equal(Number(modAfterSync.duration_seconds), 163, 'Valid player duration (163s) must sync to equip_modules');

        // 3. Scrubbing straight to the end with video_ended: true after only 15s watched MUST NOT unlock
        const earlyEnd = await isolated.request(`/api/equip/modules/${ytMod.id}/progress`, {
            method: 'POST',
            cookie: learner2.cookie,
            body: { delta_seconds: 15, current_position: 163, duration_seconds: 163, video_ended: true }
        });
        assert.equal(earlyEnd.status, 200);
        assert.equal(earlyEnd.json.progress.watched_seconds, 15);
        assert.equal(earlyEnd.json.progress.watch_verified, 0, 'Scrubbing to end before 80% real watch must stay locked');

        // 4. Legitimate incremental heartbeats across real wall-clock windows reach 135s (~82.8% of 163s: >= 80%, < 85%)
        for (let step = 1; step <= 8; step++) {
            const backdatedIso = new Date(Date.now() - 25 * 1000).toISOString();
            await run(
                isolated.db,
                `UPDATE equip_module_progress SET last_heartbeat_at = ? WHERE module_id = ? AND youth_id = ?`,
                [backdatedIso, ytMod.id, learner2.youthId]
            );
            const hb = await isolated.request(`/api/equip/modules/${ytMod.id}/progress`, {
                method: 'POST',
                cookie: learner2.cookie,
                body: {
                    delta_seconds: 15,
                    current_position: Math.min(160, 15 + step * 15),
                    duration_seconds: 163
                }
            });
            assert.equal(hb.status, 200);
            assert.equal(hb.json.progress.clamped, false);
        }

        const beforeEndRow = await get(
            isolated.db,
            `SELECT watched_seconds, watch_pct, watch_verified FROM equip_module_progress WHERE module_id = ? AND youth_id = ?`,
            [ytMod.id, learner2.youthId]
        );
        assert.equal(Number(beforeEndRow.watched_seconds), 135);
        assert.equal(Number(beforeEndRow.watch_verified), 0, '82.8% is still below 85% before video_ended fires');

        // 5. Video hits 2:43 (163s) and fires video_ended: true -> snaps to 100% and watch_verified === 1
        const backdatedFinal = new Date(Date.now() - 10 * 1000).toISOString();
        await run(
            isolated.db,
            `UPDATE equip_module_progress SET last_heartbeat_at = ? WHERE module_id = ? AND youth_id = ?`,
            [backdatedFinal, ytMod.id, learner2.youthId]
        );
        const endedRes = await isolated.request(`/api/equip/modules/${ytMod.id}/progress`, {
            method: 'POST',
            cookie: learner2.cookie,
            body: {
                delta_seconds: 2,
                current_position: 163,
                duration_seconds: 163,
                video_ended: true
            }
        });
        assert.equal(endedRes.status, 200);
        assert.equal(endedRes.json.progress.duration_seconds, 163);
        assert.equal(endedRes.json.progress.watched_seconds, 163);
        assert.equal(endedRes.json.progress.watch_pct, 100);
        assert.equal(endedRes.json.progress.watch_verified, 1, 'Finishing 2:43 video after legitimate watch must unlock quiz at 100%');
    } finally {
        await isolated.close();
    }
});

test('Sprint 3 Polish (v132): Multi-Scope EmberCare — Campfire Facilitation, Ministry Head Scoping & Unified Training', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const todayYmd = getManilaTodayYmd();
        const d50 = shiftYmd(todayYmd, -50);
        const d30 = shiftYmd(todayYmd, -30);

        const ev50 = await run(isolated.db, `INSERT INTO events (name, event_date) VALUES ('Youth Hangout A', ?)`, [d50]);
        const ev30 = await run(isolated.db, `INSERT INTO events (name, event_date) VALUES ('Youth Hangout B', ?)`, [d30]);

        const markDrifter = async (youthId) => {
            await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, ?)`, [youthId, ev50.lastID, `${d50} 18:00:00`]);
            await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, ?)`, [youthId, ev30.lastID, `${d30} 18:00:00`]);
        };

        // Users across all scopes
        const shepherdLead = await isolated.createUserSession({
            name: 'Shepherd Lead Core',
            username: 'shepherd.core.v132',
            permissions: ['access_shepherd_lead']
        });
        const facA = await isolated.createUserSession({
            name: 'Facilitator A',
            username: 'fac.a.v132',
            permissions: ['access_facilitator_care']
        });
        const facB = await isolated.createUserSession({
            name: 'Facilitator B',
            username: 'fac.b.v132',
            permissions: ['access_facilitator_care']
        });
        const minHead = await isolated.createUserSession({
            name: 'Seraphs Head',
            username: 'minhead.seraphs.v132',
            permissions: ['access_ministry_care']
        });
        const coLeaderNoPerm = await isolated.createUserSession({
            name: 'Co-Leader Auto',
            username: 'coleader.auto.v132',
            permissions: []
        });
        const traineeOnly = await isolated.createUserSession({
            name: 'Trainee Only',
            username: 'trainee.only.v132',
            permissions: ['access_facilitator_trainee']
        });

        // Target drifter members (none in shared circles initially)
        const youthX = await isolated.createUserSession({ name: 'Campfire Guest X', username: 'youth.x.v132', permissions: [] });
        const youthSeraphs = await isolated.createUserSession({ name: 'Seraphs Member S', username: 'youth.s.v132', permissions: [] });
        const youthOther = await isolated.createUserSession({ name: 'Other Ministry Member O', username: 'youth.o.v132', permissions: [] });
        const youthFireCircle = await isolated.createUserSession({ name: 'Fire Circle Member F', username: 'youth.f.v132', permissions: [] });

        await markDrifter(youthX.youthId);
        await markDrifter(youthSeraphs.youthId);
        await markDrifter(youthOther.youthId);
        await markDrifter(youthFireCircle.youthId);

        // Create Ministries: Seraphs (minHead + youthSeraphs) and Levites (youthOther)
        const seraphsMin = await run(isolated.db, `INSERT INTO ministries (name, description) VALUES ('Seraphs', 'Worship Ministry')`);
        const levitesMin = await run(isolated.db, `INSERT INTO ministries (name, description) VALUES ('Levites', 'Tech Ministry')`);
        await run(isolated.db, `INSERT INTO ministry_members (ministry_id, youth_id, role) VALUES (?, ?, 'Head')`, [seraphsMin.lastID, minHead.youthId]);
        await run(isolated.db, `INSERT INTO ministry_members (ministry_id, youth_id, role) VALUES (?, ?, 'Member')`, [seraphsMin.lastID, youthSeraphs.youthId]);
        await run(isolated.db, `INSERT INTO ministry_members (ministry_id, youth_id, role) VALUES (?, ?, 'Member')`, [levitesMin.lastID, youthOther.youthId]);

        // Create Fire Circle with co_leader_id = coLeaderNoPerm (zero explicit EmberCare perms)
        const fcRow = await run(
            isolated.db,
            `INSERT INTO small_groups (name, leader_id, co_leader_id, group_type, created_at)
             VALUES ('St. John Fire Circle', ?, ?, 'fire_circle', '2026-01-01 08:00:00')`,
            [shepherdLead.youthId, coLeaderNoPerm.youthId]
        );
        await run(
            isolated.db,
            `INSERT INTO small_group_members (group_id, youth_id, status, role, joined_at)
             VALUES (?, ?, 'Approved', 'Member', '2026-01-01')`,
            [fcRow.lastID, youthFireCircle.youthId]
        );

        // 1. Dynamic Campfire Facilitation Scoping
        const logCampfire = await isolated.request('/api/embercare/campfires', {
            method: 'POST',
            cookie: facA.cookie,
            body: {
                title: 'Youth Hangout - Campfire Circle 1',
                event_id: ev30.lastID,
                session_date: d30,
                participant_youth_ids: [youthX.youthId],
                notes: 'Great first conversation around faith!'
            }
        });
        assert.equal(logCampfire.status, 201);
        assert.equal(logCampfire.json.success, true);
        assert.equal(logCampfire.json.session.participant_count, 1);

        const facACampfires = await isolated.request('/api/embercare/campfires', { cookie: facA.cookie });
        assert.equal(facACampfires.status, 200);
        assert.equal(facACampfires.json.sessions.length, 1);

        const facBCampfires = await isolated.request('/api/embercare/campfires', { cookie: facB.cookie });
        assert.equal(facBCampfires.status, 200);
        assert.equal(facBCampfires.json.sessions.length, 0);

        const facADash = await isolated.request('/api/embercare/dashboard?source=campfire', { cookie: facA.cookie });
        assert.equal(facADash.status, 200);
        assert.deepEqual(facADash.json.drift_radar.map(r => r.youth_id), [youthX.youthId]);
        assert.ok(
            facADash.json.drift_radar[0].scope_sources.some(s => s.type === 'campfire' && s.label.includes('Youth Hangout')),
            'Youth X must carry campfire origin badge on Facilitator A Drift Radar'
        );

        const facADashFcOnly = await isolated.request('/api/embercare/dashboard?source=fire_circle', { cookie: facA.cookie });
        assert.equal(facADashFcOnly.status, 200);
        assert.equal(facADashFcOnly.json.drift_radar.length, 0, 'source=fire_circle must exclude campfire-only Youth X');

        const facAXDetail = await isolated.request(`/api/embercare/member/${youthX.youthId}`, { cookie: facA.cookie });
        assert.equal(facAXDetail.status, 200);
        assert.ok(facAXDetail.json.scope_sources.some(s => s.type === 'campfire'));

        // Facilitator B MUST get 403 on Youth X and MUST NOT see Youth X on dashboard
        const facBDash = await isolated.request('/api/embercare/dashboard', { cookie: facB.cookie });
        assert.equal(facBDash.status, 200);
        assert.equal(facBDash.json.drift_radar.some(r => r.youth_id === youthX.youthId), false);
        const facBXDetail = await isolated.request(`/api/embercare/member/${youthX.youthId}`, { cookie: facB.cookie });
        assert.equal(facBXDetail.status, 403);

        // Co-leader without explicit permissions gets automatic scoped EmberCare access to their Fire Circle ONLY
        const coAccess = await isolated.request('/api/embercare/access', { cookie: coLeaderNoPerm.cookie });
        assert.equal(coAccess.status, 200);
        assert.equal(coAccess.json.can_access, true);
        const coDash = await isolated.request('/api/embercare/dashboard', { cookie: coLeaderNoPerm.cookie });
        assert.equal(coDash.status, 200);
        assert.deepEqual(coDash.json.drift_radar.map(r => r.youth_id), [youthFireCircle.youthId]);
        assert.ok(coDash.json.drift_radar[0].scope_sources.some(s => s.type === 'fire_circle'));
        assert.equal((await isolated.request(`/api/embercare/member/${youthX.youthId}`, { cookie: coLeaderNoPerm.cookie })).status, 403);

        // Trainee-only with zero Fire Circle/Campfire/Ministry scope gets 403 on EmberCare & can_access=false
        const traineeAccess = await isolated.request('/api/embercare/access', { cookie: traineeOnly.cookie });
        assert.equal(traineeAccess.status, 200);
        assert.equal(traineeAccess.json.can_access, false);
        assert.equal((await isolated.request('/api/embercare/dashboard', { cookie: traineeOnly.cookie })).status, 403);
        assert.equal((await isolated.request('/api/embercare/campfires', { cookie: traineeOnly.cookie })).status, 403);

        // 2. Ministry Head Scoping (access_ministry_care) + Restricted Note Stripping
        const restrictedNoteSecret = 'SERAPHS_CONFIDENTIAL_PASTORAL_NOTE_DO_NOT_LEAK';
        await isolated.request(`/api/embercare/member/${youthSeraphs.youthId}/notes`, {
            method: 'POST',
            cookie: shepherdLead.cookie,
            body: { channel: 'messenger', note_text: 'Checking in on rehearsals', is_restricted: false }
        });
        await isolated.request(`/api/embercare/member/${youthSeraphs.youthId}/notes`, {
            method: 'POST',
            cookie: shepherdLead.cookie,
            body: { channel: 'in_person', note_text: restrictedNoteSecret, is_restricted: true }
        });

        const minDash = await isolated.request('/api/embercare/dashboard?source=ministry', { cookie: minHead.cookie });
        assert.equal(minDash.status, 200);
        assert.equal(minDash.json.role_scope, 'ministry');
        assert.deepEqual(minDash.json.drift_radar.map(r => r.youth_id), [youthSeraphs.youthId]);
        assert.ok(
            minDash.json.drift_radar[0].scope_sources.some(s => s.type === 'ministry' && s.label === 'Seraphs'),
            'Ministry Head must see Seraphs ministry origin badge'
        );
        assert.equal(minDash.json.drift_radar[0].note_count, 1, 'Restricted note must be excluded from Ministry Head note_count');

        const minInDetail = await isolated.request(`/api/embercare/member/${youthSeraphs.youthId}`, { cookie: minHead.cookie });
        assert.equal(minInDetail.status, 200);
        assert.equal(minInDetail.json.notes.length, 1);
        assert.equal(minInDetail.text.includes(restrictedNoteSecret), false, 'Ministry Head must NEVER receive is_restricted = 1 notes');

        // Ministry Head gets 403 on non-Seraphs member, pulses, export.csv, and POST campfires
        assert.equal((await isolated.request(`/api/embercare/member/${youthOther.youthId}`, { cookie: minHead.cookie })).status, 403);
        assert.equal((await isolated.request(`/api/embercare/member/${youthX.youthId}`, { cookie: minHead.cookie })).status, 403);
        assert.equal((await isolated.request('/api/embercare/pulses', { cookie: minHead.cookie })).status, 403);
        assert.equal((await isolated.request('/api/embercare/export.csv', { cookie: minHead.cookie })).status, 403);
        assert.equal(
            (await isolated.request('/api/embercare/campfires', {
                method: 'POST',
                cookie: minHead.cookie,
                body: { title: 'Blocked', participant_youth_ids: [youthSeraphs.youthId] }
            })).status,
            403
        );

        // 3. Unified Facilitator Training enrichment inside EmberCare dashboard & member drawer
        const coursesRes = await isolated.request('/api/equip/courses', { cookie: youthX.cookie });
        const retCourse = coursesRes.json.courses.find(c => c.slug === RETURNING_FACILITATOR_COURSE_SLUG);
        const retDetail = await isolated.request(`/api/equip/courses/${retCourse.id}`, { cookie: youthX.cookie });
        const firstMod = retDetail.json.modules[0];

        // Youth X completes Module 1 of Returning Refresher (1/3 in_progress)
        await isolated.request(`/api/equip/modules/${firstMod.id}/progress`, {
            method: 'POST',
            cookie: youthX.cookie,
            body: { reading_acknowledged: true }
        });
        await isolated.request(`/api/equip/modules/${firstMod.id}/quiz`, {
            method: 'POST',
            cookie: youthX.cookie,
            body: { answers: [1, 1] }
        });

        const leadDashAfterEquip = await isolated.request('/api/embercare/dashboard', { cookie: shepherdLead.cookie });
        assert.equal(leadDashAfterEquip.status, 200);
        const xCard = leadDashAfterEquip.json.drift_radar.find(r => r.youth_id === youthX.youthId);
        const oCard = leadDashAfterEquip.json.drift_radar.find(r => r.youth_id === youthOther.youthId);
        assert.ok(xCard && xCard.equip_training, 'Enrolled member must include equip_training on dashboard');
        assert.equal(xCard.equip_training.enrolled, true);
        assert.equal(xCard.equip_training.track_type, 'returning_facilitator');
        assert.equal(xCard.equip_training.status, 'in_progress');
        assert.equal(xCard.equip_training.modules_completed, 1);
        assert.equal(xCard.equip_training.total_modules, 3);
        assert.equal(xCard.equip_training.completion_pct, 33);
        assert.equal(oCard.equip_training, null, 'Unenrolled member must return equip_training: null');

        const xDrawer = await isolated.request(`/api/embercare/member/${youthX.youthId}`, { cookie: shepherdLead.cookie });
        assert.equal(xDrawer.status, 200);
        assert.ok(xDrawer.json.equip_training && xDrawer.json.equip_training.modules_completed === 1);
        assert.ok(xDrawer.json.member.equip_training && xDrawer.json.member.equip_training.total_modules === 3);
    } finally {
        await isolated.close();
    }
});

test('Sprint 3 FOG Equip: Frontend assets, v129 scroll-safe CSS, zero PIN gate, XSS hygiene, EmberCare unification & v132 cache-busting', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const cssRes = await isolated.request('/css/fog-equip.css');
        const jsRes = await isolated.request('/js/fog-equip.js');
        const ecJsRes = await isolated.request('/js/embercare.js');
        assert.equal(cssRes.status, 200);
        assert.equal(jsRes.status, 200);
        assert.equal(ecJsRes.status, 200);

        // v129 scroll-safe modal CSS contract
        assert.ok(cssRes.text.includes('height: 92dvh;'), 'fog-equip.css must use 92dvh modal height');
        assert.ok(cssRes.text.includes('min-height: 0;'), 'fog-equip.css modal body must set min-height: 0');
        assert.ok(cssRes.text.includes('-webkit-overflow-scrolling: touch;'), 'fog-equip.css must enable touch scroll');
        assert.ok(cssRes.text.includes('overscroll-behavior: contain;'), 'fog-equip.css must isolate scroll chaining');
        assert.ok(cssRes.text.includes('touch-action: pan-y;'), 'fog-equip.css must allow vertical touch scrolling');

        // Zero PIN gate on FOG Equip
        assert.equal(
            /requireSensitivePin/i.test(jsRes.text),
            false,
            'fog-equip.js must NEVER trigger the 4-digit PIN gate'
        );
        const passJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-pass.js'), 'utf8');
        assert.equal(
            /fogEquipTab/i.test(passJs),
            false,
            'fog-pass.js must NEVER put fogEquipTab behind the 4-digit PIN gate'
        );

        // Zero inline dynamic onclick/onchange/onsubmit handlers in fog-equip.js & embercare.js
        assert.equal(
            /\bon(?:click|change|submit)\s*=/i.test(jsRes.text),
            false,
            'fog-equip.js must use delegated data-* handlers with zero inline onclick/onchange/onsubmit'
        );
        assert.equal(
            /\bon(?:click|change|submit)\s*=/i.test(ecJsRes.text),
            false,
            'embercare.js must use delegated data-* handlers with zero inline onclick/onchange/onsubmit'
        );
        assert.ok(jsRes.text.includes('escapeHtml('), 'fog-equip.js must sanitize dynamic text via escapeHtml');
        assert.ok(jsRes.text.includes('renderAdminTrackerInto'), 'fog-equip.js must expose renderAdminTrackerInto');
        assert.ok(jsRes.text.includes('video_ended:'), 'fog-equip.js must send video_ended on media completion');

        // Unified EmberCare Training tab, Campfire modal & multi-scope checks
        assert.ok(ecJsRes.text.includes('renderAdminTrackerInto'), 'embercare.js must mount FogEquip.renderAdminTrackerInto');
        assert.ok(ecJsRes.text.includes('data-ec-subtab="training"'), 'embercare.js must render 🎓 Training sub-tab');
        assert.ok(ecJsRes.text.includes('emberCareCampfireModal'), 'embercare.js must include 🏕️ Log Campfire modal');
        assert.ok(ecJsRes.text.includes('copy-training-reminder'), 'embercare.js must include Copy Training Reminder button');
        assert.ok(ecJsRes.text.includes('access_ministry_care'), 'embercare.js must support access_ministry_care');

        // v132 Cache-Busting contract in index.html & sw.js
        const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');

        assert.ok(html.includes('/css/embercare-roles.css?v=153'));
        assert.ok(html.includes('/css/fog-equip.css?v=3a1'));
        assert.ok(html.includes('/js/embercare.js?v=158'));
        assert.ok(html.includes('/js/fog-equip.js?v=158'));
        assert.ok(html.includes('fog_sw_reloaded_v187'));

        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v187'"));
        assert.ok(sw.includes('/css/embercare-roles.css?v=153'));
        assert.ok(sw.includes('/css/fog-equip.css?v=3a1'));
        assert.ok(sw.includes('/js/embercare.js?v=158'));
        assert.ok(sw.includes('/js/fog-equip.js?v=158'));
    } finally {
        await isolated.close();
    }
});
