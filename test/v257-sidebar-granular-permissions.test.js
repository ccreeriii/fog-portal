'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadActiveBuildNav() {
    const src = fs.readFileSync(path.join(ROOT, 'public', 'js', 'app.js'), 'utf8');
    const lines = src.split(/\r?\n/);
    const startIdx = lines.findIndex((l, idx) =>
        idx > 9900 && /^\s*window\.buildNav\s*=\s*function\s*\(\)\s*\{/.test(l)
    );
    assert.ok(startIdx !== -1, 'Active window.buildNav must exist in public/js/app.js');
    const endIdx = lines.findIndex((l, idx) =>
        idx > startIdx && l.includes('HOME DASHBOARD JOURNEY BUTTONS FIX')
    );
    assert.ok(endIdx !== -1 && endIdx > startIdx, 'Expected closing marker after window.buildNav');
    return lines.slice(startIdx, endIdx).join('\n');
}

function runBuildNav({ user, perms }) {
    const snippet = loadActiveBuildNav();
    const sidebar = { innerHTML: '' };
    const bottomNav = { style: { display: '' } };
    const hamburger = { style: { display: '' } };
    const existingMembershipTab = { id: 'membershipAdminTab' };
    const mainContainer = { insertAdjacentHTML: () => {} };

    const elements = {
        sidebarNav: sidebar,
        bottomNav: bottomNav,
        hamburgerBtn: hamburger,
        membershipAdminTab: existingMembershipTab,
        mainContainer: mainContainer
    };

    const sandbox = {
        currentUser: user,
        window: {
            hasPerm: (perm) => perms.includes(perm) || user === 'celsocreeriii@gmail.com'
        },
        document: {
            getElementById: (id) => elements[id] || null
        }
    };
    vm.runInNewContext(snippet, sandbox, { filename: 'app-buildNav-v257.js' });
    sandbox.window.buildNav();
    return {
        html: sidebar.innerHTML,
        hamburgerDisplay: hamburger.style.display
    };
}

test('v257 (1): non-edit_entries member with access_worship (Joseph John 008 set) sees Worship Hub & granted tools only', () => {
    const res = runBuildNav({
        user: 'FOG-MEMBER-008',
        perms: ['access_checkin', 'access_directory', 'access_events', 'access_ministries', 'access_worship']
    });
    assert.equal(res.hamburgerDisplay, 'block');
    assert.ok(res.html.includes('data-target="worshipTab"'), 'Worship Hub must be visible');
    assert.ok(res.html.includes('data-target="checkinTab"'), 'Event Check-In must be visible');
    assert.ok(res.html.includes('data-target="eventsTab"'), 'Events must be visible');
    assert.ok(res.html.includes('data-target="directoryTab"'), 'Directory must be visible');
    assert.ok(res.html.includes('data-target="ministriesTab"'), 'Ministries must be visible');

    assert.ok(!res.html.includes('data-target="membershipAdminTab"'), 'Membership Logs must remain hidden');
    assert.ok(!res.html.includes('data-target="discipleshipAdminTab"'), 'Discipleship Admin must remain hidden');
    assert.ok(!res.html.includes('data-target="communicationsAdminTab"'), 'Broadcasts must remain hidden');
    assert.ok(!res.html.includes('data-target="aiAssistantTab"'), 'AI Assistant must remain hidden');
    assert.ok(!res.html.includes('data-target="attendanceTab"'), 'Attendance Logs must remain hidden');
    assert.ok(!res.html.includes('data-target="activityLogsTab"'), 'Audit Logs must remain hidden');
    assert.ok(!res.html.includes('data-target="permissionsTab"'), 'Permissions must remain hidden');
});

test('v257 (2): worship-only member sees only Worship Hub under Leadership Tools', () => {
    const res = runBuildNav({
        user: 'FOG-WORSHIP-ONLY',
        perms: ['access_worship']
    });
    assert.equal(res.hamburgerDisplay, 'block');
    assert.ok(res.html.includes('data-target="worshipTab"'));
    assert.ok(!res.html.includes('data-target="checkinTab"'));
    assert.ok(!res.html.includes('data-target="eventsTab"'));
    assert.ok(!res.html.includes('data-target="directoryTab"'));
    assert.ok(!res.html.includes('data-target="ministriesTab"'));
});

test('v257 (3): regular member with zero permissions sees no Leadership Tools and keeps hamburger hidden', () => {
    const res = runBuildNav({ user: 'FOG-MEMBER-999', perms: [] });
    assert.equal(res.hamburgerDisplay, 'none');
    assert.ok(!res.html.includes('Leadership Tools'));
    assert.ok(!res.html.includes('data-target="worshipTab"'));
    assert.ok(res.html.includes('data-sidebar-action="open-private-journal"'), 'Private Journal link must remain');
});

test('v257 (4): edit_entries admin and superadmin keep all Leadership Tools visible', () => {
    const editor = runBuildNav({ user: 'FOG-LEADER', perms: ['edit_entries'] });
    assert.equal(editor.hamburgerDisplay, 'block');
    assert.ok(editor.html.includes('data-target="worshipTab"'));
    assert.ok(editor.html.includes('data-target="membershipAdminTab"'));
    assert.ok(editor.html.includes('data-target="aiAssistantTab"'));

    const superAdmin = runBuildNav({ user: 'celsocreeriii@gmail.com', perms: [] });
    assert.equal(superAdmin.hamburgerDisplay, 'block');
    assert.ok(superAdmin.html.includes('data-target="worshipTab"'));
    assert.ok(superAdmin.html.includes('data-target="permissionsTab"'));
});
