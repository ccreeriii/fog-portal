'use strict';

const crypto = require('node:crypto');

const PASS_SESSION_TTL_SECONDS = 365 * 24 * 60 * 60;
const PASS_SESSION_TTL_MS = PASS_SESSION_TTL_SECONDS * 1000;
const PIN_UNLOCK_COOKIE_NAME = 'fog_pin_unlock';
const PIN_UNLOCK_TTL_SECONDS = 30 * 60;
const PIN_UNLOCK_TTL_MS = PIN_UNLOCK_TTL_SECONDS * 1000;
const PIN_MAX_FAILED_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 5 * 60 * 1000;
const PASS_TOKEN_AAD = Buffer.from('fog-auth-pass-token:v1', 'utf8');
const PIN_SCRYPT_OPTIONS = Object.freeze({ N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 });

function dbRun(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function dbGet(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            return resolve(row || null);
        });
    });
}

function parsePositiveInt(value) {
    if (typeof value === 'number') {
        return Number.isSafeInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value.trim())) {
        const parsed = Number(value.trim());
        return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    return null;
}

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeNextRedirect(rawNext) {
    if (rawNext == null) return '/?pass_login=1';
    const raw = Array.isArray(rawNext) ? rawNext[0] : rawNext;
    if (typeof raw !== 'string') return '/';
    const trimmed = raw.trim();
    if (!trimmed) return '/?pass_login=1';
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
    if (trimmed.includes('\\') || /[\r\n\0]/.test(trimmed)) return '/';
    if (/^\/pass(?:\/|$)/i.test(trimmed)) return '/';
    return trimmed;
}

function hashPassToken(rawToken) {
    return crypto.createHash('sha256').update(String(rawToken), 'utf8').digest('hex');
}

function deriveAesKey(masterSecret) {
    return crypto.createHash('sha256').update(`fog-pass-token-enc-v1:${masterSecret}`, 'utf8').digest();
}

function derivePinCookieKey(masterSecret) {
    return crypto.createHash('sha256').update(`fog-pin-cookie-v1:${masterSecret}`, 'utf8').digest();
}

