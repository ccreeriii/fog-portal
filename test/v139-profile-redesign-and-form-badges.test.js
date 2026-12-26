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

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor(remoteAddress = '127.0.0.1') {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = remoteAddress;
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {}, remoteAddress = '127.0.0.1' } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket(remoteAddress);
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
            const text = Buffer.concat(bodyBuffers).toString('utf8');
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
                json,
                text
            });
        };

        res.write = (chunk, encoding, cb) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
            return originalWrite(chunk, encoding, cb);
        };
        res.end = (chunk, encoding, cb) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
            const out = originalEnd(chunk, encoding, cb);
            finishResponse();
            return out;
        };

        res.on('finish', finishResponse);
        res.on('error', err => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        if (payloadBuf) req.push(payloadBuf);
        req.push(null);

        app(req, res, err => {
            if (err && !settled) {
                settled = true;
                reject(err);
            }
        });
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v139-profile-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'fog-profile.css'],
            ['public', 'css', 'embercare-roles.css'],
            ['public', 'js', 'app.js'],
            ['public', 'js', 'fog-pass.js'],
            ['public', 'js', 'fog-profile-forms.js'],
            ['public', 'js', 'embercare.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(
                path.join(repositoryRoot, ...parts),
                path.join(temporaryRoot, ...parts)
            );
        }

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
        assert.equal(application.db.filename, path.join(temporaryRoot, 'fog_community.db'));

        return {
            ...application,
            temporaryRoot,
            request(pathname, options) {
                return dispatchExpressRequest(application.app, pathname, options);
            },
            async close() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) {
                    delete process.env.NODE_PATH;
                } else {
                    process.env.NODE_PATH = previousNodePath;
                }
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
        if (previousNodePath === undefined) {
            delete process.env.NODE_PATH;
        } else {
            process.env.NODE_PATH = previousNodePath;
        }
        Module._initPaths();
        await fsp.rm(temporaryRoot, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 100
        }).catch(() => {});
        throw error;
    }
}

