'use strict';

(function initializeCampfireChallengeUI(root) {
    const state = {
        eligibleCampfires: [],
        challenges: [],
        loaded: false,
        loading: false
    };

    const byId = id => document.getElementById(id);
    const canAccess = () => typeof root.hasPerm === 'function' && root.hasPerm('access_discipleship');
    const canCreate = () => canAccess() && root.hasPerm('add_entries');
    const canEdit = () => canAccess() && root.hasPerm('edit_entries');
    const canManage = () => canCreate() || canEdit();

    async function readJson(response) {
        try {
            return await response.json();
        } catch (error) {
            return {};
        }
    }

    function setStatus(message, isError = false) {
        const node = byId('campfireChallengeSelectionStatus');
        if (!node) return;
        node.textContent = message || '';
        node.classList.toggle('campfire-challenge-status--error', isError);
    }

    function selectedIds() {
        return Array.from(document.querySelectorAll('[name="campfire_challenge_campfire"]:checked'))
            .map(input => Number(input.value))
            .filter(Number.isSafeInteger);
    }

    function refreshSelectionState() {
        const selected = selectedIds();
        const count = byId('campfireChallengeSelectedCount');
        const submit = byId('campfireChallengeSubmit');
        const title = byId('campfireChallengeTitle');
        const titleValid = Boolean(title && title.value.trim().length >= 3 && title.value.trim().length <= 120);
        if (count) count.textContent = String(selected.length);

        document.querySelectorAll('[name="campfire_challenge_campfire"]').forEach(input => {
            input.disabled = !input.checked && selected.length >= 5;
        });

        if (submit) {
            const editing = Boolean(byId('campfireChallengeId')?.value);
            const permitted = editing ? canEdit() : canCreate();
            submit.disabled = !permitted || selected.length < 2 || selected.length > 5 || !titleValid;
        }
        if (selected.length > 5) setStatus('Select no more than five Campfires.', true);
        else if (selected.length === 1) setStatus('Select at least one more Campfire.');
        else if (selected.length >= 2) setStatus(`${selected.length} eligible Campfires selected.`);
        else setStatus('Select 2–5 eligible Campfires.');
    }

    function createCampfireOption(campfire) {
        const label = document.createElement('label');
        label.className = 'campfire-challenge-option';

        const input = document.createElement('input');
        input.type = 'checkbox';
        input.name = 'campfire_challenge_campfire';
        input.value = String(campfire.id);
        input.addEventListener('change', refreshSelectionState);

        const details = document.createElement('span');
        details.className = 'campfire-challenge-option-details';
        const name = document.createElement('strong');
        name.textContent = campfire.name || 'Campfire';
        const meta = document.createElement('small');
        const members = Number(campfire.member_count) || 0;
        meta.textContent = `${members} approved ${members === 1 ? 'member' : 'members'}`;
        details.append(name, meta);
        label.append(input, details);
        return label;
    }

    function renderEligibleCampfires() {
        const container = byId('campfireChallengeCampfireList');
        if (!container) return;
        container.replaceChildren();
        if (state.eligibleCampfires.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'campfire-challenge-empty';
            empty.textContent = 'No Campfires are enabled for Games yet. Enable at least two from each Campfire’s Admin dashboard.';
            container.appendChild(empty);
            refreshSelectionState();
            return;
        }
        state.eligibleCampfires.forEach(campfire => container.appendChild(createCampfireOption(campfire)));
        refreshSelectionState();
    }

    function createChallengeCard(challenge) {
        const article = document.createElement('article');
        article.className = 'campfire-challenge-list-item';

        const heading = document.createElement('div');
        const title = document.createElement('h4');
        title.textContent = challenge.title;
        const meta = document.createElement('p');
        meta.textContent = `${challenge.team_count} participating Campfires · ${challenge.status}`;
        heading.append(title, meta);
        article.appendChild(heading);

        if (canEdit() && challenge.status === 'setup') {
            const edit = document.createElement('button');
            edit.type = 'button';
            edit.className = 'btn btn-outline btn-sm';
            edit.textContent = 'Edit setup';
            edit.addEventListener('click', () => editChallenge(challenge.id));
            article.appendChild(edit);
        }
        return article;
    }

    function renderChallenges() {
        const container = byId('campfireChallengeList');
        if (!container) return;
        container.replaceChildren();
        if (state.challenges.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'campfire-challenge-empty';
            empty.textContent = 'No Campfire Challenges have been created.';
            container.appendChild(empty);
            return;
        }
        state.challenges.forEach(challenge => container.appendChild(createChallengeCard(challenge)));
    }

    async function loadEligibleCampfires() {
        const response = await fetch('/api/admin/campfire-challenges/eligible-campfires', {
            headers: { Accept: 'application/json' }
        });
        const data = await readJson(response);
        if (!response.ok || !data.success || !Array.isArray(data.campfires)) {
            throw new Error(data.error || 'Unable to load eligible Campfires.');
        }
        state.eligibleCampfires = data.campfires;
        renderEligibleCampfires();
    }

    async function loadChallenges() {
        const list = byId('campfireChallengeList');
        if (list) {
            list.replaceChildren();
            const loading = document.createElement('p');
            loading.className = 'campfire-challenge-empty';
            loading.textContent = 'Loading Challenges…';
            list.appendChild(loading);
        }
        const response = await fetch('/api/admin/campfire-challenges', {
            headers: { Accept: 'application/json' }
        });
        const data = await readJson(response);
        if (!response.ok || !data.success || !Array.isArray(data.challenges)) {
            throw new Error(data.error || 'Unable to load Challenges.');
        }
        state.challenges = data.challenges;
        renderChallenges();
    }

    function resetForm() {
        const form = byId('campfireChallengeForm');
        if (form) form.reset();
        const id = byId('campfireChallengeId');
        const formTitle = byId('campfireChallengeFormTitle');
        const cancel = byId('campfireChallengeCancelEdit');
        const submit = byId('campfireChallengeSubmit');
        if (id) id.value = '';
        if (formTitle) formTitle.textContent = 'Create Challenge';
        if (cancel) cancel.hidden = true;
        if (submit) submit.textContent = 'Create Challenge';
        refreshSelectionState();
    }

    async function editChallenge(id) {
        setStatus('Loading Challenge setup…');
        try {
            const response = await fetch(`/api/admin/campfire-challenges/${id}`, {
                headers: { Accept: 'application/json' }
            });
            const data = await readJson(response);
            if (!response.ok || !data.success || !data.challenge) {
                throw new Error(data.error || 'Unable to load Challenge.');
            }
            const challenge = data.challenge;
            byId('campfireChallengeId').value = String(challenge.id);
            byId('campfireChallengeTitle').value = challenge.title;
            byId('campfireChallengeFormTitle').textContent = 'Edit Challenge Setup';
            byId('campfireChallengeCancelEdit').hidden = false;
            byId('campfireChallengeSubmit').textContent = 'Save Setup';
            const teamIds = new Set(challenge.teams.map(team => Number(team.campfire_id)));
            document.querySelectorAll('[name="campfire_challenge_campfire"]').forEach(input => {
                input.checked = teamIds.has(Number(input.value));
            });
            refreshSelectionState();
            byId('campfireChallengeTitle').focus();
        } catch (error) {
            setStatus(error.message || 'Unable to load Challenge.', true);
        }
    }

    async function submitChallenge(event) {
        event.preventDefault();
        const id = byId('campfireChallengeId').value;
        const payload = {
            title: byId('campfireChallengeTitle').value.trim(),
            campfire_ids: selectedIds()
        };
        if (payload.title.length < 3 || payload.title.length > 120) {
            setStatus('Challenge title must be 3–120 characters.', true);
            return;
        }
        if (payload.campfire_ids.length < 2 || payload.campfire_ids.length > 5) {
            setStatus('Select 2–5 eligible Campfires.', true);
            return;
        }

        const submit = byId('campfireChallengeSubmit');
        submit.disabled = true;
        setStatus(id ? 'Saving Challenge setup…' : 'Creating Challenge…');
        try {
            const response = await fetch(
                id ? `/api/admin/campfire-challenges/${id}` : '/api/admin/campfire-challenges',
                {
                    method: id ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify(payload)
                }
            );
            const data = await readJson(response);
            if (!response.ok || !data.success) {
                throw new Error(data.error || 'Unable to save Challenge.');
            }
            resetForm();
            setStatus(id ? 'Challenge setup updated.' : 'Challenge created in setup state.');
            await loadChallenges();
        } catch (error) {
            setStatus(error.message || 'Unable to save Challenge.', true);
            refreshSelectionState();
        }
    }

    async function load(force = false) {
        refreshAccess();

        if (!canManage()) return;
        if (state.loading || (state.loaded && !force)) return;
        state.loading = true;
        try {
            await Promise.all([loadEligibleCampfires(), loadChallenges()]);
            state.loaded = true;
        } catch (error) {
            setStatus(error.message || 'Unable to load Campfire Challenge setup.', true);
            const list = byId('campfireChallengeList');
            if (list) list.textContent = 'Unable to load Challenges.';
        } finally {
            state.loading = false;
        }
    }

    function refreshAccess() {
        /*
         * Live Challenges is member-facing.
         * The tab must never depend on admin permission.
         */
        const button = byId('gamesSegmentChallenges');
        if (button) button.hidden = false;

        /*
         * Management is permission-gated separately.
         * This is re-evaluated every time Live Challenges is opened,
         * avoiding a full-page refresh after login/session changes.
         */
        const adminSetup = byId('campfireChallengeAdminSetup');
        if (adminSetup) adminSetup.hidden = !canManage();

        const submit = byId('campfireChallengeSubmit');

        if (submit) {
            const editing = Boolean(byId('campfireChallengeId')?.value);

            if (editing && !canEdit()) {
                submit.title = 'Challenge editing requires edit-entry permission.';
            } else if (!editing && !canCreate()) {
                submit.title = 'Challenge creation requires add-entry permission.';
            } else {
                submit.removeAttribute('title');
            }
        }
    }

    function init() {
        refreshAccess();
        byId('campfireChallengeForm')?.addEventListener('submit', submitChallenge);
        byId('campfireChallengeTitle')?.addEventListener('input', refreshSelectionState);
        byId('campfireChallengeCancelEdit')?.addEventListener('click', resetForm);
        byId('campfireChallengeRefresh')?.addEventListener('click', () => load(true));
        root.setTimeout(refreshAccess, 1200);
    }

    root.CampfireChallengeUI = Object.freeze({ init, load, refreshAccess });
    document.addEventListener('DOMContentLoaded', init);
})(window);
