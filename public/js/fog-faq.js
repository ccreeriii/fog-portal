(() => {
    'use strict';

    /**
     * FOG Portal v151 (Synced to v150) — Searchable Help Center & FAQ Client
     * - 100% delegated data-faq-* handlers (ZERO inline onclick/oninput/onsubmit)
     * - Strict escapeHtml() XSS hygiene
     * - Instant live search, 4 audience filter tabs, category jump pills, Expand/Collapse All,
     *   URL hash deep-link auto-open, and auth-aware Contact Support modal.
     * - Zero browser storage persistence for FAQ payloads or support drafts.
     */

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    const body = document.body;
    const searchInput = document.getElementById('faqSearch');
    const searchClearBtn = document.getElementById('faqSearchClear');
    const matchCountEl = document.getElementById('faqMatchCount');
    const expandAllBtn = document.getElementById('faqExpandAllBtn');
    const emptyStateEl = document.getElementById('faqEmptyState');
    const emptyTitleEl = document.getElementById('faqEmptyTitle');
    const supportAuthedEl = document.getElementById('faqSupportAuthed');
    const supportGuestEl = document.getElementById('faqSupportGuest');
    const supportModal = document.getElementById('supportModal');
    const supportForm = document.getElementById('supportForm');
    const supportName = document.getElementById('supportName');
    const supportEmail = document.getElementById('supportEmail');
    const supportCategory = document.getElementById('supportCategory');
    const supportMessage = document.getElementById('supportMessage');
    const supportSubmit = document.getElementById('supportSubmit');
    const supportStatus = document.getElementById('supportStatus');
    const openSupportBtn = document.getElementById('openSupportModal');

    const sectionEls = Array.from(document.querySelectorAll('[data-faq-section]'));
    const itemEls = Array.from(document.querySelectorAll('[data-faq-item]'));
    const jumpPillEls = Array.from(document.querySelectorAll('[data-faq-jump]'));
    const audienceTabEls = Array.from(document.querySelectorAll('[data-faq-audience]'));

    const sectionTitleById = new Map(
        sectionEls.map(el => [el.dataset.faqSection, el.dataset.faqTitle || ''])
    );
    const searchIndex = new Map(
        itemEls.map(itemEl => {
            const sectionTitle = sectionTitleById.get(itemEl.dataset.faqSectionId) || '';
            const extraKeywords = itemEl.dataset.faqKeywords || '';
            return [itemEl, `${sectionTitle} ${itemEl.textContent || ''} ${extraKeywords}`.toLowerCase()];
        })
    );

    const totalGuides = Number(body.dataset.faqTotal) || itemEls.length;
    let activeAudience = 'all';
    let allExpanded = false;
    let isAuthenticated = body.dataset.faqAuthenticated === 'true';
    let supportRequestPending = false;
    let supportPrefillAttempted = false;

    function hasAudienceToken(el, audience) {
        if (!audience || audience === 'all') return true;
        const tokens = String(el.dataset.faqAudiences || '').trim().split(/\s+/);
        return tokens.includes(audience);
    }

    function setItemExpanded(itemEl, expanded) {
        const button = itemEl.querySelector('[data-faq-toggle]');
        if (!button) return;
        const answerId = button.getAttribute('aria-controls');
        const answerEl = answerId ? document.getElementById(answerId) : null;
        button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        if (answerEl) {
            answerEl.hidden = !expanded;
        }
    }

    function getVisibleItems() {
        return itemEls.filter(itemEl => !itemEl.hidden);
    }

    function syncExpandAllButton() {
        if (!expandAllBtn) return;
        const visible = getVisibleItems();
        if (visible.length === 0) {
            allExpanded = false;
            expandAllBtn.textContent = 'Expand All';
            expandAllBtn.setAttribute('aria-pressed', 'false');
            expandAllBtn.disabled = true;
            return;
        }
        expandAllBtn.disabled = false;
        const everyOpen = visible.every(itemEl => {
            const btn = itemEl.querySelector('[data-faq-toggle]');
            return btn && btn.getAttribute('aria-expanded') === 'true';
        });
        allExpanded = everyOpen;
        expandAllBtn.textContent = everyOpen ? 'Collapse All' : 'Expand All';
        expandAllBtn.setAttribute('aria-pressed', everyOpen ? 'true' : 'false');
    }

    function updateSupportAuthVisibility(authenticated) {
        isAuthenticated = Boolean(authenticated);
        body.dataset.faqAuthenticated = isAuthenticated ? 'true' : 'false';
        if (supportAuthedEl) supportAuthedEl.hidden = !isAuthenticated;
        if (supportGuestEl) supportGuestEl.hidden = isAuthenticated;
    }

    function setSupportStatus(message, state) {
        if (!supportStatus) return;
        const safeText = escapeHtml(message || '');
        supportStatus.textContent = '';
        if (safeText) {
            // Assign decoded plain text via textContent to guarantee zero HTML interpretation.
            supportStatus.textContent = String(message || '');
        }
        supportStatus.className = `faq-support-status${state ? ` is-${state}` : ''}`;
    }

    function applyFilters({ autoExpandMatches = false } = {}) {
        const rawQuery = searchInput ? searchInput.value.trim() : '';
        const terms = rawQuery
            ? rawQuery.toLowerCase().split(/\s+/).filter(Boolean)
            : [];

        if (searchClearBtn) {
            searchClearBtn.hidden = rawQuery.length === 0;
        }

        let visibleItemCount = 0;
        const visibleSectionIds = new Set();

        for (const sectionEl of sectionEls) {
            const sectionId = sectionEl.dataset.faqSection;
            const sectionItems = itemEls.filter(el => el.dataset.faqSectionId === sectionId);
            let sectionVisibleCount = 0;

            for (const itemEl of sectionItems) {
                const audienceMatch = hasAudienceToken(itemEl, activeAudience);
                const haystack = searchIndex.get(itemEl) || '';
                const searchMatch = terms.length === 0 || terms.every(term => haystack.includes(term));
                const isVisible = audienceMatch && searchMatch;

                itemEl.hidden = !isVisible;
                if (isVisible) {
                    sectionVisibleCount += 1;
                    visibleItemCount += 1;
                    if (autoExpandMatches && terms.length > 0) {
                        setItemExpanded(itemEl, true);
                    }
                }
            }

            sectionEl.hidden = sectionVisibleCount === 0;
            if (sectionVisibleCount > 0) {
                visibleSectionIds.add(sectionId);
            }
        }

        for (const pillEl of jumpPillEls) {
            const targetId = pillEl.dataset.faqJump;
            pillEl.hidden = !visibleSectionIds.has(targetId);
        }

        if (matchCountEl) {
            const scopeLabel = activeAudience === 'all' ? '' : ` · ${getActiveAudienceLabel()}`;
            matchCountEl.textContent = `Showing ${visibleItemCount} of ${totalGuides} guides${scopeLabel}`;
        }

        if (emptyStateEl) {
            const isEmpty = visibleItemCount === 0;
            emptyStateEl.hidden = !isEmpty;
            if (isEmpty && emptyTitleEl) {
                emptyTitleEl.textContent = rawQuery
                    ? `No guides matched "${rawQuery}"`
                    : 'No guides available for this filter';
            }
        }

        syncExpandAllButton();
    }

    function getActiveAudienceLabel() {
        const activeBtn = audienceTabEls.find(tab => tab.dataset.faqAudience === activeAudience);
        return activeBtn ? activeBtn.textContent.trim() : 'All';
    }

    function selectAudience(audienceId) {
        const valid = audienceTabEls.some(tab => tab.dataset.faqAudience === audienceId);
        activeAudience = valid ? audienceId : 'all';

        for (const tabEl of audienceTabEls) {
            const selected = tabEl.dataset.faqAudience === activeAudience;
            tabEl.classList.toggle('is-active', selected);
            tabEl.setAttribute('aria-selected', selected ? 'true' : 'false');
        }

        applyFilters({ autoExpandMatches: Boolean(searchInput && searchInput.value.trim()) });
    }

    function resetFilters() {
        if (searchInput) searchInput.value = '';
        selectAudience('all');
        for (const itemEl of itemEls) {
            setItemExpanded(itemEl, false);
        }
        syncExpandAllButton();
        if (searchInput) searchInput.focus();
    }

    function openHashTarget(rawHash, { scroll = true } = {}) {
        const cleanId = String(rawHash || '').replace(/^#/, '').trim();
        if (!cleanId) return;

        if (cleanId === 'contact-support') {
            const supportSection = document.getElementById('contact-support');
            if (supportSection && scroll) {
                supportSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
            return;
        }

        const targetSection = sectionEls.find(el => el.dataset.faqSection === cleanId);
        const targetItem = !targetSection ? itemEls.find(el => el.dataset.faqItem === cleanId) : null;
        if (!targetSection && !targetItem) return;

        // If current filter/search hides the deep-linked section/item, widen gracefully to 'all'.
        const elToCheck = targetSection || targetItem;
        if (elToCheck.hidden) {
            if (searchInput) searchInput.value = '';
            selectAudience('all');
        }

        for (const sectionEl of sectionEls) {
            sectionEl.classList.remove('is-highlighted');
        }

        if (targetSection) {
            targetSection.classList.add('is-highlighted');
            const sectionItems = itemEls.filter(
                el => el.dataset.faqSectionId === targetSection.dataset.faqSection && !el.hidden
            );
            sectionItems.forEach(itemEl => setItemExpanded(itemEl, true));
            if (scroll) {
                targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        } else if (targetItem) {
            setItemExpanded(targetItem, true);
            const parentSection = sectionEls.find(el => el.dataset.faqSection === targetItem.dataset.faqSectionId);
            if (parentSection) parentSection.classList.add('is-highlighted');
            if (scroll) {
                targetItem.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }

        syncExpandAllButton();
    }

    async function prefillSupportContact() {
        if (supportPrefillAttempted || !isAuthenticated) return;
        supportPrefillAttempted = true;
        try {
            const response = await fetch('/api/auth/me', {
                credentials: 'same-origin',
                cache: 'no-store',
                headers: { Accept: 'application/json' }
            });
            if (response.status === 401) {
                updateSupportAuthVisibility(false);
                closeSupportModal();
                return;
            }
            if (!response.ok) return;
            const payload = await response.json();
            if (!payload || !payload.member) return;
            if (supportName && !supportName.value && typeof payload.member.name === 'string') {
                supportName.value = payload.member.name.slice(0, 100);
            }
            if (supportEmail && !supportEmail.value && typeof payload.member.email === 'string') {
                supportEmail.value = payload.member.email.slice(0, 320);
            }
        } catch (_err) {
            // Member can still type their name and email manually.
        }
    }

    async function openSupportModal() {
        if (!isAuthenticated || !supportModal) return;
        supportModal.hidden = false;
        body.classList.add('faq-modal-open');
        setSupportStatus('', '');
        await prefillSupportContact();
        if (supportName && !supportName.value) {
            supportName.focus();
        } else if (supportCategory && !supportCategory.value) {
            supportCategory.focus();
        } else if (supportMessage) {
            supportMessage.focus();
        }
    }

    function closeSupportModal() {
        if (supportRequestPending || !supportModal) return;
        supportModal.hidden = true;
        body.classList.remove('faq-modal-open');
        if (openSupportBtn && isAuthenticated) {
            openSupportBtn.focus();
        }
    }

    async function submitSupportForm(event) {
        event.preventDefault();
        if (supportRequestPending) return;
        if (!isAuthenticated) {
            updateSupportAuthVisibility(false);
            closeSupportModal();
            return;
        }
        if (!navigator.onLine) {
            setSupportStatus('An internet connection is required to send a support message.', 'error');
            return;
        }

        const nameVal = supportName ? supportName.value.trim() : '';
        const emailVal = supportEmail ? supportEmail.value.trim() : '';
        const categoryVal = supportCategory ? supportCategory.value : '';
        const messageVal = supportMessage ? supportMessage.value.trim() : '';

        if (nameVal.length < 2 || !emailVal || !categoryVal || messageVal.length < 20) {
            setSupportStatus('Please enter your name, reply email, topic category, and a message of at least 20 characters.', 'error');
            return;
        }

        supportRequestPending = true;
        if (supportSubmit) supportSubmit.disabled = true;
        setSupportStatus('Sending your message…', '');

        try {
            const response = await fetch('/api/help/contact-support', {
                method: 'POST',
                credentials: 'same-origin',
                cache: 'no-store',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    name: nameVal,
                    email: emailVal,
                    category: categoryVal,
                    message: messageVal
                })
            });

            if (response.status === 401) {
                updateSupportAuthVisibility(false);
                supportRequestPending = false;
                if (supportSubmit) supportSubmit.disabled = false;
                closeSupportModal();
                return;
            }

            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload || payload.success !== true) {
                throw new Error(
                    payload && typeof payload.message === 'string' && payload.message
                        ? payload.message
                        : 'Your message could not be sent. Please try again.'
                );
            }

            setSupportStatus(payload.message || 'Your support message has been sent!', 'success');
            if (supportMessage) supportMessage.value = '';
        } catch (err) {
            const msg = err && typeof err.message === 'string' && err.message
                ? err.message
                : 'Your message could not be sent. Please try again.';
            setSupportStatus(msg, 'error');
        } finally {
            supportRequestPending = false;
            if (supportSubmit) supportSubmit.disabled = false;
        }
    }

    // Delegated click handler (ZERO inline onclick)
    document.addEventListener('click', event => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        // Close support modal on backdrop click
        if (supportModal && !supportModal.hidden && target === supportModal) {
            closeSupportModal();
            return;
        }

        const audienceBtn = target.closest('[data-faq-audience]');
        if (audienceBtn) {
            selectAudience(audienceBtn.dataset.faqAudience || 'all');
            return;
        }

        const toggleBtn = target.closest('[data-faq-toggle]');
        if (toggleBtn) {
            const itemEl = toggleBtn.closest('[data-faq-item]');
            if (itemEl) {
                const willOpen = toggleBtn.getAttribute('aria-expanded') !== 'true';
                setItemExpanded(itemEl, willOpen);
                syncExpandAllButton();
            }
            return;
        }

        const jumpLink = target.closest('[data-faq-jump]');
        if (jumpLink) {
            const sectionId = jumpLink.dataset.faqJump;
            if (sectionId) {
                event.preventDefault();
                if (window.history && typeof window.history.replaceState === 'function') {
                    window.history.replaceState(null, '', `#${encodeURIComponent(sectionId)}`);
                } else {
                    window.location.hash = sectionId;
                }
                openHashTarget(sectionId, { scroll: true });
            }
            return;
        }

        const actionEl = target.closest('[data-faq-action]');
        if (!actionEl) return;
        const action = actionEl.dataset.faqAction;

        if (action === 'clear-search') {
            if (searchInput) {
                searchInput.value = '';
                applyFilters({ autoExpandMatches: false });
                for (const itemEl of itemEls) {
                    setItemExpanded(itemEl, false);
                }
                syncExpandAllButton();
                searchInput.focus();
            }
            return;
        }

        if (action === 'toggle-expand-all') {
            const visible = getVisibleItems();
            const shouldExpand = !allExpanded;
            visible.forEach(itemEl => setItemExpanded(itemEl, shouldExpand));
            syncExpandAllButton();
            return;
        }

        if (action === 'reset-filters') {
            resetFilters();
            return;
        }

        if (action === 'jump-support') {
            const supportSection = document.getElementById('contact-support');
            if (supportSection) {
                event.preventDefault();
                supportSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
            return;
        }

        if (action === 'open-support') {
            void openSupportModal();
            return;
        }

        if (action === 'close-support') {
            closeSupportModal();
        }
    });

    // Delegated input handler (ZERO inline oninput)
    document.addEventListener('input', event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.dataset.faqInput === 'search') {
            const hasTerm = target.value.trim().length > 0;
            applyFilters({ autoExpandMatches: hasTerm });
            if (!hasTerm) {
                for (const itemEl of itemEls) {
                    setItemExpanded(itemEl, false);
                }
                syncExpandAllButton();
            }
        }
    });

    // Delegated form submit handler (ZERO inline onsubmit)
    document.addEventListener('submit', event => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        if (form.dataset.faqForm === 'support') {
            void submitSupportForm(event);
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && supportModal && !supportModal.hidden) {
            closeSupportModal();
        }
    });

    window.addEventListener('hashchange', () => {
        openHashTarget(window.location.hash, { scroll: true });
    });

    // Initial render sync & URL hash deep-link auto-open
    updateSupportAuthVisibility(isAuthenticated);
    applyFilters({ autoExpandMatches: false });
    if (window.location.hash) {
        openHashTarget(window.location.hash, { scroll: true });
    }
})();
