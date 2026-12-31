'use strict';

/**
 * FOG Portal v188 — Community-Stewarded Campfires Routes
 * routes/koinonia-campfires.js
 *
 * Public/Actor routes:  /api/koinonia/public/campfires/* (Cache-Control: no-store)
 * Steward/Oversight:    /api/koinonia/campfires/* (requireAuth + requireNonExplorer + RBAC)
 */

const {
    resolveKoinoniaActor
} = require('../lib/koinonia-guest');
const {
    PENDING_STEWARD_CAP,
    ACTIVE_CAMPFIRE_MAX_MEMBERS,
    MIN_CAMPFIRE_MAX_MEMBERS,
    MAX_CREATED_CAMPFIRES,
    MAX_JOINED_CAMPFIRES,
    CAMPFIRE_PRESET_NAMES,
    CAMPFIRE_EMBLEMS,
    CAMPFIRE_PRESET_CHEERS,
    isApprovedCampfireSteward,
    isCampfireOversightLeader,
    createCampfire,
    joinCampfireByCode,
    listMyCampfires,
    getCampfireById,
    sendCampfireCheer,
    leaveCampfire,
    deleteCampfire,
    listStewardQueue,
    claimCampfireAsSteward,
    postCampfireEventInvite,
    updateCampfireSettings,
    getCampfireOversight,
    promoteCampfireToFireCircle,
    archiveCampfire
} = require('../lib/koinonia-campfires');

function setNoStoreHeaders(res) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Cookie');
    res.setHeader('X-Content-Type-Options', 'nosniff');
}