function encryptPassToken(rawToken, masterSecret) {
    const key = deriveAesKey(masterSecret);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(PASS_TOKEN_AAD);
    const encrypted = Buffer.concat([cipher.update(String(rawToken), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptPassToken(tokenEnc, masterSecret) {
    if (typeof tokenEnc !== 'string' || !tokenEnc.startsWith('v1:')) return null;
    const parts = tokenEnc.split(':');
    if (parts.length !== 4) return null;
    try {
        const iv = Buffer.from(parts[1], 'hex');
        const tag = Buffer.from(parts[2], 'hex');
        const ciphertext = Buffer.from(parts[3], 'hex');
        if (iv.length !== 12 || tag.length !== 16) return null;
        const key = deriveAesKey(masterSecret);
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAAD(PASS_TOKEN_AAD);
        decipher.setAuthTag(tag);
        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        return decrypted.toString('utf8');
    } catch {
        return null;
    }
}

function hashSecurityPin(pin) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(pin), salt, 64, PIN_SCRYPT_OPTIONS).toString('hex');
    return `scrypt$v1$${salt}$${derived}`;
}

function verifySecurityPin(pin, storedHash) {
    if (typeof pin !== 'string' || typeof storedHash !== 'string') return false;
    const parts = storedHash.split('$');
    if (parts.length !== 4 || parts[0] !== 'scrypt' || parts[1] !== 'v1') return false;
    const salt = parts[2];
    const expectedHex = parts[3];
    if (!salt || !expectedHex) return false;
    try {
        const expectedBuf = Buffer.from(expectedHex, 'hex');
        const derivedBuf = crypto.scryptSync(pin, salt, expectedBuf.length, PIN_SCRYPT_OPTIONS);
        return derivedBuf.length === expectedBuf.length && crypto.timingSafeEqual(derivedBuf, expectedBuf);
    } catch {
        return false;
    }
}

function buildTokenPreview(rawToken) {
    if (typeof rawToken !== 'string' || rawToken.length < 10) return '••••••';
    return `${rawToken.slice(0, 6)}...${rawToken.slice(-4)}`;
}

function buildPublicOrigin(req) {
    const configured = typeof process.env.KOINONIA_PUBLIC_ORIGIN === 'string'
        ? process.env.KOINONIA_PUBLIC_ORIGIN.trim().replace(/\/+$/, '')
        : '';
    if (configured && /^https?:\/\/[^/\s]+$/i.test(configured)) {
        return configured;
    }
    const forwardedProto = typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : '';
    const proto = forwardedProto === 'https' || (req.socket && req.socket.encrypted) ? 'https' : 'http';
    const host = (typeof req.get === 'function' && req.get('host')) || req.headers.host || 'localhost:3000';
    return `${proto}://${host}`;
}

function getCanonicalAccountIdFromAuth(auth) {
    if (!auth) return null;
    if (Number.isSafeInteger(auth.userId) && auth.userId > 0) return auth.userId;
    if (Number.isSafeInteger(auth.youthId) && auth.youthId > 0) return -auth.youthId;
    return null;
}

function buildSignedPinCookieValue(accountId, expiresAtMs, masterSecret) {
    const payload = Buffer.from(JSON.stringify({ u: accountId, exp: expiresAtMs }), 'utf8').toString('base64url');
    const sig = crypto
        .createHmac('sha256', derivePinCookieKey(masterSecret))
        .update(payload, 'utf8')
        .digest('base64url');
    return `${payload}.${sig}`;
}

function verifySignedPinCookieValue(rawValue, expectedAccountId, masterSecret) {
    if (typeof rawValue !== 'string' || expectedAccountId == null) return false;
    const dot = rawValue.indexOf('.');
    if (dot <= 0 || dot !== rawValue.lastIndexOf('.')) return false;
    const payloadPart = rawValue.slice(0, dot);
    const sigPart = rawValue.slice(dot + 1);
    if (!payloadPart || !sigPart) return false;

    const expectedSig = crypto
        .createHmac('sha256', derivePinCookieKey(masterSecret))
        .update(payloadPart, 'utf8')
        .digest();
    let providedSig;
    try {
        providedSig = Buffer.from(sigPart, 'base64url');
    } catch {
        return false;
    }
    if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
        return false;
    }

    try {
        const parsed = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
        if (!parsed || parsed.u !== expectedAccountId) return false;
        if (!Number.isFinite(parsed.exp) || parsed.exp <= Date.now()) return false;
        return true;
    } catch {
        return false;
    }
}

function expirePinUnlockCookie(req, res, { appendSetCookie, shouldUseSecureSessionCookie }) {
    const attributes = [
        `${PIN_UNLOCK_COOKIE_NAME}=`,
        'HttpOnly',
        'SameSite=Strict',
        'Path=/',
        'Max-Age=0',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
    ];
    if (shouldUseSecureSessionCookie(req)) attributes.push('Secure');
    appendSetCookie(res, attributes.join('; '));
}

function renderInactivePassHtml() {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Pass Link Inactive — FOG Portal</title>
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box; }
  .card { max-width: 440px; width: 100%; background: #1e293b; border: 1px solid #334155; border-radius: 18px; padding: 32px 26px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
  .icon { font-size: 2.8rem; margin-bottom: 12px; }
  h1 { margin: 0 0 10px; font-size: 1.4rem; color: #f8fafc; }
  p { margin: 0 0 22px; font-size: 0.96rem; line-height: 1.6; color: #cbd5e1; }
  .btn { display: inline-block; background: #f97316; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 24px; border-radius: 10px; font-size: 0.98rem; }
  .btn:hover { background: #ea580c; }
</style>
</head>
<body>
  <main class="card">
    <div class="icon" aria-hidden="true">🔐</div>
    <h1>This Quick-Login Pass Is No Longer Active</h1>
    <p>This FOG Pass link has been reset, revoked, or is invalid. Please sign in normally or ask a FOG leader for a fresh Quick-Login Pass link.</p>
    <a class="btn" href="/">Go to Portal Login</a>
  </main>
</body>
</html>`;
}

function mountFrictionlessPassRoutes(app, deps) {
    const {
        db,
        requireAuth,
        authorizeRequest,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        logActivity,
        parseCookies,
        appendSetCookie,
        shouldUseSecureSessionCookie,
        createAuthenticatedSession,
        getMasterSecret
    } = deps;

    function getSecret() {
        const secret = typeof getMasterSecret === 'function' ? getMasterSecret() : '';
        if (!secret) throw new Error('Pass encryption master secret is not initialized');
        return secret;
    }

    function setPinUnlockCookie(req, res, accountId) {
        const expiresAtMs = Date.now() + PIN_UNLOCK_TTL_MS;
        const value = buildSignedPinCookieValue(accountId, expiresAtMs, getSecret());
        const attributes = [
            `${PIN_UNLOCK_COOKIE_NAME}=${encodeURIComponent(value)}`,
            'HttpOnly',
            'SameSite=Strict',
            'Path=/',
            `Max-Age=${PIN_UNLOCK_TTL_SECONDS}`,
            `Expires=${new Date(expiresAtMs).toUTCString()}`
        ];
        if (shouldUseSecureSessionCookie(req)) attributes.push('Secure');
        appendSetCookie(res, attributes.join('; '));
        return new Date(expiresAtMs).toISOString();
    }

    function isPinUnlockedForRequest(req, accountId) {
        if (accountId == null) return false;
        const cookies = parseCookies(req);
        const cookieVal = cookies[PIN_UNLOCK_COOKIE_NAME];
        if (!cookieVal) return false;
        return verifySignedPinCookieValue(cookieVal, accountId, getSecret());
    }

    function hasPassAdminPermission(auth) {
        return Boolean(
            isStrongAdmin(auth) ||
            authorizationHasPermission(auth, 'access_directory') ||
            authorizationHasPermission(auth, 'access_permissions') ||
            authorizationHasPermission(auth, 'manage_permissions')
        );
    }

    function hasPinResetPermission(auth) {
        return Boolean(
            isStrongAdmin(auth) ||
            authorizationHasPermission(auth, 'access_permissions') ||
            authorizationHasPermission(auth, 'manage_permissions')
        );
    }

    async function findPinRecord(accountId, youthId = null) {
        let row = await dbGet(
            db,
            `SELECT user_id, pin_hash, failed_attempts, locked_until, updated_at
             FROM user_security_pins
             WHERE user_id = ?`,
            [accountId]
        );
        if (!row && youthId != null && accountId > 0) {
            row = await dbGet(
                db,
                `SELECT user_id, pin_hash, failed_attempts, locked_until, updated_at
                 FROM user_security_pins
                 WHERE user_id = ?`,
                [-youthId]
            );
        }
        return row;
    }

    async function findActivePassToken(accountId, youthId = null) {
        if (youthId != null) {
            return dbGet(
                db,
                `SELECT * FROM auth_pass_tokens
                 WHERE (user_id = ? OR youth_id = ?) AND revoked_at IS NULL
                 ORDER BY id DESC LIMIT 1`,
                [accountId, youthId]
            );
        }
        return dbGet(
            db,
            `SELECT * FROM auth_pass_tokens
             WHERE user_id = ? AND revoked_at IS NULL
             ORDER BY id DESC LIMIT 1`,
            [accountId]
        );
    }

    async function createPassTokenRow({ accountId, youthId, createdBy }) {
        const rawToken = crypto.randomBytes(32).toString('base64url');
        const tokenHash = hashPassToken(rawToken);
        const tokenEnc = encryptPassToken(rawToken, getSecret());
        const nowIso = new Date().toISOString();

        await dbRun(
            db,
            `INSERT INTO auth_pass_tokens (
                user_id, youth_id, token_hash, token_enc, created_by, created_at, last_used_at, use_count, revoked_at
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, 0, NULL)`,
            [accountId, youthId == null ? null : youthId, tokenHash, tokenEnc, createdBy || null, nowIso]
        );

        return {
            rawToken,
            createdAt: nowIso,
            lastUsedAt: null,
            useCount: 0
        };
    }

    async function getOrProvisionPassToken({ accountId, youthId, createdBy }) {
        const existing = await findActivePassToken(accountId, youthId);
        if (existing) {
            const decrypted = decryptPassToken(existing.token_enc, getSecret());
            if (decrypted) {
                return {
                    rawToken: decrypted,
                    createdAt: existing.created_at,
                    lastUsedAt: existing.last_used_at || null,
                    useCount: Number(existing.use_count || 0)
                };
            }
            // If secret changed and old ciphertext cannot be decrypted, revoke & re-provision cleanly.
            await dbRun(
                db,
                `UPDATE auth_pass_tokens SET revoked_at = ? WHERE id = ?`,
                [new Date().toISOString(), existing.id]
            );
        }
        return createPassTokenRow({ accountId, youthId, createdBy });
    }

    async function rotatePassToken({ accountId, youthId, createdBy }) {
        const nowIso = new Date().toISOString();
        if (youthId != null) {
            await dbRun(
                db,
                `UPDATE auth_pass_tokens
                 SET revoked_at = ?
                 WHERE (user_id = ? OR youth_id = ?) AND revoked_at IS NULL`,
                [nowIso, accountId, youthId]
            );
        } else {
            await dbRun(
                db,
                `UPDATE auth_pass_tokens
                 SET revoked_at = ?
                 WHERE user_id = ? AND revoked_at IS NULL`,
                [nowIso, accountId]
            );
        }
        return createPassTokenRow({ accountId, youthId, createdBy });
    }

    async function ensureUserRowForYouth(member) {
        let user = await dbGet(db, `SELECT id, username, permissions, youth_id FROM users WHERE youth_id = ?`, [member.id]);
        if (user) return user;
        const candidateUsername = (member.email && String(member.email).trim()) ||
            (member.qr_code && String(member.qr_code).trim()) ||
            `pass-member-${member.id}`;
        const existingByUsername = await dbGet(db, `SELECT id, username, permissions, youth_id FROM users WHERE username = ?`, [candidateUsername]);
        if (existingByUsername && existingByUsername.youth_id == null) {
            await dbRun(db, `UPDATE users SET youth_id = ? WHERE id = ?`, [member.id, existingByUsername.id]);
            return { ...existingByUsername, youth_id: member.id };
        }
        const safeUsername = existingByUsername ? `pass-member-${member.id}` : candidateUsername;
        const inserted = await dbRun(
            db,
            `INSERT INTO users (username, password, permissions, youth_id, created_at) VALUES (?, ?, '[]', ?, datetime('now'))`,
            [safeUsername, `pass-only:${crypto.randomBytes(16).toString('hex')}`, member.id]
        );
        return { id: inserted.lastID, username: safeUsername, permissions: '[]', youth_id: member.id };
    }

    async function resolveTargetByYouthId(youthId) {
        const member = await dbGet(db, `SELECT id, name, qr_code, email FROM youth WHERE id = ?`, [youthId]);
        if (!member) return null;
        const user = await ensureUserRowForYouth(member);
        return { accountId: user.id, youthId: member.id, member, user };
    }

    // 1. Public Frictionless Pass Login: GET /pass/:token
    app.get('/pass/:token', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const rawToken = typeof req.params.token === 'string' ? req.params.token.trim() : '';
            if (!rawToken || rawToken.length < 16 || rawToken.length > 256) {
                res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8');
                return res.send(renderInactivePassHtml());
            }

            const tokenHash = hashPassToken(rawToken);
            const tokenRow = await dbGet(
                db,
                `SELECT * FROM auth_pass_tokens WHERE token_hash = ? AND revoked_at IS NULL`,
                [tokenHash]
            );

            if (!tokenRow) {
                res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8');
                return res.send(renderInactivePassHtml());
            }

            let user = null;
            let member = null;
            if (tokenRow.user_id > 0) {
                user = await dbGet(db, `SELECT id, username, permissions, youth_id FROM users WHERE id = ?`, [tokenRow.user_id]);
                const effectiveYouthId = user && user.youth_id != null ? user.youth_id : tokenRow.youth_id;
                if (effectiveYouthId != null) {
                    member = await dbGet(db, `SELECT id, name, qr_code, email FROM youth WHERE id = ?`, [effectiveYouthId]);
                }
            } else {
                const effectiveYouthId = tokenRow.youth_id != null ? tokenRow.youth_id : Math.abs(tokenRow.user_id);
                member = await dbGet(db, `SELECT id, name, qr_code, email FROM youth WHERE id = ?`, [effectiveYouthId]);
                if (member) {
                    user = await dbGet(db, `SELECT id, username, permissions, youth_id FROM users WHERE youth_id = ?`, [member.id]);
                }
            }

            if (!user && !member) {
                res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8');
                return res.send(renderInactivePassHtml());
            }

            const sessionIdentity = {
                userId: user ? user.id : null,
                youthId: member ? member.id : (user ? user.youth_id : null),
                username: (user && user.username) || (member && (member.qr_code || member.email || member.name)) || `member-${member.id}`
            };

            const createdSession = createAuthenticatedSession(req, res, sessionIdentity, {
                ttlMs: PASS_SESSION_TTL_MS,
                sameSite: 'Lax'
            });

            // Persist 365-day session so it survives restarts
            if (createdSession && createdSession.sessionId) {
                await dbRun(
                    db,
                    `INSERT OR REPLACE INTO auth_persistent_sessions (
                        session_id, user_id, youth_id, username, created_at, expires_at
                    ) VALUES (?, ?, ?, ?, ?, ?)`,
                    [
                        createdSession.sessionId,
                        sessionIdentity.userId,
                        sessionIdentity.youthId,
                        sessionIdentity.username,
                        createdSession.createdAt,
                        createdSession.expiresAt
                    ]
                );
            }

            const nowIso = new Date().toISOString();
            await dbRun(
                db,
                `UPDATE auth_pass_tokens
                 SET last_used_at = ?, use_count = COALESCE(use_count, 0) + 1
                 WHERE id = ?`,
                [nowIso, tokenRow.id]
            );

            logActivity(
                sessionIdentity.username,
                'PASS_LINK_LOGIN',
                `Frictionless pass login (token #${tokenRow.id})`
            );

            const redirectTarget = sanitizeNextRedirect(req.query ? req.query.next : undefined);
            return res.redirect(302, redirectTarget);
        } catch (error) {
            console.error('[Frictionless Pass] Login failed:', error);
            res.status(500).setHeader('Content-Type', 'text/html; charset=utf-8');
            return res.send(renderInactivePassHtml());
        }
    });

    // 2. Authenticated Member/User Self Pass: GET /api/pass/me
    app.get('/api/pass/me', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const accountId = getCanonicalAccountIdFromAuth(req.auth);
            if (accountId == null) {
                return res.status(400).json({ success: false, error: 'Unable to resolve account for pass.' });
            }
            const actor = getCanonicalAuditActor(req.auth);
            const pass = await getOrProvisionPassToken({
                accountId,
                youthId: req.auth.youthId,
                createdBy: actor
            });
            const pinRecord = await findPinRecord(accountId, req.auth.youthId);
            const pinUnlocked = isPinUnlockedForRequest(req, accountId);
            const origin = buildPublicOrigin(req);

            return res.json({
                success: true,
                active: true,
                passUrl: `${origin}/pass/${pass.rawToken}`,
                tokenPreview: buildTokenPreview(pass.rawToken),
                createdAt: pass.createdAt,
                lastUsedAt: pass.lastUsedAt,
                useCount: pass.useCount,
                hasPin: Boolean(pinRecord),
                pinUnlocked
            });
        } catch (error) {
            console.error('[Frictionless Pass] GET /api/pass/me error:', error);
            return res.status(500).json({ success: false, error: 'Unable to load Quick-Login Pass.' });
        }
    });

    // 3. Authenticated Self Pass Rotate: POST /api/pass/me/rotate
    app.post('/api/pass/me/rotate', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const accountId = getCanonicalAccountIdFromAuth(req.auth);
            if (accountId == null) {
                return res.status(400).json({ success: false, error: 'Unable to resolve account for pass rotation.' });
            }
            const actor = getCanonicalAuditActor(req.auth);
            const pass = await rotatePassToken({
                accountId,
                youthId: req.auth.youthId,
                createdBy: actor
            });
            logActivity(actor, 'PASS_LINK_ROTATED', 'Member rotated their own Quick-Login Pass link');

            const origin = buildPublicOrigin(req);
            return res.json({
                success: true,
                active: true,
                passUrl: `${origin}/pass/${pass.rawToken}`,
                tokenPreview: buildTokenPreview(pass.rawToken),
                createdAt: pass.createdAt,
                lastUsedAt: null,
                useCount: 0
            });
        } catch (error) {
            console.error('[Frictionless Pass] POST /api/pass/me/rotate error:', error);
            return res.status(500).json({ success: false, error: 'Unable to rotate Quick-Login Pass.' });
        }
    });

    // 4. Admin Member Pass Lookup: GET /api/pass/user/:youthId
    app.get(
        '/api/pass/user/:youthId',
        (req, res, next) => authorizeRequest(req, res, next, hasPassAdminPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const youthId = parsePositiveInt(req.params.youthId);
                if (!youthId) return res.status(400).json({ success: false, error: 'Invalid member ID.' });
                const target = await resolveTargetByYouthId(youthId);
                if (!target) return res.status(404).json({ success: false, error: 'Member not found.' });

                const actor = getCanonicalAuditActor(req.auth);
                const pass = await getOrProvisionPassToken({
                    accountId: target.accountId,
                    youthId: target.youthId,
                    createdBy: actor
                });
                const pinRecord = await findPinRecord(target.accountId, target.youthId);
                const origin = buildPublicOrigin(req);

                return res.json({
                    success: true,
                    active: true,
                    youthId: target.youthId,
                    memberName: target.member.name,
                    passUrl: `${origin}/pass/${pass.rawToken}`,
                    tokenPreview: buildTokenPreview(pass.rawToken),
                    createdAt: pass.createdAt,
                    lastUsedAt: pass.lastUsedAt,
                    useCount: pass.useCount,
                    hasPin: Boolean(pinRecord)
                });
            } catch (error) {
                console.error('[Frictionless Pass] GET /api/pass/user/:youthId error:', error);
                return res.status(500).json({ success: false, error: 'Unable to load member pass link.' });
            }
        }
    );

    // 5. Admin Member Pass Rotate: POST /api/pass/user/:youthId/rotate
    app.post(
        '/api/pass/user/:youthId/rotate',
        (req, res, next) => authorizeRequest(req, res, next, hasPassAdminPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const youthId = parsePositiveInt(req.params.youthId);
                if (!youthId) return res.status(400).json({ success: false, error: 'Invalid member ID.' });
                const target = await resolveTargetByYouthId(youthId);
                if (!target) return res.status(404).json({ success: false, error: 'Member not found.' });

                const actor = getCanonicalAuditActor(req.auth);
                const pass = await rotatePassToken({
                    accountId: target.accountId,
                    youthId: target.youthId,
                    createdBy: actor
                });
                logActivity(
                    actor,
                    'PASS_LINK_ROTATED',
                    `Rotated Quick-Login Pass link for ${target.member.name} (youth #${target.youthId})`
                );

                const origin = buildPublicOrigin(req);
                return res.json({
                    success: true,
                    active: true,
                    youthId: target.youthId,
                    memberName: target.member.name,
                    passUrl: `${origin}/pass/${pass.rawToken}`,
                    tokenPreview: buildTokenPreview(pass.rawToken),
                    createdAt: pass.createdAt,
                    lastUsedAt: null,
                    useCount: 0
                });
            } catch (error) {
                console.error('[Frictionless Pass] POST /api/pass/user/:youthId/rotate error:', error);
                return res.status(500).json({ success: false, error: 'Unable to rotate member pass link.' });
            }
        }
    );

    // 6. 4-Digit PIN Status: GET /api/pin/status
    app.get('/api/pin/status', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const accountId = getCanonicalAccountIdFromAuth(req.auth);
            if (accountId == null) {
                return res.status(400).json({ success: false, error: 'Unable to resolve account.' });
            }
            const pinRecord = await findPinRecord(accountId, req.auth.youthId);
            const nowMs = Date.now();
            const lockedUntil = pinRecord && pinRecord.locked_until && Date.parse(pinRecord.locked_until) > nowMs
                ? pinRecord.locked_until
                : null;
            const pinUnlocked = Boolean(pinRecord && !lockedUntil && isPinUnlockedForRequest(req, accountId));

            return res.json({
                success: true,
                hasPin: Boolean(pinRecord),
                pinUnlocked,
                lockedUntil
            });
        } catch (error) {
            console.error('[PIN] GET /api/pin/status error:', error);
            return res.status(500).json({ success: false, error: 'Unable to check PIN status.' });
        }
    });

    // 7. 4-Digit PIN Setup: POST /api/pin/setup
    app.post('/api/pin/setup', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const accountId = getCanonicalAccountIdFromAuth(req.auth);
            if (accountId == null) {
                return res.status(400).json({ success: false, error: 'Unable to resolve account.' });
            }
            const rawPin = req.body && typeof req.body.pin === 'string' ? req.body.pin.trim() : '';
            if (!/^\d{4}$/.test(rawPin)) {
                return res.status(400).json({ success: false, error: 'PIN must be exactly 4 numeric digits.' });
            }

            const existing = await findPinRecord(accountId, req.auth.youthId);
            if (existing) {
                const alreadyUnlocked = isPinUnlockedForRequest(req, accountId);
                const currentPin = req.body && typeof req.body.currentPin === 'string' ? req.body.currentPin.trim() : '';
                if (!alreadyUnlocked && !verifySecurityPin(currentPin, existing.pin_hash)) {
                    return res.status(403).json({
                        success: false,
                        error: 'Unlock your current 4-digit PIN before changing it.'
                    });
                }
            }

            const pinHash = hashSecurityPin(rawPin);
            const nowIso = new Date().toISOString();
            await dbRun(
                db,
                `INSERT INTO user_security_pins (user_id, pin_hash, failed_attempts, locked_until, updated_at)
                 VALUES (?, ?, 0, NULL, ?)
                 ON CONFLICT(user_id) DO UPDATE SET
                     pin_hash = excluded.pin_hash,
                     failed_attempts = 0,
                     locked_until = NULL,
                     updated_at = excluded.updated_at`,
                [accountId, pinHash, nowIso]
            );

            // Clean up legacy negative-id row if user was promoted
            if (accountId > 0 && req.auth.youthId != null) {
                await dbRun(db, `DELETE FROM user_security_pins WHERE user_id = ?`, [-req.auth.youthId]);
            }

            const unlockedUntil = setPinUnlockCookie(req, res, accountId);
            logActivity(getCanonicalAuditActor(req.auth), 'PIN_SETUP', 'Configured 4-digit security PIN');

            return res.json({
                success: true,
                hasPin: true,
                pinUnlocked: true,
                unlockedUntil
            });
        } catch (error) {
            console.error('[PIN] POST /api/pin/setup error:', error);
            return res.status(500).json({ success: false, error: 'Unable to save 4-digit PIN.' });
        }
    });

    // 8. 4-Digit PIN Verify: POST /api/pin/verify
    app.post('/api/pin/verify', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const accountId = getCanonicalAccountIdFromAuth(req.auth);
            if (accountId == null) {
                return res.status(400).json({ success: false, error: 'Unable to resolve account.' });
            }
            const rawPin = req.body && typeof req.body.pin === 'string' ? req.body.pin.trim() : '';
            if (!/^\d{4}$/.test(rawPin)) {
                return res.status(400).json({ success: false, error: 'Enter a valid 4-digit PIN.' });
            }

            const pinRecord = await findPinRecord(accountId, req.auth.youthId);
            if (!pinRecord) {
                return res.status(400).json({
                    success: false,
                    error: 'No 4-digit PIN set yet. Please create one first.'
                });
            }

            const nowMs = Date.now();
            let currentFailed = Number(pinRecord.failed_attempts || 0);
            if (pinRecord.locked_until) {
                const lockedMs = Date.parse(pinRecord.locked_until);
                if (Number.isFinite(lockedMs) && lockedMs > nowMs) {
                    const retryAfterSeconds = Math.max(1, Math.ceil((lockedMs - nowMs) / 1000));
                    res.setHeader('Retry-After', String(retryAfterSeconds));
                    return res.status(429).json({
                        success: false,
                        error: 'Too many wrong PIN attempts. Please wait 5 minutes before trying again.',
                        lockedUntil: pinRecord.locked_until,
                        retryAfterSeconds
                    });
                }
                // Lockout window elapsed: reset counter
                currentFailed = 0;
            }

            const valid = verifySecurityPin(rawPin, pinRecord.pin_hash);
            const nowIso = new Date().toISOString();

            if (!valid) {
                const nextFailed = currentFailed + 1;
                if (nextFailed >= PIN_MAX_FAILED_ATTEMPTS) {
                    const lockedUntilIso = new Date(nowMs + PIN_LOCKOUT_MS).toISOString();
                    await dbRun(
                        db,
                        `UPDATE user_security_pins
                         SET failed_attempts = ?, locked_until = ?, updated_at = ?
                         WHERE user_id = ?`,
                        [nextFailed, lockedUntilIso, nowIso, pinRecord.user_id]
                    );
                    res.setHeader('Retry-After', String(Math.ceil(PIN_LOCKOUT_MS / 1000)));
                    return res.status(429).json({
                        success: false,
                        error: 'PIN locked for 5 minutes after 5 consecutive incorrect attempts.',
                        failedAttempts: nextFailed,
                        lockedUntil: lockedUntilIso,
                        retryAfterSeconds: Math.ceil(PIN_LOCKOUT_MS / 1000)
                    });
                }

                await dbRun(
                    db,
                    `UPDATE user_security_pins
                     SET failed_attempts = ?, locked_until = NULL, updated_at = ?
                     WHERE user_id = ?`,
                    [nextFailed, nowIso, pinRecord.user_id]
                );
                return res.status(401).json({
                    success: false,
                    error: `Incorrect PIN. ${PIN_MAX_FAILED_ATTEMPTS - nextFailed} attempt(s) remaining.`,
                    failedAttempts: nextFailed,
                    remainingAttempts: PIN_MAX_FAILED_ATTEMPTS - nextFailed
                });
            }

            await dbRun(
                db,
                `UPDATE user_security_pins
                 SET failed_attempts = 0, locked_until = NULL, updated_at = ?
                 WHERE user_id = ?`,
                [nowIso, pinRecord.user_id]
            );

            const unlockedUntil = setPinUnlockCookie(req, res, accountId);
            return res.json({
                success: true,
                pinUnlocked: true,
                unlockedUntil
            });
        } catch (error) {
            console.error('[PIN] POST /api/pin/verify error:', error);
            return res.status(500).json({ success: false, error: 'Unable to verify PIN.' });
        }
    });

    // 9. Admin PIN Reset: POST /api/pin/reset/:youthId
    app.post(
        '/api/pin/reset/:youthId',
        (req, res, next) => authorizeRequest(req, res, next, hasPinResetPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const youthId = parsePositiveInt(req.params.youthId);
                if (!youthId) return res.status(400).json({ success: false, error: 'Invalid member ID.' });
                const target = await resolveTargetByYouthId(youthId);
                if (!target) return res.status(404).json({ success: false, error: 'Member not found.' });

                await dbRun(
                    db,
                    `DELETE FROM user_security_pins WHERE user_id = ? OR user_id = ?`,
                    [target.accountId, -target.youthId]
                );

                logActivity(
                    getCanonicalAuditActor(req.auth),
                    'PIN_ADMIN_RESET',
                    `Reset 4-digit PIN for ${target.member.name} (youth #${target.youthId})`
                );

                return res.json({
                    success: true,
                    youthId: target.youthId,
                    memberName: target.member.name,
                    reset: true
                });
            } catch (error) {
                console.error('[PIN] POST /api/pin/reset/:youthId error:', error);
                return res.status(500).json({ success: false, error: 'Unable to reset member PIN.' });
            }
        }
    );
}

module.exports = {
    PASS_SESSION_TTL_SECONDS,
    PASS_SESSION_TTL_MS,
    PIN_UNLOCK_COOKIE_NAME,
    PIN_UNLOCK_TTL_SECONDS,
    sanitizeNextRedirect,
    hashPassToken,
    encryptPassToken,
    decryptPassToken,
    hashSecurityPin,
    verifySecurityPin,
    expirePinUnlockCookie,
    mountFrictionlessPassRoutes
};
