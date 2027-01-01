/* ==========================================================================
   FOG Portal v188 — Community-Stewarded Campfires UI
   public/js/koinonia-campfires-ui.js

   Loaded on BOTH public/play.html and public/index.html (window.KoinoniaCampfiresUI).
   Terminology Lock: ALWAYS "Campfires" (graduating to official FOG "Fire Circles").
   NEVER uses "Koinonia Circles".
   - 100% delegated data-kcf-* listeners, strict escapeHtml()
   - Zero free-text chat inputs; preset names, emblems, and cheers only
   - Portrait bottom-sheet / landscape centered card (max-height: 88dvh)
   - Tabs: My Campfires, Create / Join, Companion Queue (Stewards), Shepherd Oversight (Leaders)
   ========================================================================== */
(function initKoinoniaCampfiresUI(global) {
    'use strict';

    const OVERLAY_ID = 'koinoniaCampfiresOverlay';

    const state = {
        isOpen: false,
        tab: 'mine', // 'mine' | 'create' | 'queue' | 'oversight'
        options: null,
        campfires: [],
        activeCampfireId: null,
        queue: [],
        oversight: null,
        quota: { createdCount: 0, maxCreated: 3, joinedCount: 0, maxJoined: 15 },
        explainerOpen: false,
        confirmDeleteId: null,
        capabilities: { isSteward: false, isOversight: false },
        selectedPresetName: 'Sunset Crew',
        selectedEmblem: 'flame',
        joinCodeInput: '',
        customNameInput: '',
        statusMsg: '',
        errorMsg: '',
        loading: false,
        callbacks: {}
    };

    let overlayEl = null;

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function emblemIcon(key) {
        const list = (state.options && state.options.emblems) || [];
        const match = list.find((e) => e.key === key);
        return match ? match.icon : '🔥';
    }

    function statusBadgeHtml(status) {
        if (status === 'active') return '<span class="kcf-badge kcf-badge--active">🔥 Active</span>';
        if (status === 'pending_steward') return '<span class="kcf-badge kcf-badge--pending">⏳ Waiting for Companion (4-seat preview)</span>';
        if (status === 'needs_steward') return '<span class="kcf-badge kcf-badge--needs">🧭 Needs New Companion</span>';
        return '<span class="kcf-badge kcf-badge--archived">📦 Archived</span>';
    }

    async function apiFetch(url, options = {}) {
        const res = await fetch(url, {
            credentials: 'same-origin',
            cache: 'no-store',
            ...options,
            headers: {
                Accept: 'application/json',
                ...(options.body ? { 'Content-Type': 'application/json' } : {}),
                ...(options.headers || {})
            }
        });
        const data = await res.json().catch(() => ({ ok: false, error: 'Invalid response' }));
        return { ok: res.ok && data && data.ok !== false, status: res.status, data };
    }

    async function loadInitialData(prefillCode = '') {
        state.loading = true;
        state.errorMsg = '';
        render();

        const [optRes, mineRes] = await Promise.all([
            apiFetch('/api/koinonia/public/campfires/options'),
            apiFetch('/api/koinonia/public/campfires/mine')
        ]);

        if (optRes.ok && optRes.data) {
            state.options = optRes.data;
            if (Array.isArray(optRes.data.presetNames) && optRes.data.presetNames.length > 0 && !optRes.data.presetNames.includes(state.selectedPresetName)) {
                state.selectedPresetName = optRes.data.presetNames[0];
            }
        }
        if (mineRes.ok && mineRes.data) {
            state.campfires = Array.isArray(mineRes.data.campfires) ? mineRes.data.campfires : [];
            state.capabilities = mineRes.data.capabilities || { isSteward: false, isOversight: false };
            if (mineRes.data.quota && typeof mineRes.data.quota === 'object') {
                state.quota = {
                    createdCount: Number(mineRes.data.quota.createdCount) || 0,
                    maxCreated: Number(mineRes.data.quota.maxCreated) || 3,
                    joinedCount: Number(mineRes.data.quota.joinedCount) || state.campfires.length,
                    maxJoined: Number(mineRes.data.quota.maxJoined) || 15
                };
            }
            if (state.campfires.length > 0 && !state.campfires.some((c) => c.id === state.activeCampfireId)) {
                state.activeCampfireId = state.campfires[0].id;
            }
        }

        if (prefillCode) {
            state.joinCodeInput = String(prefillCode).trim().toUpperCase().slice(0, 6);
            state.tab = 'create';
        } else if (state.campfires.length === 0 && state.tab === 'mine') {
            state.tab = 'create';
        }

        state.loading = false;
        render();

        if (state.capabilities.isSteward && state.tab === 'queue') {
            void loadStewardQueue();
        }
        if (state.capabilities.isOversight && state.tab === 'oversight') {
            void loadOversight();
        }
    }

    async function loadStewardQueue() {
        const res = await apiFetch('/api/koinonia/campfires/steward-queue');
        if (res.ok && res.data) {
            state.queue = Array.isArray(res.data.queue) ? res.data.queue : [];
            render();
        }
    }

    async function loadOversight() {
        const res = await apiFetch('/api/koinonia/campfires/oversight');
        if (res.ok && res.data) {
            state.oversight = res.data;
            render();
        }
    }

    async function handleCreateCampfire() {
        state.errorMsg = '';
        state.statusMsg = '';
        const payload = {
            presetName: state.selectedPresetName,
            emblemKey: state.selectedEmblem
        };
        if (state.capabilities.isSteward && state.customNameInput.trim()) {
            payload.customName = state.customNameInput.trim();
        }
        const res = await apiFetch('/api/koinonia/public/campfires', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Could not create Campfire.';
            render();
            return;
        }
        state.customNameInput = '';
        state.statusMsg = res.data.campfire && res.data.campfire.status === 'active'
            ? '🔥 Campfire created and active!'
            : '⏳ Campfire created! Share your 6-char invite code (up to 4 founding seats while waiting for a Companion).';
        state.activeCampfireId = res.data.campfire ? res.data.campfire.id : null;
        state.tab = 'mine';
        await loadInitialData();
    }

    async function handleJoinCampfire(codeRaw) {
        state.errorMsg = '';
        state.statusMsg = '';
        const code = String(codeRaw || state.joinCodeInput || '').trim().toUpperCase();
        if (!code) {
            state.errorMsg = 'Enter a 6-character Campfire invite code.';
            render();
            return;
        }
        const res = await apiFetch('/api/koinonia/public/campfires/join', {
            method: 'POST',
            body: JSON.stringify({ inviteCode: code })
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Unable to join that Campfire.';
            render();
            return;
        }
        state.joinCodeInput = '';
        state.activeCampfireId = res.data.campfire ? res.data.campfire.id : null;
        state.statusMsg = res.data.activated
            ? '🔥 You joined as Companion and activated this Campfire!'
            : '🎉 Joined Campfire!';
        state.tab = 'mine';
        await loadInitialData();
    }

    async function handleSendCheer(campfireId, presetCode) {
        state.errorMsg = '';
        state.statusMsg = '';
        const res = await apiFetch(`/api/koinonia/public/campfires/${encodeURIComponent(campfireId)}/cheers`, {
            method: 'POST',
            body: JSON.stringify({ presetCode })
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Unable to send cheer.';
            render();
            return;
        }
        state.statusMsg = `✨ Cheer sent! +5 lanterns added to today's Community Goal.`;
        if (state.callbacks && typeof state.callbacks.onGoalUpdated === 'function' && res.data.communityGoal) {
            state.callbacks.onGoalUpdated(res.data.communityGoal);
        }
        await loadInitialData();
    }

    async function handleDeleteCampfire(campfireId) {
        state.errorMsg = '';
        state.statusMsg = '';
        state.confirmDeleteId = null;
        const res = await apiFetch(`/api/koinonia/campfires/${encodeURIComponent(campfireId)}`, {
            method: 'DELETE'
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Could not delete Campfire.';
            render();
            return;
        }
        state.statusMsg = '🗑️ Campfire deleted. You now have a free Campfire slot!';
        state.activeCampfireId = null;
        await loadInitialData();
    }

    async function handleLeaveCampfire(campfireId) {
        state.errorMsg = '';
        state.statusMsg = '';
        const res = await apiFetch(`/api/koinonia/public/campfires/${encodeURIComponent(campfireId)}/leave`, {
            method: 'POST',
            body: JSON.stringify({})
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Could not leave Campfire.';
            render();
            return;
        }
        state.statusMsg = res.data.shiftedToNeedsSteward
            ? 'You left this Campfire. It is safely paused while awaiting a new Companion.'
            : 'You left the Campfire.';
        state.activeCampfireId = null;
        await loadInitialData();
    }

    async function handleClaimSteward(campfireId) {
        state.errorMsg = '';
        state.statusMsg = '';
        const res = await apiFetch(`/api/koinonia/campfires/${encodeURIComponent(campfireId)}/claim-steward`, {
            method: 'POST',
            body: JSON.stringify({})
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Unable to join as Companion.';
            render();
            return;
        }
        state.statusMsg = '🔥 Campfire activated! Up to 12 friends can now gather and share cheers.';
        state.activeCampfireId = campfireId;
        state.tab = 'mine';
        await loadInitialData();
        await loadStewardQueue();
    }

    async function handlePromoteToFireCircle(campfireId) {
        state.errorMsg = '';
        state.statusMsg = '';
        const res = await apiFetch(`/api/koinonia/campfires/${encodeURIComponent(campfireId)}/promote-fire-circle`, {
            method: 'POST',
            body: JSON.stringify({})
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Unable to promote to Fire Circle.';
            render();
            return;
        }
        state.statusMsg = `⭕ Promoted to official FOG Fire Circle (#${res.data.promotedSmallGroupId})!`;
        await loadOversight();
        await loadInitialData();
    }

    async function handleArchiveCampfire(campfireId) {
        state.errorMsg = '';
        state.statusMsg = '';
        const res = await apiFetch(`/api/koinonia/campfires/${encodeURIComponent(campfireId)}/archive`, {
            method: 'POST',
            body: JSON.stringify({})
        });
        if (!res.ok) {
            state.errorMsg = (res.data && res.data.error) || 'Unable to archive Campfire.';
            render();
            return;
        }
        state.statusMsg = 'Campfire archived.';
        await loadOversight();
        await loadInitialData();
    }

    function copyInviteLink(code) {
        const url = `https://koinonia.fogmin.site/?campfire=${encodeURIComponent(code)}`;
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(url).catch(() => {});
        }
        state.statusMsg = `🔗 Invite link copied: ${url}`;
        render();
    }

    function renderMyCampfiresTab() {
        if (state.campfires.length === 0) {
            return `
                <div class="kcf-empty">
                    <p>You haven't joined a Campfire yet.</p>
                    <button type="button" class="kcf-btn kcf-btn--primary" data-kcf-tab="create">🔥 Start or Join a Campfire</button>
                </div>
            `;
        }

        const switcherHtml = state.campfires.length > 1
            ? `<div class="kcf-switcher">${state.campfires.map((c) => `
                <button type="button" class="kcf-pill ${c.id === state.activeCampfireId ? 'is-selected' : ''}" data-kcf-select="${escapeHtml(c.id)}">
                    ${escapeHtml(emblemIcon(c.emblemKey))} ${escapeHtml(c.name)}
                </button>
            `).join('')}</div>`
            : '';

        const cf = state.campfires.find((c) => c.id === state.activeCampfireId) || state.campfires[0];
        const cheers = (state.options && state.options.presetCheers) || {};
        const cheerButtons = Object.entries(cheers).map(([code, label]) => `
            <button type="button" class="kcf-cheer-btn" data-kcf-cheer-cf="${escapeHtml(cf.id)}" data-kcf-cheer-code="${escapeHtml(code)}" ${cf.canCheer ? '' : 'disabled'}>
                ${escapeHtml(label)}
            </button>
        `).join('');

        const membersHtml = (cf.members || []).map((m) => `
            <span class="kcf-member-chip">
                <strong>${escapeHtml(m.displayName)}</strong>
                <small>${escapeHtml(m.role === 'steward' ? 'Companion' : (m.role === 'founder' ? 'Founder' : 'Friend'))}</small>
            </span>
        `).join('');

        const feedHtml = (cf.activities || []).slice(0, 8).map((a) => {
            if (a.activityKind === 'preset_cheer') {
                return `<div class="kcf-feed-row"><strong>${escapeHtml(a.actorName)}</strong>: ${escapeHtml(a.presetLabel || '🔥 Cheer!')}</div>`;
            }
            if (a.activityKind === 'event_invite' && a.eventCard) {
                return `
                    <div class="kcf-event-card">
                        <div>📅 <strong>${escapeHtml(a.eventCard.title)}</strong> · ${escapeHtml(a.eventCard.eventDate)} (${escapeHtml(a.eventCard.venue)})</div>
                        <a href="${escapeHtml(a.eventCard.preregUrl)}" class="kcf-link">Join Us in Real Life →</a>
                    </div>
                `;
            }
            if (a.activityKind === 'steward_joined') {
                return `<div class="kcf-feed-row">🔥 <strong>${escapeHtml(a.actorName)}</strong> joined as Torchbearers Companion!</div>`;
            }
            if (a.activityKind === 'promoted_fire_circle') {
                return `<div class="kcf-feed-row">⭕ Graduated into an official FOG Fire Circle!</div>`;
            }
            return `<div class="kcf-feed-row">✨ <strong>${escapeHtml(a.actorName)}</strong> · ${escapeHtml(a.activityKind.replace(/_/g, ' '))}</div>`;
        }).join('');

        return `
            ${switcherHtml}
            <div class="kcf-detail">
                <div class="kcf-detail__head">
                    <div>
                        <h3 class="kcf-cf-name">${escapeHtml(emblemIcon(cf.emblemKey))} ${escapeHtml(cf.name)}</h3>
                        <div class="kcf-meta-row">
                            ${statusBadgeHtml(cf.status)}
                            <span class="kcf-seats">${Number(cf.memberCount)} / ${Number(cf.effectiveCap)} seats</span>
                            <span class="kcf-sparks">✨ ${Number(cf.sharedSparks)} Sparks</span>
                        </div>
                    </div>
                    <div class="kcf-code-box">
                        <small>Invite Code</small>
                        <strong>${escapeHtml(cf.inviteCode)}</strong>
                        <button type="button" class="kcf-copy-btn" data-kcf-copy="${escapeHtml(cf.inviteCode)}">Copy Link</button>
                    </div>
                </div>

                ${cf.promotedFireCircleName ? `
                    <div class="kcf-promoted-banner">⭕ Official FOG Fire Circle: <strong>${escapeHtml(cf.promotedFireCircleName)}</strong></div>
                ` : ''}

                <div class="kcf-section">
                    <div class="kcf-section__label">Campfire Crew</div>
                    <div class="kcf-members-row">${membersHtml}</div>
                </div>

                <div class="kcf-section">
                    <div class="kcf-section__label">Safe Preset Cheers ${cf.canCheer ? '(+5 🏮 Community Goal)' : '(Unlocks once a Companion activates)'}</div>
                    <div class="kcf-cheers-grid">${cheerButtons}</div>
                </div>

                <div class="kcf-section">
                    <div class="kcf-section__label">Recent Campfire Moments</div>
                    <div class="kcf-feed">${feedHtml || '<div class="kcf-empty-sm">No moments yet — send the first cheer!</div>'}</div>
                </div>

                <div class="kcf-footer-actions">
                    <button type="button" class="kcf-btn kcf-btn--secondary" data-kcf-launch-coop="1">⚓ Launch Builders Bay Co-Op</button>
                    <button type="button" class="kcf-btn kcf-btn--ghost" data-kcf-leave="${escapeHtml(cf.id)}">Leave Campfire</button>
                    ${(cf.isCreator || state.capabilities.isOversight) ? (
                        state.confirmDeleteId === cf.id
                            ? `<button type="button" class="kcf-btn kcf-btn--danger" data-kcf-delete-confirm="${escapeHtml(cf.id)}">Confirm Delete</button>
                               <button type="button" class="kcf-btn kcf-btn--ghost" data-kcf-delete-cancel="1">Cancel</button>`
                            : `<button type="button" class="kcf-btn kcf-btn--ghost kcf-btn--danger-outline" data-kcf-delete-prompt="${escapeHtml(cf.id)}">🗑️ Delete Campfire</button>`
                    ) : ''}
                </div>
                ${state.actorMode === 'guest' ? `
                <div class="kst-guest-cta">
                    <span>Keep your Campfires across devices!</span>
                    <a class="kcf-link" href="/play/join?return=/play&campfire=${encodeURIComponent(cf.inviteCode || '')}">Save Progress &amp; Register →</a>
                </div>` : ''}
            </div>
        `;
    }

    function renderCreateJoinTab() {
        const names = (state.options && state.options.presetNames) || ['Sunset Crew', 'Harbor Squad', 'Summit Seekers'];
        const emblems = (state.options && state.options.emblems) || [{ key: 'flame', icon: '🔥', label: 'Flame' }];

        return `
            <div class="kcf-split">
                <div class="kcf-panel">
                    <h4>Join with a 6-Character Code</h4>
                    <p class="kcf-hint">Got a Campfire code from a friend? Pop it in below.</p>
                    <form class="kcf-join-form" data-kcf-join-form="1">
                        <input type="text" class="kcf-input" name="inviteCode" maxlength="6" autocomplete="off" spellcheck="false"
                            placeholder="e.g. ABC234" value="${escapeHtml(state.joinCodeInput)}">
                        <button type="submit" class="kcf-btn kcf-btn--primary">Join Campfire</button>
                    </form>
                </div>

                <div class="kcf-panel">
                    <h4>Start a New Campfire (5 Seconds)</h4>
                    <p class="kcf-hint">Pick a preset name &amp; emblem. ${state.capabilities.isSteward ? 'As an approved Companion, your Campfire opens immediately with up to 12 seats!' : 'Starts with 4 founding seats and unlocks 12 seats + cheers once a Torchbearers Companion joins!'}</p>
                    <div class="kcf-section__label">Campfire Name</div>
                    <div class="kcf-chip-grid">
                        ${names.map((n) => `
                            <button type="button" class="kcf-chip ${state.selectedPresetName === n ? 'is-selected' : ''}" data-kcf-preset-name="${escapeHtml(n)}">${escapeHtml(n)}</button>
                        `).join('')}
                    </div>
                    <div class="kcf-section__label">Emblem</div>
                    <div class="kcf-chip-grid">
                        ${emblems.map((e) => `
                            <button type="button" class="kcf-chip ${state.selectedEmblem === e.key ? 'is-selected' : ''}" data-kcf-emblem="${escapeHtml(e.key)}">${escapeHtml(e.icon)} ${escapeHtml(e.label)}</button>
                        `).join('')}
                    </div>
                    ${state.capabilities.isSteward ? `
                        <div class="kcf-section__label">Optional Custom Name (Companion only, <=20 chars)</div>
                        <input type="text" class="kcf-input" data-kcf-custom-name="1" maxlength="20" placeholder="Optional custom name" value="${escapeHtml(state.customNameInput)}">
                    ` : ''}
                    <button type="button" class="kcf-btn kcf-btn--primary" data-kcf-create="1">🔥 Create Campfire</button>
                </div>
            </div>
        `;
    }

    function renderStewardQueueTab() {
        if (!state.capabilities.isSteward) {
            return '<div class="kcf-empty">Companion Queue is available for approved Torchbearers Companions.</div>';
        }
        if (state.queue.length === 0) {
            return '<div class="kcf-empty">All Campfires currently have an active Torchbearers Companion! 🎉</div>';
        }
        return `
            <div class="kcf-list">
                ${state.queue.map((cf) => `
                    <div class="kcf-row-card">
                        <div>
                            <strong>${escapeHtml(emblemIcon(cf.emblemKey))} ${escapeHtml(cf.name)}</strong>
                            <div class="kcf-meta-row">${statusBadgeHtml(cf.status)} <span>${Number(cf.memberCount)} friends waiting</span> · <code>${escapeHtml(cf.inviteCode)}</code></div>
                        </div>
                        <button type="button" class="kcf-btn kcf-btn--primary" data-kcf-claim="${escapeHtml(cf.id)}">🔥 Join as Companion</button>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function renderOversightTab() {
        if (!state.capabilities.isOversight) {
            return '<div class="kcf-empty">Shepherd Oversight is reserved for Shepherd Leads, Discipleship Leads, and Admins.</div>';
        }
        if (!state.oversight) {
            return '<div class="kcf-empty">Loading Shepherd Oversight…</div>';
        }
        const s = state.oversight.summary || {};
        const list = state.oversight.campfires || [];
        return `
            <div class="kcf-oversight-stats">
                <span>Total: <strong>${Number(s.total) || 0}</strong></span>
                <span>Active: <strong>${Number(s.active) || 0}</strong></span>
                <span>Pending: <strong>${Number(s.pendingSteward) || 0}</strong></span>
                <span>Needs Companion: <strong>${Number(s.needsSteward) || 0}</strong></span>
                <span>Fire Circles: <strong>${Number(s.promoted) || 0}</strong></span>
            </div>
            <div class="kcf-list">
                ${list.map((cf) => `
                    <div class="kcf-row-card">
                        <div>
                            <strong>${escapeHtml(emblemIcon(cf.emblemKey))} ${escapeHtml(cf.name)}</strong>
                            <div class="kcf-meta-row">
                                ${statusBadgeHtml(cf.status)}
                                <span>${Number(cf.memberCount)} members · ${Number(cf.stewardCount)} Companions</span>
                                ${cf.promotedSmallGroupId ? `<span class="kcf-badge kcf-badge--active">⭕ Fire Circle #${Number(cf.promotedSmallGroupId)}</span>` : ''}
                            </div>
                        </div>
                        <div class="kcf-row-actions">
                            ${!cf.promotedSmallGroupId && cf.status !== 'archived' ? `<button type="button" class="kcf-btn kcf-btn--primary" data-kcf-promote="${escapeHtml(cf.id)}">⭕ Promote to Fire Circle</button>` : ''}
                            ${cf.status !== 'archived' ? `<button type="button" class="kcf-btn kcf-btn--ghost" data-kcf-archive="${escapeHtml(cf.id)}">Archive</button>` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function render() {
        if (!overlayEl) return;
        const bodyHtml = state.loading
            ? '<div class="kcf-empty">Loading Campfires…</div>'
            : (state.tab === 'create'
                ? renderCreateJoinTab()
                : (state.tab === 'queue'
                    ? renderStewardQueueTab()
                    : (state.tab === 'oversight' ? renderOversightTab() : renderMyCampfiresTab())));

        const q = state.quota || { createdCount: 0, maxCreated: 3, joinedCount: state.campfires.length, maxJoined: 15 };
        overlayEl.innerHTML = `
            <div class="kcf-sheet kcf-modal">
                <div class="kcf-head">
                    <button type="button" class="eh-modal-back-btn" data-kcf-close="1" data-kcf-back-btn="1" aria-label="Back to Koinonia Island">← Back</button>
<div>
                        <span class="kcf-eyebrow">Community-Stewarded Fellowship Groups</span>
                        <div class="kcf-title-row">
                            <h2 class="kcf-title">🔥 Campfires</h2>
                            <button type="button" class="eh-campfire-explainer-btn" data-eh-campfire-explainer="1" aria-expanded="${state.explainerOpen ? 'true' : 'false'}" aria-label="What is a Campfire?" title="What is a Campfire?">?</button>
                        </div>
                        <div class="kcf-quota-line" data-kcf-quota="1">Created: <strong>${Number(q.createdCount) || 0} / ${Number(q.maxCreated) || 3}</strong> · Joined: <strong>${Number(q.joinedCount) || 0} / ${Number(q.maxJoined) || 15}</strong></div>
                    </div>
                    <button type="button" class="kcf-close" data-kcf-close="1" aria-label="Close">✕</button>
                </div>

                ${state.explainerOpen ? `
                <div class="eh-campfire-explainer-popover" data-eh-campfire-explainer-popover="1" role="note">
                    <strong>What is a Campfire?</strong>
                    <p>Campfires are informal, welcoming fellowship &amp; play groups. Once a Campfire gathers actively in real life, leaders can convert it into a permanent official Fire Circle!</p>
                </div>` : ''}

                <div class="kcf-tabs" role="tablist">
                    <button type="button" class="kcf-tab ${state.tab === 'mine' ? 'is-active' : ''}" data-kcf-tab="mine">My Campfires (${state.campfires.length})</button>
                    <button type="button" class="kcf-tab ${state.tab === 'create' ? 'is-active' : ''}" data-kcf-tab="create">Create / Join</button>
                    ${state.capabilities.isSteward ? `<button type="button" class="kcf-tab ${state.tab === 'queue' ? 'is-active' : ''}" data-kcf-tab="queue">Companion Queue</button>` : ''}
                    ${state.capabilities.isOversight ? `<button type="button" class="kcf-tab ${state.tab === 'oversight' ? 'is-active' : ''}" data-kcf-tab="oversight">Shepherd Oversight</button>` : ''}
                </div>

                <div class="kcf-body" data-scrollable="1">
                    ${state.errorMsg ? `<div class="kcf-alert kcf-alert--err" role="alert">${escapeHtml(state.errorMsg)}</div>` : ''}
                    ${state.statusMsg ? `<div class="kcf-alert kcf-alert--ok" role="status">${escapeHtml(state.statusMsg)}</div>` : ''}
                    ${bodyHtml}
                </div>
            </div>
        `;
    }

    function ensureOverlay() {
        if (overlayEl) return overlayEl;
        const existing = document.getElementById(OVERLAY_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        overlayEl = document.createElement('div');
        overlayEl.id = OVERLAY_ID;
        overlayEl.className = 'kcf-overlay';
        overlayEl.setAttribute('role', 'dialog');
        overlayEl.setAttribute('aria-modal', 'true');
        overlayEl.setAttribute('aria-label', 'Koinonia Campfires');
        document.body.appendChild(overlayEl);

        overlayEl.addEventListener('click', (event) => {
            const target = event.target;
            if (!target || !target.closest) return;
            if (target === overlayEl || target.closest('[data-kcf-close]')) {
                close();
                return;
            }
            const tabBtn = target.closest('[data-kcf-tab]');
            if (tabBtn) {
                state.tab = tabBtn.getAttribute('data-kcf-tab') || 'mine';
                state.errorMsg = '';
                render();
                if (state.tab === 'queue') void loadStewardQueue();
                if (state.tab === 'oversight') void loadOversight();
                return;
            }
            const selBtn = target.closest('[data-kcf-select]');
            if (selBtn) {
                state.activeCampfireId = selBtn.getAttribute('data-kcf-select');
                render();
                return;
            }
            const nameBtn = target.closest('[data-kcf-preset-name]');
            if (nameBtn) {
                state.selectedPresetName = nameBtn.getAttribute('data-kcf-preset-name');
                render();
                return;
            }
            const embBtn = target.closest('[data-kcf-emblem]');
            if (embBtn) {
                state.selectedEmblem = embBtn.getAttribute('data-kcf-emblem');
                render();
                return;
            }
            if (target.closest('[data-kcf-create]')) {
                void handleCreateCampfire();
                return;
            }
            const copyBtn = target.closest('[data-kcf-copy]');
            if (copyBtn) {
                copyInviteLink(copyBtn.getAttribute('data-kcf-copy') || '');
                return;
            }
            const cheerBtn = target.closest('[data-kcf-cheer-cf]');
            if (cheerBtn) {
                void handleSendCheer(
                    cheerBtn.getAttribute('data-kcf-cheer-cf'),
                    cheerBtn.getAttribute('data-kcf-cheer-code')
                );
                return;
            }
            if (target.closest('[data-eh-campfire-explainer]')) {
                state.explainerOpen = !state.explainerOpen;
                render();
                return;
            }
            const delPromptBtn = target.closest('[data-kcf-delete-prompt]');
            if (delPromptBtn) {
                state.confirmDeleteId = delPromptBtn.getAttribute('data-kcf-delete-prompt');
                render();
                return;
            }
            if (target.closest('[data-kcf-delete-cancel]')) {
                state.confirmDeleteId = null;
                render();
                return;
            }
            const delConfirmBtn = target.closest('[data-kcf-delete-confirm]');
            if (delConfirmBtn) {
                void handleDeleteCampfire(delConfirmBtn.getAttribute('data-kcf-delete-confirm'));
                return;
            }
            const leaveBtn = target.closest('[data-kcf-leave]');
            if (leaveBtn) {
                void handleLeaveCampfire(leaveBtn.getAttribute('data-kcf-leave'));
                return;
            }
            const claimBtn = target.closest('[data-kcf-claim]');
            if (claimBtn) {
                void handleClaimSteward(claimBtn.getAttribute('data-kcf-claim'));
                return;
            }
            const promoteBtn = target.closest('[data-kcf-promote]');
            if (promoteBtn) {
                void handlePromoteToFireCircle(promoteBtn.getAttribute('data-kcf-promote'));
                return;
            }
            const archiveBtn = target.closest('[data-kcf-archive]');
            if (archiveBtn) {
                void handleArchiveCampfire(archiveBtn.getAttribute('data-kcf-archive'));
                return;
            }
            if (target.closest('[data-kcf-launch-coop]')) {
                close();
                if (state.callbacks && typeof state.callbacks.onLaunchCoop === 'function') {
                    state.callbacks.onLaunchCoop();
                }
            }
        });

        overlayEl.addEventListener('input', (event) => {
            const target = event.target;
            if (!target) return;
            if (target.name === 'inviteCode') {
                state.joinCodeInput = String(target.value || '').toUpperCase().slice(0, 6);
            } else if (target.hasAttribute('data-kcf-custom-name')) {
                state.customNameInput = String(target.value || '').slice(0, 20);
            }
        });

        overlayEl.addEventListener('submit', (event) => {
            const form = event.target && event.target.matches && event.target.matches('[data-kcf-join-form]')
                ? event.target
                : null;
            if (!form) return;
            event.preventDefault();
            const input = form.querySelector('input[name="inviteCode"]');
            void handleJoinCampfire(input ? input.value : state.joinCodeInput);
        });

        return overlayEl;
    }

    function open(opts = {}) {
        state.callbacks = opts && typeof opts === 'object' ? { ...opts } : {};
        state.isOpen = true;
        state.errorMsg = '';
        state.statusMsg = '';
        if (opts.tab) state.tab = opts.tab;
        ensureOverlay();
        overlayEl.hidden = false;
        void loadInitialData(opts.campfireCode || '');
    }

    function close() {
        state.isOpen = false;
        if (overlayEl) {
            overlayEl.hidden = true;
        }
        if (state.callbacks && typeof state.callbacks.onClose === 'function') {
            state.callbacks.onClose();
        }
    }

    global.KoinoniaCampfiresUI = {
        open,
        close,
        isOpen: () => state.isOpen
    };
})(typeof window !== 'undefined' ? window : globalThis);