function mountKoinoniaCampfireRoutes(app, deps = {}) {
    const {
        db,
        requireAuth,
        requireNonExplorer,
        loadOptionalAuthorizationContext,
        logActivity
    } = deps;

    if (!app || !db || typeof requireAuth !== 'function') {
        throw new TypeError('mountKoinoniaCampfireRoutes requires app, db, and requireAuth.');
    }

    const nonExplorerGate = typeof requireNonExplorer === 'function'
        ? requireNonExplorer
        : requireAuth;

    async function requireCampfireSteward(req, res, next) {
        setNoStoreHeaders(res);
        try {
            const approved = await isApprovedCampfireSteward(db, req.auth);
            if (!approved) {
                return res.status(403).json({
                    ok: false,
                    code: 'STEWARD_REQUIRED',
                    error: 'Only approved Torchbearers Companions (Stewards) can access this Campfire leadership action.'
                });
            }
            return next();
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] Steward check failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to verify Companion permission.' });
        }
    }

    function requireCampfireOversight(req, res, next) {
        setNoStoreHeaders(res);
        if (!isCampfireOversightLeader(req.auth)) {
            return res.status(403).json({
                ok: false,
                code: 'OVERSIGHT_REQUIRED',
                error: 'Only Shepherd Leads, Discipleship Leads, or Admins can access Campfire Oversight.'
            });
        }
        return next();
    }

    // =========================================================================
    // PUBLIC / ACTOR ROUTES (/api/koinonia/public/campfires/*)
    // =========================================================================
    app.get('/api/koinonia/public/campfires/options', (_req, res) => {
        setNoStoreHeaders(res);
        return res.status(200).json({
            ok: true,
            presetNames: CAMPFIRE_PRESET_NAMES,
            emblems: CAMPFIRE_EMBLEMS,
            presetCheers: CAMPFIRE_PRESET_CHEERS,
            limits: {
                pendingStewardCap: PENDING_STEWARD_CAP,
                minMembers: MIN_CAMPFIRE_MAX_MEMBERS,
                maxMembers: ACTIVE_CAMPFIRE_MAX_MEMBERS,
                maxCreated: MAX_CREATED_CAMPFIRES,
                maxJoined: MAX_JOINED_CAMPFIRES
            },
            note: 'Campfires are safe, preset-only friend groups guided by Torchbearers Companions that can graduate into official FOG Fire Circles.'
        });
    });

    app.get('/api/koinonia/public/campfires/mine', async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const result = await listMyCampfires(db, { actor });
            return res.status(result.status || 200).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] GET /mine failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load your Campfires.' });
        }
    });

    app.post('/api/koinonia/public/campfires', async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const result = await createCampfire(db, { actor, body });
            if (!result.ok) {
                return res.status(result.status || 400).json(result);
            }
            return res.status(result.status || 201).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST / failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create Campfire right now.' });
        }
    });

    app.post('/api/koinonia/public/campfires/join', async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const code = body.inviteCode !== undefined ? body.inviteCode : (body.invite_code !== undefined ? body.invite_code : body.code);
            const result = await joinCampfireByCode(db, { actor, inviteCode: code });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST /join failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to join Campfire right now.' });
        }
    });

    app.get('/api/koinonia/public/campfires/:id', async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const result = await getCampfireById(db, { actor, campfireId: req.params.id });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] GET /:id failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Campfire details.' });
        }
    });

    app.post('/api/koinonia/public/campfires/:id/cheers', async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const result = await sendCampfireCheer(db, { actor, campfireId: req.params.id, body });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST /:id/cheers failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send Campfire cheer.' });
        }
    });

    app.post('/api/koinonia/public/campfires/:id/leave', async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const result = await leaveCampfire(db, { actor, campfireId: req.params.id });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST /:id/leave failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to leave Campfire.' });
        }
    });

    // =========================================================================
    // STEWARD & SHEPHERD OVERSIGHT ROUTES (/api/koinonia/campfires/*)
    // =========================================================================
    app.get('/api/koinonia/campfires/steward-queue', requireAuth, nonExplorerGate, requireCampfireSteward, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const result = await listStewardQueue(db, { auth: req.auth });
            return res.status(200).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] GET /steward-queue failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Companion Queue.' });
        }
    });

    app.post('/api/koinonia/campfires/:id/claim-steward', requireAuth, nonExplorerGate, requireCampfireSteward, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const result = await claimCampfireAsSteward(db, { auth: req.auth, campfireId: req.params.id });
            if (result.ok && typeof logActivity === 'function') {
                logActivity(req.auth.username || 'Steward', 'KOINONIA_CAMPFIRE_CLAIMED', `Claimed Campfire ${req.params.id} as Companion`);
            }
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST /:id/claim-steward failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to claim Campfire as Companion.' });
        }
    });

    app.post('/api/koinonia/campfires/:id/invite-event', requireAuth, nonExplorerGate, requireCampfireSteward, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const eventId = body.eventId !== undefined ? body.eventId : body.event_id;
            const result = await postCampfireEventInvite(db, { auth: req.auth, campfireId: req.params.id, eventId });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST /:id/invite-event failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to share event invite.' });
        }
    });

    app.patch('/api/koinonia/campfires/:id/settings', requireAuth, nonExplorerGate, requireCampfireSteward, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const result = await updateCampfireSettings(db, { auth: req.auth, campfireId: req.params.id, body });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] PATCH /:id/settings failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update Campfire settings.' });
        }
    });

    app.get('/api/koinonia/campfires/oversight', requireAuth, nonExplorerGate, requireCampfireOversight, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const result = await getCampfireOversight(db, { auth: req.auth });
            return res.status(200).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] GET /oversight failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Campfire Oversight.' });
        }
    });

    app.post('/api/koinonia/campfires/:id/promote-fire-circle', requireAuth, nonExplorerGate, requireCampfireOversight, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const result = await promoteCampfireToFireCircle(db, { auth: req.auth, campfireId: req.params.id, body });
            if (result.ok && typeof logActivity === 'function') {
                logActivity(req.auth.username || 'Leader', 'KOINONIA_CAMPFIRE_PROMOTED', `Promoted Campfire ${req.params.id} to Fire Circle #${result.promotedSmallGroupId}`);
            }
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            const status = err && err.status ? err.status : 500;
            return res.status(status).json({
                ok: false,
                code: (err && err.code) || 'PROMOTE_FAILED',
                error: (err && err.message) || 'Unable to promote Campfire to Fire Circle.'
            });
        }
    });

    app.post('/api/koinonia/campfires/:id/leave', requireAuth, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const actor = { mode: 'member', auth: req.auth };
            const result = await leaveCampfire(db, { actor, campfireId: req.params.id });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST /campfires/:id/leave failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to leave Campfire.' });
        }
    });

    app.delete('/api/koinonia/campfires/:id', requireAuth, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const result = await deleteCampfire(db, { auth: req.auth, campfireId: req.params.id });
            if (result.ok && typeof logActivity === 'function') {
                logActivity(req.auth.username || 'Member', 'KOINONIA_CAMPFIRE_DELETED', `Deleted Campfire ${req.params.id}`);
            }
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] DELETE /:id failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to delete Campfire.' });
        }
    });

    app.post('/api/koinonia/campfires/:id/archive', requireAuth, nonExplorerGate, requireCampfireOversight, async (req, res) => {
        setNoStoreHeaders(res);
        try {
            const result = await archiveCampfire(db, { auth: req.auth, campfireId: req.params.id });
            if (result.ok && typeof logActivity === 'function') {
                logActivity(req.auth.username || 'Leader', 'KOINONIA_CAMPFIRE_ARCHIVED', `Archived Campfire ${req.params.id}`);
            }
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA CAMPFIRES] POST /:id/archive failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to archive Campfire.' });
        }
    });
}

module.exports = {
    mountKoinoniaCampfireRoutes
};