async function seedMember(isolated, {
    name,
    email,
    qrCode,
    username = email,
    permissions = []
}) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, email, qr_code, age, birthday, gender, mobile, social_media, parents_name, created_at)
         VALUES (?, ?, ?, 21, '2005-06-15', 'Female', '09171234567', '@member_ig', 'Parent Name', datetime('now'))`,
        [name, email, qrCode]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at)
         VALUES (?, ?, ?, ?, datetime('now'))`,
        [username, 'hashed_pw', JSON.stringify(permissions), youth.lastID]
    );
    const legal = await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legal.accepted, true);
    const sessionId = `sess-v139-${youth.lastID}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return {
        youthId: youth.lastID,
        userId: user.lastID,
        name,
        cookie: `koinonia_session=${sessionId}`
    };
}

function buildSensitiveFacilitatorAnswers(fullName, sensitiveSecret) {
    return {
        full_name: fullName,
        nickname_fb: `${fullName} Private FB`,
        age_group: '19–22 (College / Young Adult)',
        alpha_batch: 'Alpha Youth 2025 / 2026',
        facilitator_journey: 'new_facilitator',
        new_excitement: sensitiveSecret,
        new_starting_style: 'Co-facilitating alongside an experienced facilitator',
        heart_checklist: [
            'I will listen more than I talk—creating a safe, judgment-free space for honest questions.',
            'I will pray regularly for my small group members by name.',
            'I will show up prepared, on time, and communicate early if an emergency comes up.',
            'I will honor confidentiality and protect every youth member’s trust and dignity.',
            'I will stay teachable, depend on the Holy Spirit, and serve in unity with my co-facilitator and leaders.'
        ],
        jan_2027_availability: ['Sat, Jan 23, 2027 (Session 2)']
    };
}

test('v139 (1): GET /api/forms/member/:youthId/participations enforces strict metadata-only privacy & RBAC', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const sensitiveAnswerText = 'CONFIDENTIAL_PERSONAL_TESTIMONY_STRUGGLE_998877';

        const memberA = await seedMember(isolated, {
            name: 'Hannah Reyes',
            email: 'hannah.v139@example.com',
            qrCode: 'FOG-V139-A'
        });
        const memberB = await seedMember(isolated, {
            name: 'Lucas Cruz',
            email: 'lucas.v139@example.com',
            qrCode: 'FOG-V139-B'
        });
        const superAdmin = await seedMember(isolated, {
            name: 'Celso Super',
            email: 'celsocreeriii@gmail.com',
            username: 'celsocreeriii@gmail.com',
            qrCode: 'FOG-V139-ADMIN',
            permissions: ['access_directory', 'access_permissions', 'access_shepherd_lead']
        });
        const dirLeader = await seedMember(isolated, {
            name: 'Dir Leader',
            email: 'dir.leader.v139@example.com',
            qrCode: 'FOG-V139-DIR',
            permissions: ['access_directory']
        });
        const formsLeader = await seedMember(isolated, {
            name: 'Forms Leader',
            email: 'forms.leader.v139@example.com',
            qrCode: 'FOG-V139-FORMS',
            permissions: ['access_forms']
        });
        const shepherdLead = await seedMember(isolated, {
            name: 'Shepherd Lead',
            email: 'shepherd.v139@example.com',
            qrCode: 'FOG-V139-SHEP',
            permissions: ['access_shepherd_lead']
        });
        const ministryHead = await seedMember(isolated, {
            name: 'Worship Head',
            email: 'worship.head.v139@example.com',
            qrCode: 'FOG-V139-MIN',
            permissions: ['access_ministry_care']
        });

        // Put Hannah + Worship Head in the same ministry; Lucas is NOT in that ministry
        const minRow = await run(
            isolated.db,
            `INSERT INTO ministries (name, description) VALUES ('Worship Ministry', 'Music & Worship')`
        );
        await run(
            isolated.db,
            `INSERT INTO ministry_members (ministry_id, youth_id, role, assigned_at) VALUES (?, ?, 'Head', datetime('now'))`,
            [minRow.lastID, ministryHead.youthId]
        );
        await run(
            isolated.db,
            `INSERT INTO ministry_members (ministry_id, youth_id, role, assigned_at) VALUES (?, ?, 'Member', datetime('now'))`,
            [minRow.lastID, memberA.youthId]
        );

        // 1. Submit 2027-facilitator-signup with sensitive text answer as Hannah
        const submitRes = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            cookie: memberA.cookie,
            body: {
                answers: buildSensitiveFacilitatorAnswers('Hannah Reyes', sensitiveAnswerText)
            }
        });
        assert.equal(submitRes.status, 201, `expected 201 form submit, got ${submitRes.status}: ${submitRes.text}`);

        // Also create a second form and submit it TWICE by Hannah to verify deduplication & ordering
        const secondForm = await run(
            isolated.db,
            `INSERT INTO fog_forms (slug, title, description, status, allow_public, schema_json, created_by, created_at, updated_at)
             VALUES ('retreat-feedback-v139', 'Retreat Feedback 2026', 'Feedback form', 'active', 1, '{}', 'admin', datetime('now'), datetime('now'))`
        );
        await run(
            isolated.db,
            `INSERT INTO fog_form_responses (form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at)
             VALUES (?, ?, 'Hannah Reyes', 'general', '{"secret_note":"DO_NOT_LEAK_ONE"}', '2026-12-10T10:00:00.000Z')`,
            [secondForm.lastID, memberA.youthId]
        );
        await run(
            isolated.db,
            `INSERT INTO fog_form_responses (form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at)
             VALUES (?, ?, 'Hannah Reyes', 'general', '{"secret_note":"DO_NOT_LEAK_TWO"}', '2026-12-12T15:30:00.000Z')`,
            [secondForm.lastID, memberA.youthId]
        );

        // 2. Unauthenticated caller -> 401
        const unauthRes = await isolated.request(`/api/forms/member/${memberA.youthId}/participations`);
        assert.equal(unauthRes.status, 401, 'unauthenticated caller must get HTTP 401');

        // 3. Ordinary member requesting ANOTHER member's participations -> 403
        const otherMemberRes = await isolated.request(`/api/forms/member/${memberA.youthId}/participations`, {
            cookie: memberB.cookie
        });
        assert.equal(otherMemberRes.status, 403, 'ordinary member viewing another member must get HTTP 403');

        // 4. Scoped Ministry Head requesting OUT-OF-SCOPE member (Lucas) -> 403
        const outOfScopeRes = await isolated.request(`/api/forms/member/${memberB.youthId}/participations`, {
            cookie: ministryHead.cookie
        });
        assert.equal(outOfScopeRes.status, 403, 'out-of-scope Ministry Head must get HTTP 403');

        // 5. Invalid youthId -> 400
        const badIdRes = await isolated.request('/api/forms/member/not-an-id/participations', {
            cookie: superAdmin.cookie
        });
        assert.equal(badIdRes.status, 400, 'invalid youthId must get HTTP 400');

        // 6. Authorized callers -> 200 with strict metadata-only schema & ZERO answer leaks
        const authorizedCallers = [
            ['self', memberA.cookie],
            ['superAdmin', superAdmin.cookie],
            ['access_directory', dirLeader.cookie],
            ['access_forms', formsLeader.cookie],
            ['access_shepherd_lead', shepherdLead.cookie],
            ['in-scope access_ministry_care', ministryHead.cookie]
        ];

        for (const [label, cookie] of authorizedCallers) {
            const res = await isolated.request(`/api/forms/member/${memberA.youthId}/participations`, { cookie });
            assert.equal(res.status, 200, `${label} should receive 200, got ${res.status}: ${res.text}`);
            assert.equal(res.json.success, true);
            assert.equal(res.json.youth_id, memberA.youthId);
            assert.ok(Array.isArray(res.json.forms), `${label}: forms must be an array`);
            assert.equal(res.json.forms.length, 2, `${label}: expected 2 deduplicated forms`);

            // Strict privacy assertions across entire JSON payload
            assert.equal(res.text.includes(sensitiveAnswerText), false, `${label}: MUST NEVER leak sensitive answer text`);
            assert.equal(res.text.includes('DO_NOT_LEAK_ONE'), false, `${label}: MUST NEVER leak form answers`);
            assert.equal(res.text.includes('DO_NOT_LEAK_TWO'), false, `${label}: MUST NEVER leak form answers`);
            assert.equal(res.text.includes('answers_json'), false, `${label}: MUST NEVER expose answers_json key`);
            assert.equal(res.text.includes('"answers"'), false, `${label}: MUST NEVER expose answers key`);
            assert.equal(res.text.includes('Private FB'), false, `${label}: MUST NEVER leak respondent field content`);

            for (const entry of res.json.forms) {
                assert.deepEqual(
                    Object.keys(entry).sort(),
                    ['form_id', 'slug', 'submission_count', 'submitted_at', 'title'],
                    `${label}: entry keys must be strictly metadata-only`
                );
            }

            const facEntry = res.json.forms.find(f => f.slug === '2027-facilitator-signup');
            assert.ok(facEntry, `${label}: 2027-facilitator-signup badge must be present`);
            assert.equal(facEntry.submission_count, 1);

            const retEntry = res.json.forms.find(f => f.slug === 'retreat-feedback-v139');
            assert.ok(retEntry, `${label}: retreat-feedback-v139 badge must be present`);
            assert.equal(retEntry.submission_count, 2, `${label}: duplicate submissions must be deduplicated with submission_count=2`);
            assert.equal(retEntry.submitted_at, '2026-12-12T15:30:00.000Z', `${label}: latest submitted_at must be returned`);
        }
    } finally {
        await isolated.close();
    }
});

test('v139 (2): EmberCare Member Care Drawer includes metadata-only forms_responded and enforces strict scoping', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const secretAnswer = 'EMBERCARE_SENSITIVE_ANSWER_TEXT_XYZ789';

        const memberInScope = await seedMember(isolated, {
            name: 'Daniel Lim',
            email: 'daniel.v139@example.com',
            qrCode: 'FOG-V139-EC1'
        });
        const memberOutOfScope = await seedMember(isolated, {
            name: 'Sofia Tan',
            email: 'sofia.v139@example.com',
            qrCode: 'FOG-V139-EC2'
        });
        const facilitator = await seedMember(isolated, {
            name: 'Mark Facilitator',
            email: 'mark.fac.v139@example.com',
            qrCode: 'FOG-V139-FAC',
            permissions: ['access_facilitator_care']
        });
        const shepherdLead = await seedMember(isolated, {
            name: 'Grace Shepherd',
            email: 'grace.shep.v139@example.com',
            qrCode: 'FOG-V139-LEAD',
            permissions: ['access_shepherd_lead']
        });

        // Scope Daniel to Mark via a small group (Fire Circle)
        const groupRow = await run(
            isolated.db,
            `INSERT INTO small_groups (name, group_type, leader_id) VALUES ('Fire Circle Alpha', 'Fire Circle', ?)`,
            [facilitator.youthId]
        );
        await run(
            isolated.db,
            `INSERT INTO small_group_members (group_id, youth_id, role, status) VALUES (?, ?, 'Member', 'Approved')`,
            [groupRow.lastID, memberInScope.youthId]
        );

        // Submit 2027-facilitator-signup for Daniel with sensitive text
        const submitRes = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            cookie: memberInScope.cookie,
            body: {
                answers: buildSensitiveFacilitatorAnswers('Daniel Lim', secretAnswer)
            }
        });
        assert.equal(submitRes.status, 201);

        // Facilitator can view in-scope Daniel's Care Drawer with metadata-only forms_responded
        const facDrawerRes = await isolated.request(`/api/embercare/member/${memberInScope.youthId}`, {
            cookie: facilitator.cookie
        });
        assert.equal(facDrawerRes.status, 200, `expected 200, got ${facDrawerRes.status}: ${facDrawerRes.text}`);
        assert.ok(Array.isArray(facDrawerRes.json.forms_responded), 'forms_responded must be an array');
        assert.equal(facDrawerRes.json.forms_responded.length, 1);
        assert.equal(facDrawerRes.json.forms_responded[0].slug, '2027-facilitator-signup');
        assert.deepEqual(
            Object.keys(facDrawerRes.json.forms_responded[0]).sort(),
            ['form_id', 'slug', 'submission_count', 'submitted_at', 'title']
        );
        assert.equal(facDrawerRes.text.includes(secretAnswer), false, 'EmberCare drawer MUST NEVER leak form answers');
        assert.equal(facDrawerRes.text.includes('answers_json'), false, 'EmberCare drawer MUST NEVER expose answers_json');

        // Facilitator gets 403 for out-of-scope Sofia
        const deniedRes = await isolated.request(`/api/embercare/member/${memberOutOfScope.youthId}`, {
            cookie: facilitator.cookie
        });
        assert.equal(deniedRes.status, 403, 'out-of-scope facilitator must receive 403');

        // Shepherd Lead sees Sofia (empty forms_responded) and Daniel (1 badge, zero answers)
        const leadDrawerRes = await isolated.request(`/api/embercare/member/${memberInScope.youthId}`, {
            cookie: shepherdLead.cookie
        });
        assert.equal(leadDrawerRes.status, 200);
        assert.equal(leadDrawerRes.json.forms_responded.length, 1);
        assert.equal(leadDrawerRes.text.includes(secretAnswer), false);
    } finally {
        await isolated.close();
    }
});

test('v139 (3): Minimalist Profile CSS, Collapsible Quick-Login Pass, XSS Contract, and v139 Cache-Busting', async () => {
    const isolated = await createIsolatedApplication();
    try {
        // 1. Static asset HTTP 200 & CSS contract
        const cssRes = await isolated.request('/css/fog-profile.css');
        assert.equal(cssRes.status, 200, '/css/fog-profile.css must return HTTP 200');
        assert.ok(cssRes.text.includes('112px'), 'My Profile avatar must be 112px on mobile');
        assert.ok(cssRes.text.includes('124px'), 'My Profile avatar must be 124px on desktop');
        assert.ok(cssRes.text.includes('104px'), 'Directory Profile Modal avatar must be 104px');
        assert.ok(cssRes.text.includes('92dvh'), 'fog-profile.css must include v129 92dvh scroll-safe modal height');
        assert.ok(cssRes.text.includes('min-height: 0'), 'fog-profile.css must include min-height: 0');
        assert.ok(cssRes.text.includes('-webkit-overflow-scrolling: touch'), 'fog-profile.css must include touch momentum scrolling');
        assert.ok(cssRes.text.includes('overscroll-behavior: contain'), 'fog-profile.css must include overscroll-behavior: contain');
        assert.ok(cssRes.text.includes('touch-action: pan-y'), 'fog-profile.css must include touch-action: pan-y');

        // 2. fog-profile-forms.js HTTP 200 & XSS/delegation contract
        const helperRes = await isolated.request('/js/fog-profile-forms.js');
        assert.equal(helperRes.status, 200, '/js/fog-profile-forms.js must return HTTP 200');
        assert.ok(helperRes.text.includes('function escapeHtml('), 'fog-profile-forms.js must define escapeHtml');
        assert.ok(helperRes.text.includes('/api/forms/member/'), 'fog-profile-forms.js must query /api/forms/member/:youthId/participations');
        assert.ok(helperRes.text.includes('data-profile-action'), 'fog-profile-forms.js must use delegated data-profile-action handlers');
        assert.equal(/\bonclick\s*=/i.test(helperRes.text), false, 'fog-profile-forms.js must contain zero inline onclick');

        // 3. fog-pass.js collapsible My Quick-Login Pass contract (CLOSED by default)
        const passJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-pass.js'), 'utf8');
        assert.ok(passJs.includes('aria-expanded="false"'), 'My Quick-Login Pass must default to aria-expanded="false"');
        assert.ok(passJs.includes('data-fog-pass-action="toggle-my-pass"'), 'My Quick-Login Pass must use delegated toggle handler');
        assert.ok(passJs.includes('Tap to reveal'), 'My Quick-Login Pass collapsed header must show Tap to reveal');
        assert.ok(passJs.includes('fogMyPassCollapsibleBody'), 'My Quick-Login Pass must wrap details in collapsible body');
        assert.ok(passJs.includes('function escapeHtml('), 'fog-pass.js must escape dynamic content');
        assert.equal(/\bonclick\s*=/i.test(passJs), false, 'fog-pass.js must have zero inline onclick attributes');

        // 4. index.html minimalist hero + Forms Responded + Check-In QR Modal + v140 cache-busting
        const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        const profileTabStart = html.indexOf('<div id="profileTab"');
        const profileHeroEnd = html.indexOf('<div id="myProfileTabRoles"', profileTabStart);
        const profileTabEnd = html.indexOf('<div id="inboxTab"', profileTabStart);
        assert.ok(profileTabStart >= 0 && profileHeroEnd > profileTabStart && profileTabEnd > profileHeroEnd);
        const profileHeroSlice = html.slice(profileTabStart, profileHeroEnd);
        const profileFullSlice = html.slice(profileTabStart, profileTabEnd);
        assert.equal(profileHeroSlice.includes('profile-header-right'), false, 'My Profile hero must NOT render the redundant side-by-side QR box');
        assert.ok(profileHeroSlice.includes('data-profile-action="open-checkin-qr"'), 'My Profile hero must include Check-In QR button');
        assert.ok(profileFullSlice.includes('id="myFormsRespondedCard"'), 'My Profile must include Forms Responded card');
        assert.ok(html.includes('id="myCheckinQrModal"'), 'index.html must include Event Check-In QR modal');
        assert.ok(html.includes('/css/fog-profile.css?v=157'), 'index.html must link /css/fog-profile.css?v=157');
        assert.ok(html.includes('/js/fog-profile-forms.js?v=158'), 'index.html must load /js/fog-profile-forms.js?v=158');
        assert.ok(html.includes('/js/app.js?v=13.42'), 'index.html must load /js/app.js?v=13.42');
        assert.ok(html.includes('/js/fog-pass.js?v=153'), 'index.html must load /js/fog-pass.js?v=153');
        assert.ok(html.includes('/js/embercare.js?v=158'), 'index.html must load /js/embercare.js?v=158');
        assert.ok(html.includes('fog_sw_reloaded_v189'), 'index.html must bump reload guard to fog_sw_reloaded_v189');

        // 5. Service worker v149 cache-busting
        const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v189'"), 'sw.js must bump CACHE_NAME to fog-portal-v189');
        assert.ok(sw.includes('/css/fog-profile.css?v=157'), 'sw.js must precache /css/fog-profile.css?v=157');
        assert.ok(sw.includes('/js/fog-profile-forms.js?v=158'), 'sw.js must precache /js/fog-profile-forms.js?v=158');
        assert.ok(sw.includes('/js/app.js?v=13.42'), 'sw.js must precache /js/app.js?v=13.42');
        assert.ok(sw.includes('/js/fog-pass.js?v=153'), 'sw.js must precache /js/fog-pass.js?v=153');
        assert.ok(sw.includes('/js/embercare.js?v=158'), 'sw.js must precache /js/embercare.js?v=158');

        // 6. app.js Directory Profile Modal & My Profile wiring
        const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
        assert.ok(appJs.includes('dirModalFormsRespondedList'), 'app.js must wire Forms Responded in Directory Profile Modal');
        assert.ok(appJs.includes('FogProfileForms?.loadDirectoryModalForms'), 'app.js must invoke FogProfileForms.loadDirectoryModalForms');
        assert.ok(appJs.includes('FogProfileForms.onProfilePopulated'), 'app.js must invoke FogProfileForms.onProfilePopulated');
        assert.ok(appJs.includes('data-profile-action="toggle-dir-qr"'), 'Directory Profile Modal must include Check-In QR toggle button');

        // 7. embercare.js Forms Responded pill strip & strict XSS contract
        const ecJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'embercare.js'), 'utf8');
        assert.ok(ecJs.includes('forms_responded'), 'embercare.js must read forms_responded from Care Drawer API');
        assert.ok(ecJs.includes('📋 Forms Responded'), 'embercare.js must render Forms Responded section in Care Drawer');
        assert.equal(/\bon(click|change|submit)\s*=/i.test(ecJs), false, 'embercare.js must have zero inline event handlers');
    } finally {
        await isolated.close();
    }
});
