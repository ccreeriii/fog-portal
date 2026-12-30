'use strict';

const { DEFAULT_AI_SETTINGS } = require('../lib/silas-ai-schema');
const {
    TOOL_LABELS,
    getAuthorizedToolNames,
    getAuthorizedToolDeclarations,
    executeTool
} = require('../lib/silas-tools');
const {
    DEFAULT_GEMINI_MODEL,
    SILAS_MODEL_CATALOG,
    ALLOWED_SILAS_MODELS,
    runSilasGeminiTurn
} = require('../lib/silas-gemini-client');

const MAX_MESSAGE_CHARS = 1200;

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

function dbAll(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            return resolve(rows || []);
        });
    });
}

function roundUsd(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num * 1e6) / 1e6;
}

function safeParseJsonArray(raw) {
    if (typeof raw !== 'string') return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function escapeAngleBrackets(text) {
    return String(text == null ? '' : text)
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function redactSecret(text, secret) {
    const str = String(text == null ? '' : text);
    if (!secret || typeof secret !== 'string' || !secret.trim()) return str;
    return str.split(secret.trim()).join('[REDACTED]');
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

async function hasTable(database, tableName) {
    const row = await dbGet(
        database,
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [tableName]
    );
    return Boolean(row);
}

async function loadAiSettings(db) {
    const row = await dbGet(
        db,
        `SELECT enabled, monthly_budget_usd, soft_cap_usd, updated_by, updated_at
         FROM ai_settings
         WHERE id = 1`
    );
    if (!row) {
        return {
            enabled: DEFAULT_AI_SETTINGS.enabled === 1,
            monthly_budget_usd: DEFAULT_AI_SETTINGS.monthly_budget_usd,
            soft_cap_usd: DEFAULT_AI_SETTINGS.soft_cap_usd,
            updated_by: null,
            updated_at: null
        };
    }
    const monthlyBudget = Number(row.monthly_budget_usd);
    const softCap = Number(row.soft_cap_usd);
    return {
        enabled: Number(row.enabled) === 1,
        monthly_budget_usd: Number.isFinite(monthlyBudget) ? monthlyBudget : DEFAULT_AI_SETTINGS.monthly_budget_usd,
        soft_cap_usd: Number.isFinite(softCap) ? softCap : DEFAULT_AI_SETTINGS.soft_cap_usd,
        updated_by: row.updated_by || null,
        updated_at: row.updated_at || null
    };
}

async function loadCurrentMonthSummary(db) {
    const row = await dbGet(
        db,
        `SELECT
            COALESCE(SUM(estimated_cost_usd), 0) AS month_spend_usd,
            COUNT(*) AS total_queries,
            COALESCE(SUM(CASE WHEN mode = 'gemini' THEN 1 ELSE 0 END), 0) AS gemini_queries,
            COALESCE(SUM(CASE WHEN mode = 'offline_fallback' THEN 1 ELSE 0 END), 0) AS offline_queries,
            COALESCE(SUM(prompt_tokens), 0) AS total_prompt_tokens,
            COALESCE(SUM(output_tokens), 0) AS total_output_tokens
         FROM ai_usage_logs
         WHERE created_at >= strftime('%Y-%m-01', 'now')
           AND created_at < strftime('%Y-%m-01', 'now', '+1 month')`
    );
    return {
        month_spend_usd: roundUsd(row ? row.month_spend_usd : 0),
        total_queries: Number(row ? row.total_queries : 0) || 0,
        gemini_queries: Number(row ? row.gemini_queries : 0) || 0,
        offline_queries: Number(row ? row.offline_queries : 0) || 0,
        total_prompt_tokens: Number(row ? row.total_prompt_tokens : 0) || 0,
        total_output_tokens: Number(row ? row.total_output_tokens : 0) || 0
    };
}

async function recordAiUsageLog(db, entry) {
    const toolsJson = JSON.stringify(Array.isArray(entry.toolsCalled) ? entry.toolsCalled : []);
    await dbRun(
        db,
        `INSERT INTO ai_usage_logs (
            user_id,
            username,
            model,
            mode,
            prompt_tokens,
            output_tokens,
            estimated_cost_usd,
            tools_called_json,
            status,
            created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
            entry.userId ?? null,
            entry.username || 'Member',
            entry.model || DEFAULT_GEMINI_MODEL,
            entry.mode || 'offline_fallback',
            Math.max(0, Math.floor(Number(entry.promptTokens) || 0)),
            Math.max(0, Math.floor(Number(entry.outputTokens) || 0)),
            roundUsd(entry.estimatedCostUsd || 0),
            toolsJson,
            entry.status || 'ok'
        ]
    );
}

// =============================================================================
// UPGRADED OFFLINE SILAS FALLBACK (RBAC-CHECKED VIA lib/silas-tools.js)
// =============================================================================

function formatEventTurnoutReply(data) {
    if (!data.events || data.events.length === 0) {
        return data.search
            ? `No events found matching "${data.search}".`
            : 'No events were found in the portal yet.';
    }
    const lines = [
        `**Event Attendance & Turnout Summary** (latest ${data.events.length} event${data.events.length === 1 ? '' : 's'}):`
    ];
    for (const evt of data.events) {
        const turnoutStr = evt.turnout_rate !== null ? `${evt.turnout_rate}% turnout` : 'No pre-regs';
        const datePart = evt.event_date ? ` (${evt.event_date})` : '';
        lines.push(
            `• **${evt.name}**${datePart} — **${evt.arrived_count} arrived** ` +
            `(${evt.prereg_arrived}/${evt.prereg_total} pre-reg'd [${turnoutStr}], ` +
            `${evt.walkin_returning_count} returning walk-in, ${evt.new_walkin_count} new walk-in; ` +
            `${evt.first_timer_count} first-timer${evt.first_timer_count === 1 ? '' : 's'})`
        );
    }
    return lines.join('\n');
}

function formatEmberCareReply(data, { askBirthdays, askFirstTimers }) {
    const scopeLabels = {
        full_flock: 'Full Flock',
        ministry_only: 'Your Ministry Scope',
        facilitator_only: 'Your Fire Circles & Campfires',
        ministry_and_facilitator: 'Your Ministry & Facilitator Scopes'
    };
    const scopeLabel = scopeLabels[data.scope] || 'Your Authorized Scope';
    const lines = [`**FlameKeep Pastoral Summary** (${scopeLabel}, as of ${data.as_of_date}):`];

    if (askBirthdays && Array.isArray(data.upcoming_birthdays)) {
        lines.push(`• Upcoming birthdays (next 14 days): **${data.upcoming_birthdays_14d_count || 0}**`);
        if (data.upcoming_birthdays.length === 0) {
            lines.push('• No upcoming birthdays in your scope for the next 14 days.');
        } else {
            for (const b of data.upcoming_birthdays) {
                const when = b.days_until === 0 ? 'Today!' : `in ${b.days_until} day${b.days_until === 1 ? '' : 's'}`;
                const extra = b.birthday_mmdd ? ` (${b.birthday_mmdd})` : '';
                lines.push(`• ${b.name}${extra} — ${when}`);
            }
        }
        return lines.join('\n');
    }

    if (askFirstTimers && Array.isArray(data.first_timers)) {
        lines.push(`• Recent First-Time Visitors (last 30 days): **${data.first_timers_30d_count || 0}**`);
        if (data.first_timers.length === 0) {
            lines.push('• No recent first-time visitors found in your scope.');
        } else {
            for (const ft of data.first_timers) {
                lines.push(`• ${ft.name} — ${ft.days_since_visit}d ago (${ft.last_event_name || 'Event'}, status: ${ft.care_status})`);
            }
        }
        return lines.join('\n');
    }

    const c = data.counts || { drift_14_27: 0, drift_28_59: 0, drift_60_plus: 0, total_drifting: 0 };
    lines.push(
        `• **Total Drifting:** ${c.total_drifting} ` +
        `(14–27d: **${c.drift_14_27}**, 28–59d: **${c.drift_28_59}**, 60+d: **${c.drift_60_plus}**)`
    );
    if (!data.drifting_members || data.drifting_members.length === 0) {
        lines.push('• Great news — no returning members in your scope are currently drifting in that tier.');
    } else {
        for (const m of data.drifting_members) {
            lines.push(
                `• ${m.name} — **${m.days_absent}d absent** ` +
                `(last: ${m.last_event_name || 'Event'} on ${m.last_event_date || 'N/A'}, care: ${m.care_status})`
            );
        }
    }
    return lines.join('\n');
}

function formatFormsAnalyticsReply(data) {
    if (!data.forms || data.forms.length === 0) {
        return data.slug_filter
            ? `No FOG Form found matching "${data.slug_filter}".`
            : 'No active FOG Forms were found.';
    }
    const lines = ['**FOG Forms Analytics Summary:**'];
    for (const form of data.forms) {
        lines.push(`• **${form.title}** (\`${form.slug}\`, ${form.status}) — **${form.total_responses} response${form.total_responses === 1 ? '' : 's'}**`);
        if (Array.isArray(form.branch_breakdown) && form.branch_breakdown.length > 0) {
            const branches = form.branch_breakdown
                .map(b => `${b.label}: ${b.count} (${b.percentage}%)`)
                .join(' | ');
            lines.push(`  Branches: ${branches}`);
        }
        if (Array.isArray(form.top_choice_tallies) && form.top_choice_tallies.length > 0) {
            const topQ = form.top_choice_tallies[0];
            if (topQ && Array.isArray(topQ.top_choices) && topQ.top_choices.length > 0) {
                const topSummary = topQ.top_choices.slice(0, 3).map(c => `${c.label} (${c.count})`).join(', ');
                lines.push(`  Top "${topQ.question_label}": ${topSummary}`);
            }
        }
    }
    return lines.join('\n');
}

function formatEquipProgressReply(data) {
    const lines = [
        `**FOG Equip Training Progress** (track: ${data.track_filter}):`,
        `• **Enrolled:** ${data.enrolled_count} | **Completed:** ${data.completed_count} | ` +
        `**In Progress:** ${data.in_progress_count} | **Pending Facilitator Approval:** ${data.pending_facilitator_approval_count}`
    ];
    if (!data.trainees || data.trainees.length === 0) {
        lines.push('• No trainees are currently enrolled in this track.');
    } else {
        for (const t of data.trainees.slice(0, 10)) {
            const approvalTag = t.pending_facilitator_approval ? ' [Ready for Approval]' : '';
            lines.push(
                `• ${t.name} (${t.track}) — ${t.modules_completed}/${t.total_modules} modules, ` +
                `Quiz: ${t.quiz_status}${approvalTag}`
            );
        }
    }
    return lines.join('\n');
}

function formatMultisiteSummaryReply(data) {
    const totals = data.totals || {};
    const aff = data.member_affiliation_totals || {};
    const lines = [
        `**Multi-Site & Community Affiliation Summary** (${totals.active_sites_count || 0} active site${totals.active_sites_count === 1 ? '' : 's'}):`,
        `• **Community Headcount:** ${aff.total_members || 0} total — ` +
        `FOG Members: **${aff.fog_member || 0}**, Exploring: **${aff.exploring || 0}**, ` +
        `Visiting Guests: **${aff.guest_other_community || 0}**, Unassigned: **${aff.unassigned || 0}**`,
        `• **Event Attendance Across Sites:** ${totals.total_events || 0} event${totals.total_events === 1 ? '' : 's'}, ` +
        `**${totals.total_arrived || 0} arrived** (${totals.total_core_and_exploring || 0} core/exploring, ${totals.total_visiting_guests || 0} visiting guest${totals.total_visiting_guests === 1 ? '' : 's'})`
    ];

    const membersBySite = Array.isArray(data.members_by_site) ? data.members_by_site : [];
    const eventsBySiteMap = new Map(
        (Array.isArray(data.events_by_site) ? data.events_by_site : [])
            .map(e => [e.site_id == null ? 'unassigned' : `site:${e.site_id}`, e])
    );

    if (membersBySite.length > 0) {
        lines.push('**Breakdown by Site:**');
        for (const m of membersBySite.slice(0, 10)) {
            const key = m.site_id == null ? 'unassigned' : `site:${m.site_id}`;
            const evt = eventsBySiteMap.get(key);
            const areaTag = m.area ? ` (${m.area})` : '';
            const hubTag = m.is_default_hub ? ' [Hub]' : '';
            const evtPart = evt && evt.events_count > 0
                ? ` | Events: ${evt.events_count} (${evt.total_arrived} arrived, ${evt.visiting_guests_count} visiting guests)`
                : '';
            lines.push(
                `• **${m.site_name}**${areaTag}${hubTag} — ${m.total_members} members ` +
                `(FOG: ${m.fog_member}, Exploring: ${m.exploring}, Visiting Guests: ${m.guest_other_community}, Unassigned: ${m.unassigned})${evtPart}`
            );
        }
    }

    return lines.join('\n');
}

function formatIecScheduleReply(data) {
    const lines = [
        `**IEC Center Schedule & Upcoming Events** (${data.from_date} to ${data.to_date}):`,
        `• Approved Bookings: **${data.approved_bookings_count}**` +
        (data.includes_pending ? ` | Pending Approvals: **${data.pending_bookings_count}**` : '') +
        ` | Community Events: **${(data.upcoming_events || []).length}**`
    ];
    for (const b of (data.bookings || []).slice(0, 8)) {
        lines.push(`• [Booking - ${b.status}] **${b.title}** — ${b.start_at} (${b.space_name}, ${b.ministry})`);
    }
    for (const e of (data.upcoming_events || []).slice(0, 8)) {
        const timePart = e.time_start ? ` ${e.time_start}` : '';
        lines.push(`• [Event] **${e.name}** — ${e.event_date}${timePart}${e.venue ? ` @ ${e.venue}` : ''}`);
    }
    if ((data.bookings || []).length === 0 && (data.upcoming_events || []).length === 0) {
        lines.push('• No bookings or community events scheduled in this window.');
    }
    return lines.join('\n');
}

function formatHelpGuideReply(data, authorizedTools) {
    const lines = ['**Silas Portal Guide:**'];
    for (const g of (data.guides || []).slice(0, 4)) {
        lines.push(`• **${g.title}:** ${g.summary}`);
    }
    const friendlyTools = (authorizedTools || [])
        .map(t => TOOL_LABELS[t] || t)
        .join(', ');
    if (friendlyTools) {
        lines.push(`\nYour authorized Silas tools: ${friendlyTools}.`);
    }
    return lines.join('\n');
}

async function runLegacyCommunityDirectoryQuery(q, db) {
    // 1. Minis (age <= 12) — non-PII (name & age only)
    if (q === 'how many are minis' || q === 'how many minis' || q.includes('count minis')) {
        const row = await dbGet(db, `SELECT COUNT(*) AS cnt FROM youth WHERE age <= 12`);
        return `We currently have **${row ? row.cnt : 0} Minis** (age 12 and below).`;
    }
    if (q === 'show minis list' || q.includes('list of minis') || q.includes('who are the minis')) {
        const rows = await dbAll(db, `SELECT name, age FROM youth WHERE age <= 12 ORDER BY name ASC`);
        if (!rows || rows.length === 0) {
            return 'No minis found in the database.';
        }
        const lines = ['**List of Minis:**'];
        for (const r of rows) {
            lines.push(`• ${r.name} (Age: ${r.age})`);
        }
        return lines.join('\n');
    }

    // 2. Youth (ages 13-21) — non-PII
    if (q === 'how many are youth' || q === 'how many youth' || q.includes('count youth')) {
        const row = await dbGet(db, `SELECT COUNT(*) AS cnt FROM youth WHERE age >= 13 AND age <= 21`);
        return `We currently have **${row ? row.cnt : 0} Youth** (ages 13-21).`;
    }
    if (q === 'show youth list' || q.includes('list of youth') || q.includes('who are the youth')) {
        const rows = await dbAll(db, `SELECT name, age FROM youth WHERE age >= 13 AND age <= 21 ORDER BY name ASC`);
        if (!rows || rows.length === 0) {
            return 'No youth found in the database.';
        }
        const lines = ['**List of Youth:**'];
        for (const r of rows) {
            lines.push(`• ${r.name} (Age: ${r.age})`);
        }
        return lines.join('\n');
    }

    // 3. Adults (age >= 22) — non-PII
    if (q === 'how many are adults' || q === 'how many adults' || q.includes('count adults')) {
        const row = await dbGet(db, `SELECT COUNT(*) AS cnt FROM youth WHERE age >= 22`);
        return `We currently have **${row ? row.cnt : 0} Adults** (ages 22+).`;
    }
    if (q === 'show adult list' || q.includes('list of adults') || q.includes('who are the adults')) {
        const rows = await dbAll(db, `SELECT name, age FROM youth WHERE age >= 22 ORDER BY name ASC`);
        if (!rows || rows.length === 0) {
            return 'No adults found in the database.';
        }
        const lines = ['**List of Adults:**'];
        for (const r of rows) {
            lines.push(`• ${r.name} (Age: ${r.age})`);
        }
        return lines.join('\n');
    }

    // 4. Role lookup (e.g. "who has role core") — non-PII (name, role, ministry/event only)
    const isHelpQuestionAboutRoles = q.includes('how to') || q.includes('how do') || q.includes('guide') || q.includes('template') || q.includes('csv');
    if (!isHelpQuestionAboutRoles && (q.includes('who has role') || q.includes('have role') || q.includes('with role') || q.startsWith('role '))) {
        const afterRole = q.split('role').slice(1).join('role');
        const roleName = afterRole.replace(/^(:|-|=|of|in)\s+/i, '').replace(/\?/g, '').trim().slice(0, 120);
        if (roleName) {
            const like = `%${roleName}%`;
            const [ministryRows, eventRows] = await Promise.all([
                dbAll(
                    db,
                    `SELECT y.name, m.name AS min_name, mm.role
                     FROM ministry_members mm
                     JOIN youth y ON mm.youth_id = y.id
                     JOIN ministries m ON mm.ministry_id = m.id
                     WHERE LOWER(COALESCE(mm.role, '')) LIKE ? OR LOWER(COALESCE(mm.sub_role, '')) LIKE ?`,
                    [like, like]
                ),
                dbAll(
                    db,
                    `SELECT y.name, e.name AS evt_name, er.role_name
                     FROM event_roles er
                     JOIN youth y ON er.youth_id = y.id
                     JOIN events e ON er.event_id = e.id
                     WHERE LOWER(COALESCE(er.role_name, '')) LIKE ? OR LOWER(COALESCE(er.sub_role, '')) LIKE ?`,
                    [like, like]
                )
            ]);
            const total = ministryRows.length + eventRows.length;
            if (total === 0) {
                return `I couldn't find anyone in the directory with the role "${roleName}".`;
            }
            const lines = [`Found **${total}** user(s) with a role matching "${roleName}":`];
            if (ministryRows.length > 0) {
                lines.push('**Ministry Roles:**');
                for (const r of ministryRows) {
                    lines.push(`• ${r.name} (${r.role} - ${r.min_name})`);
                }
            }
            if (eventRows.length > 0) {
                lines.push('**Event Roles:**');
                for (const r of eventRows) {
                    lines.push(`• ${r.name} (${r.role_name} - ${r.evt_name})`);
                }
            }
            return lines.join('\n');
        }
    }

    // 5. Total member count & XP leaderboard — non-PII
    if (q.includes('how many member') || q.includes('total member') || q === 'how many users') {
        const row = await dbGet(db, `SELECT COUNT(*) AS total FROM youth`);
        return `We currently have **${row ? row.total : 0} registered members** in the community.`;
    }
    if (q.includes('top points') || q.includes('highest points') || q.includes('leaderboard')) {
        const rows = await dbAll(
            db,
            `SELECT y.name, gp.points
             FROM gamification_points gp
             JOIN youth y ON gp.youth_id = y.id
             ORDER BY gp.points DESC
             LIMIT 5`
        );
        if (!rows || rows.length === 0) {
            return 'No XP leaderboard entries were found yet.';
        }
        const lines = ['**Top 5 Overall XP Leaders:**'];
        rows.forEach((r, idx) => {
            lines.push(`• ${idx + 1}. ${r.name} (${r.points} XP)`);
        });
        return lines.join('\n');
    }

    return null;
}

async function runOfflineSilasFallback(userMessage, toolCtx) {
    const q = String(userMessage || '').toLowerCase().trim();
    const toolsCalled = [];

    // 1. E2EE Private Journal privacy guardrail
    if (q.includes('journal') || q.includes('e2ee') || q.includes('diary')) {
        const guideRes = await executeTool('get_portal_help_guide', { topic: 'privacy_journals' }, toolCtx);
        if (guideRes.allowed) toolsCalled.push('get_portal_help_guide');
        return {
            reply: 'Private Spiritual Journals are strictly end-to-end encrypted (E2EE) on each member\'s device. Neither Silas AI, pastors, shepherds, nor Super Admins can view or search private journal entries.',
            toolsCalled
        };
    }

    // 2. Legacy non-PII quick lookups (preserves Wave 1 compatibility)
    const legacyReply = await runLegacyCommunityDirectoryQuery(q, toolCtx.db);
    if (legacyReply !== null) {
        return { reply: legacyReply, toolsCalled };
    }

    // 3. FOG Equip Training Progress (checked before Forms so "facilitator training" routes here)
    if (
        q.includes('equip') ||
        q.includes('training') ||
        q.includes('lms') ||
        q.includes('trainee') ||
        q.includes('course') ||
        q.includes('module') ||
        q.includes('quiz') ||
        q.includes('certif')
    ) {
        const isHelpQuery = q.includes('how does') || q.includes('how do') || q.includes('how to') || q.includes('guide') || q.includes('explain');
        if (!isHelpQuery) {
            const track = (q.includes('brand new') || q.includes('brand-new') || q.includes('new facilitator'))
                ? 'brand_new'
                : (q.includes('returning') ? 'returning' : 'all');
            const res = await executeTool('get_equip_training_progress', { track }, toolCtx);
            if (!res.allowed) {
                return {
                    reply: 'Your current portal role does not have access to FOG Equip admin training progress. Please coordinate with a Shepherd Lead or Super Admin if you need access.',
                    toolsCalled
                };
            }
            toolsCalled.push('get_equip_training_progress');
            return { reply: formatEquipProgressReply(res), toolsCalled };
        }
    }

    // 3B. Multi-Site & Community Affiliation Summary (checked before generic Forms/IEC/Venue fallback)
    if (
        q.includes('multi-site') ||
        q.includes('multisite') ||
        q.includes('site breakdown') ||
        q.includes('sites breakdown') ||
        q.includes('per site') ||
        q.includes('by site') ||
        q.includes('across sites') ||
        q.includes('active sites') ||
        q.includes('sites registry') ||
        q.includes('outreach site') ||
        q.includes('home site') ||
        q.includes('affiliation') ||
        q.includes('community status') ||
        q.includes('visiting guest') ||
        q.includes('exploring member')
    ) {
        const isHelpQuery = q.includes('how does') || q.includes('how do') || q.includes('how to') || q.includes('guide');
        const isFlamekeepDriftQuery = q.includes('flamekeep') || q.includes('drift') || q.includes('absent');
        if (!isHelpQuery && !isFlamekeepDriftQuery) {
            const res = await executeTool('get_multisite_community_summary', {}, toolCtx);
            if (!res.allowed) {
                return {
                    reply: 'Your current portal role does not have access to Multi-Site & Community Affiliation analytics. Please coordinate with an Events, Directory, or Pastoral Care leader.',
                    toolsCalled
                };
            }
            toolsCalled.push('get_multisite_community_summary');
            return { reply: formatMultisiteSummaryReply(res), toolsCalled };
        }
    }

    // 4. FlameKeep Drift / Birthdays / First-Timers
    if (
        q.includes('flamekeep') ||
        q.includes('flame keep') ||
        q.includes('embercare') ||
        q.includes('drift') ||
        q.includes('absent') ||
        q.includes('missing') ||
        q.includes('birthday') ||
        q.includes('first timer') ||
        q.includes('first-timer') ||
        q.includes('shepherd') ||
        q.includes('pastoral') ||
        q.includes('campfire')
    ) {
        const isHelpQuery = q.includes('how does') || q.includes('how do') || q.includes('how to') || q.includes('guide');
        if (!isHelpQuery) {
            let tier = 'all';
            if (q.includes('60') || q.includes('red')) tier = '60_plus';
            else if (q.includes('28') || q.includes('orange')) tier = '28_59';
            else if (q.includes('14') || q.includes('yellow')) tier = '14_27';
            const askBirthdays = q.includes('birthday');
            const askFirstTimers = q.includes('first timer') || q.includes('first-timer');
            const res = await executeTool(
                'get_embercare_drift_summary',
                { tier, includeBirthdays: askBirthdays, includeFirstTimers: askFirstTimers },
                toolCtx
            );
            if (!res.allowed) {
                return {
                    reply: 'Your current portal role does not have access to FlameKeep pastoral drift data. Please reach out to your Shepherd Lead or Super Admin if you need pastoral care access.',
                    toolsCalled
                };
            }
            toolsCalled.push('get_embercare_drift_summary');
            return {
                reply: formatEmberCareReply(res, { askBirthdays, askFirstTimers }),
                toolsCalled
            };
        }
    }

    // 5. Event Turnout & Attendance Stats
    if (
        q.includes('turnout') ||
        q.includes('event stat') ||
        q.includes('walk-in') ||
        q.includes('walkin') ||
        q.includes('pre-reg') ||
        q.includes('prereg') ||
        q.includes('attendance') ||
        q.includes('latest event')
    ) {
        const isHelpQuery = q.includes('how does') || q.includes('how do') || q.includes('how to') || q.includes('formula') || q.includes('guide');
        if (!isHelpQuery) {
            const res = await executeTool('get_event_turnout_stats', { limit: 5 }, toolCtx);
            if (!res.allowed) {
                return {
                    reply: 'Your current portal role does not have access to Event Turnout Statistics. Please ask an Events or Attendance leader if you need these figures.',
                    toolsCalled
                };
            }
            toolsCalled.push('get_event_turnout_stats');
            return { reply: formatEventTurnoutReply(res), toolsCalled };
        }
    }

    // 6. FOG Forms Analytics
    if (
        q.includes('form') ||
        q.includes('sign-up') ||
        q.includes('signup') ||
        q.includes('2027') ||
        q.includes('survey') ||
        q.includes('responses') ||
        q.includes('facilitator')
    ) {
        const isHelpQuery = q.includes('how does') || q.includes('how do') || q.includes('how to') || q.includes('guide');
        if (!isHelpQuery) {
            const slug = (q.includes('2027') || q.includes('facilitator')) ? '2027-facilitator-signup' : undefined;
            const res = await executeTool('get_forms_analytics_summary', slug ? { slug } : {}, toolCtx);
            if (!res.allowed) {
                return {
                    reply: 'Your current portal role does not have access to FOG Forms analytics. Please coordinate with an Events or Shepherd Lead.',
                    toolsCalled
                };
            }
            toolsCalled.push('get_forms_analytics_summary');
            return { reply: formatFormsAnalyticsReply(res), toolsCalled };
        }
    }

    // 7. IEC Center Schedule & Upcoming Bookings/Events
    if (
        q.includes('iec') ||
        q.includes('booking') ||
        q.includes('schedule') ||
        q.includes('venue') ||
        q.includes('facility') ||
        q.includes('calendar') ||
        q.includes('center') ||
        q.includes('upcoming event')
    ) {
        const isHelpQuery = q.includes('how does') || q.includes('how do') || q.includes('how to') || q.includes('guide');
        if (!isHelpQuery) {
            const daysMatch = q.match(/(\d{1,2})\s*days?/);
            const daysAhead = daysMatch ? Number(daysMatch[1]) : 14;
            const res = await executeTool('get_iec_center_schedule', { daysAhead }, toolCtx);
            if (!res.allowed) {
                return {
                    reply: 'Your current portal role does not have access to IEC Center bookings and schedule data.',
                    toolsCalled
                };
            }
            toolsCalled.push('get_iec_center_schedule');
            return { reply: formatIecScheduleReply(res), toolsCalled };
        }
    }

    // 8. Portal Help Guide (authorized for all access_ai callers)
    const helpRes = await executeTool('get_portal_help_guide', { topic: q }, toolCtx);
    if (helpRes.allowed) {
        toolsCalled.push('get_portal_help_guide');
        return {
            reply: formatHelpGuideReply(helpRes, getAuthorizedToolNames(toolCtx)),
            toolsCalled
        };
    }

    return {
        reply: 'Hello, I am Silas, your FOG ministry assistant. Ask me about FOG Portal workflows or authorized ministry summaries.',
        toolsCalled
    };
}

// =============================================================================
// EXPRESS ROUTE REGISTRATION
// =============================================================================

function registerSilasAiRoutes(app, deps) {
    const {
        db,
        requireAuth,
        requirePermission,
        logActivity,
        getUserPermissions,
        isSuperAdminUser,
        getCanonicalDisplayActor,
        getCanonicalAuditActor,
        getManilaTime,
        geminiRunner
    } = deps;

    if (!app || !db) {
        throw new TypeError('registerSilasAiRoutes requires Express app and SQLite db');
    }

    const resolvePermissions = typeof getUserPermissions === 'function'
        ? getUserPermissions
        : (auth) => (auth && Array.isArray(auth.permissions) ? auth.permissions : []);

    const resolveSuperAdmin = typeof isSuperAdminUser === 'function'
        ? isSuperAdminUser
        : () => false;

    const requireAiAccess = typeof requirePermission === 'function'
        ? requirePermission('access_ai')
        : (req, res, next) => next();

    const requireSuperAdminOnly = [
        typeof requireAuth === 'function' ? requireAuth : (req, res, next) => next(),
        (req, res, next) => {
            if (!req.auth || !resolveSuperAdmin(req.auth)) {
                return res.status(403).json({ success: false, error: 'Forbidden' });
            }
            return next();
        }
    ];

    function buildToolContext(req) {
        const auth = req.auth || {};
        const superAdmin = Boolean(resolveSuperAdmin(auth));
        const permList = resolvePermissions(auth);
        const permSet = new Set(Array.isArray(permList) ? permList : []);
        return {
            db,
            user: auth,
            hasPerm: (perm) => superAdmin || permSet.has(perm),
            isSuperAdmin: superAdmin
        };
    }

    function resolveDefaultSilasModel() {
        const envModel = typeof process.env.GEMINI_MODEL === 'string'
            ? process.env.GEMINI_MODEL.trim()
            : '';
        return envModel || DEFAULT_GEMINI_MODEL;
    }

    function getAllowedSilasModels() {
        const allowed = new Set(ALLOWED_SILAS_MODELS);
        const defaultModel = resolveDefaultSilasModel();
        if (defaultModel) allowed.add(defaultModel);
        return allowed;
    }

    function getSilasModelLabel(modelId) {
        const match = SILAS_MODEL_CATALOG.find(item => item.id === modelId);
        return match ? match.label : String(modelId || DEFAULT_GEMINI_MODEL);
    }

    function getRuntimeEnv() {
        const apiKey = typeof process.env.GEMINI_API_KEY === 'string'
            ? process.env.GEMINI_API_KEY.trim()
            : '';
        const model = resolveDefaultSilasModel();
        return { apiKey, model };
    }

    function resolveActiveRunner() {
        if (app.locals && typeof app.locals.silasGeminiRunner === 'function') {
            return app.locals.silasGeminiRunner;
        }
        if (typeof geminiRunner === 'function') {
            return geminiRunner;
        }
        return runSilasGeminiTurn;
    }

    async function maybeWriteLegacyChatLog(req, promptText, replyText, isPrivate) {
        if (isPrivate) return;
        try {
            if (!(await hasTable(db, 'ai_chat_logs'))) return;
            const canonicalActor =
                (typeof getCanonicalDisplayActor === 'function' && getCanonicalDisplayActor(req)) ||
                (typeof getCanonicalAuditActor === 'function' && getCanonicalAuditActor(req)) ||
                (req.auth && req.auth.username) ||
                'System';
            const createdAt = typeof getManilaTime === 'function'
                ? getManilaTime()
                : new Date().toISOString();
            await dbRun(
                db,
                `INSERT INTO ai_chat_logs (username, persona, prompt, response, is_private, created_at)
                 VALUES (?, ?, ?, ?, 0, ?)`,
                [canonicalActor, 'Silas', promptText, replyText, createdAt]
            );
        } catch {
            // Best-effort compatibility logging; never fail chat response
        }
    }

    // -------------------------------------------------------------------------
    // 1. POST /api/ai/chat (requirePermission('access_ai'))
    // -------------------------------------------------------------------------
    app.post('/api/ai/chat', requireAiAccess, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const rawMessage = typeof body.message === 'string'
                ? body.message
                : (typeof body.prompt === 'string' ? body.prompt : '');
            const trimmedMessage = rawMessage.trim();

            if (!trimmedMessage) {
                return res.status(400).json({
                    success: false,
                    error: 'Message is required.'
                });
            }
            if (trimmedMessage.length > MAX_MESSAGE_CHARS) {
                return res.status(400).json({
                    success: false,
                    error: `Message must be ${MAX_MESSAGE_CHARS} characters or fewer.`
                });
            }

            const history = Array.isArray(body.history) ? body.history : [];
            const isPrivate = Boolean(body.is_private);
            const toolCtx = buildToolContext(req);
            const auth = req.auth || {};
            const userId = parsePositiveInt(auth.userId ?? auth.id);
            const username =
                (typeof getCanonicalDisplayActor === 'function' && getCanonicalDisplayActor(req)) ||
                (typeof auth.username === 'string' && auth.username.trim()) ||
                'Member';

            let requestedModel = '';
            if (body.model !== undefined && body.model !== null) {
                if (typeof body.model !== 'string') {
                    return res.status(400).json({
                        success: false,
                        error: 'Unsupported Silas AI model selected.'
                    });
                }
                requestedModel = body.model.trim();
            }

            const { apiKey, model: defaultModel } = getRuntimeEnv();
            const allowedModels = getAllowedSilasModels();
            if (requestedModel && !allowedModels.has(requestedModel)) {
                return res.status(400).json({
                    success: false,
                    error: 'Unsupported Silas AI model selected.'
                });
            }
            const selectedModel = requestedModel || defaultModel;

            const [settings, monthSummary] = await Promise.all([
                loadAiSettings(db),
                loadCurrentMonthSummary(db)
            ]);

            let fallbackReason = null;
            if (!settings.enabled) {
                fallbackReason = 'disabled';
            } else if (!apiKey) {
                fallbackReason = 'no_api_key';
            } else if (monthSummary.month_spend_usd >= settings.soft_cap_usd) {
                fallbackReason = 'cap_reached';
            }

            if (!fallbackReason) {
                const toolDeclarations = getAuthorizedToolDeclarations(toolCtx);
                const activeRunner = resolveActiveRunner();
                try {
                    const turn = await activeRunner({
                        apiKey,
                        model: selectedModel,
                        userMessage: trimmedMessage,
                        history,
                        toolDeclarations,
                        executeTool: (name, args) => executeTool(name, args, toolCtx)
                    });

                    const safeReply = escapeAngleBrackets(redactSecret(turn && turn.reply ? turn.reply : '', apiKey));
                    const toolsCalled = Array.isArray(turn && turn.toolsCalled) ? turn.toolsCalled : [];
                    const promptTokens = Math.max(0, Number(turn && turn.promptTokens) || 0);
                    const outputTokens = Math.max(0, Number(turn && turn.outputTokens) || 0);
                    const estimatedCostUsd = roundUsd(turn && turn.estimatedCostUsd ? turn.estimatedCostUsd : 0);
                    const usedModel = (turn && typeof turn.model === 'string' && turn.model.trim()) ? turn.model.trim() : selectedModel;

                    await recordAiUsageLog(db, {
                        userId,
                        username,
                        model: usedModel,
                        mode: 'gemini',
                        promptTokens,
                        outputTokens,
                        estimatedCostUsd,
                        toolsCalled,
                        status: 'ok'
                    });

                    await maybeWriteLegacyChatLog(req, trimmedMessage, safeReply, isPrivate);

                    const updatedSpend = roundUsd(monthSummary.month_spend_usd + estimatedCostUsd);
                    return res.json({
                        success: true,
                        reply: safeReply,
                        response: safeReply,
                        mode: 'gemini',
                        fallback_reason: null,
                        model: usedModel,
                        model_label: getSilasModelLabel(usedModel),
                        tools_called: toolsCalled,
                        usage: {
                            month_spend_usd: updatedSpend,
                            soft_cap_usd: settings.soft_cap_usd,
                            monthly_budget_usd: settings.monthly_budget_usd
                        }
                    });
                } catch (err) {
                    const safeErrMsg = redactSecret(err && err.message ? err.message : 'Gemini call failed', apiKey);
                    console.error('[Silas AI v2] Gemini call failed, falling back to offline safe mode:', safeErrMsg);
                    fallbackReason = 'api_error';
                }
            }

            // Upgraded RBAC-checked Offline Silas Fallback
            const offlineResult = await runOfflineSilasFallback(trimmedMessage, toolCtx);
            const safeOfflineReply = escapeAngleBrackets(redactSecret(offlineResult.reply, apiKey));
            const offlineToolsCalled = Array.isArray(offlineResult.toolsCalled) ? offlineResult.toolsCalled : [];

            await recordAiUsageLog(db, {
                userId,
                username,
                model: selectedModel,
                mode: 'offline_fallback',
                promptTokens: 0,
                outputTokens: 0,
                estimatedCostUsd: 0,
                toolsCalled: offlineToolsCalled,
                status: fallbackReason
            });

            await maybeWriteLegacyChatLog(req, trimmedMessage, safeOfflineReply, isPrivate);

            return res.json({
                success: true,
                reply: safeOfflineReply,
                response: safeOfflineReply,
                mode: 'offline_fallback',
                fallback_reason: fallbackReason,
                model: selectedModel,
                model_label: getSilasModelLabel(selectedModel),
                tools_called: offlineToolsCalled,
                usage: {
                    month_spend_usd: monthSummary.month_spend_usd,
                    soft_cap_usd: settings.soft_cap_usd,
                    monthly_budget_usd: settings.monthly_budget_usd
                }
            });
        } catch (err) {
            console.error('[Silas AI v2] POST /api/ai/chat error:', err && err.message ? err.message : err);
            return res.status(500).json({
                success: false,
                error: 'Unable to process Silas AI request right now.'
            });
        }
    });

    // -------------------------------------------------------------------------
    // 2. GET /api/ai/status (requirePermission('access_ai'))
    // -------------------------------------------------------------------------
    app.get('/api/ai/status', requireAiAccess, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const toolCtx = buildToolContext(req);
            const [settings, monthSummary] = await Promise.all([
                loadAiSettings(db),
                loadCurrentMonthSummary(db)
            ]);
            const { apiKey, model } = getRuntimeEnv();
            const configured = Boolean(apiKey);

            let fallbackReason = null;
            if (!settings.enabled) fallbackReason = 'disabled';
            else if (!configured) fallbackReason = 'no_api_key';
            else if (monthSummary.month_spend_usd >= settings.soft_cap_usd) fallbackReason = 'cap_reached';

            const mode = fallbackReason ? 'offline_fallback' : 'gemini';

            return res.json({
                success: true,
                configured,
                enabled: settings.enabled,
                mode,
                fallback_reason: fallbackReason,
                model,
                default_model: model,
                available_models: SILAS_MODEL_CATALOG,
                month_spend_usd: monthSummary.month_spend_usd,
                soft_cap_usd: settings.soft_cap_usd,
                monthly_budget_usd: settings.monthly_budget_usd,
                month_queries: monthSummary.total_queries,
                is_super_admin: Boolean(toolCtx.isSuperAdmin),
                authorized_tools: getAuthorizedToolNames(toolCtx)
            });
        } catch (err) {
            console.error('[Silas AI v2] GET /api/ai/status error:', err && err.message ? err.message : err);
            return res.status(500).json({ success: false, error: 'Unable to load Silas AI status.' });
        }
    });

    // -------------------------------------------------------------------------
    // 3. GET /api/ai/usage (Super Admin ONLY)
    // -------------------------------------------------------------------------
    app.get('/api/ai/usage', ...requireSuperAdminOnly, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const [settings, monthSummary, byUserRows, recentRows] = await Promise.all([
                loadAiSettings(db),
                loadCurrentMonthSummary(db),
                dbAll(
                    db,
                    `SELECT
                        user_id,
                        COALESCE(NULLIF(TRIM(username), ''), 'Member') AS username,
                        COUNT(*) AS queries,
                        COALESCE(SUM(CASE WHEN mode = 'gemini' THEN 1 ELSE 0 END), 0) AS gemini_queries,
                        COALESCE(SUM(CASE WHEN mode = 'offline_fallback' THEN 1 ELSE 0 END), 0) AS offline_queries,
                        COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
                        COALESCE(SUM(output_tokens), 0) AS output_tokens,
                        COALESCE(SUM(estimated_cost_usd), 0) AS estimated_cost_usd
                     FROM ai_usage_logs
                     WHERE created_at >= strftime('%Y-%m-01', 'now')
                       AND created_at < strftime('%Y-%m-01', 'now', '+1 month')
                     GROUP BY user_id, COALESCE(NULLIF(TRIM(username), ''), 'Member')
                     ORDER BY estimated_cost_usd DESC, queries DESC
                     LIMIT 25`
                ),
                dbAll(
                    db,
                    `SELECT
                        id,
                        user_id,
                        username,
                        model,
                        mode,
                        prompt_tokens,
                        output_tokens,
                        estimated_cost_usd,
                        tools_called_json,
                        status,
                        created_at
                     FROM ai_usage_logs
                     ORDER BY id DESC
                     LIMIT 20`
                )
            ]);

            const { apiKey, model } = getRuntimeEnv();
            const softCapPct = settings.soft_cap_usd > 0
                ? Math.min(999, Math.round((monthSummary.month_spend_usd / settings.soft_cap_usd) * 1000) / 10)
                : 0;
            const budgetPct = settings.monthly_budget_usd > 0
                ? Math.min(999, Math.round((monthSummary.month_spend_usd / settings.monthly_budget_usd) * 1000) / 10)
                : 0;

            return res.json({
                success: true,
                configured: Boolean(apiKey),
                enabled: settings.enabled,
                model,
                month_spend_usd: monthSummary.month_spend_usd,
                soft_cap_usd: settings.soft_cap_usd,
                monthly_budget_usd: settings.monthly_budget_usd,
                soft_cap_pct: softCapPct,
                budget_pct: budgetPct,
                total_queries: monthSummary.total_queries,
                gemini_queries: monthSummary.gemini_queries,
                offline_queries: monthSummary.offline_queries,
                total_prompt_tokens: monthSummary.total_prompt_tokens,
                total_output_tokens: monthSummary.total_output_tokens,
                by_user: byUserRows.map(r => ({
                    user_id: r.user_id == null ? null : Number(r.user_id),
                    username: r.username,
                    queries: Number(r.queries || 0),
                    gemini_queries: Number(r.gemini_queries || 0),
                    offline_queries: Number(r.offline_queries || 0),
                    prompt_tokens: Number(r.prompt_tokens || 0),
                    output_tokens: Number(r.output_tokens || 0),
                    estimated_cost_usd: roundUsd(r.estimated_cost_usd || 0)
                })),
                recent_logs: recentRows.map(r => ({
                    id: Number(r.id),
                    user_id: r.user_id == null ? null : Number(r.user_id),
                    username: r.username || 'Member',
                    model: r.model,
                    mode: r.mode,
                    prompt_tokens: Number(r.prompt_tokens || 0),
                    output_tokens: Number(r.output_tokens || 0),
                    estimated_cost_usd: roundUsd(r.estimated_cost_usd || 0),
                    tools_called: safeParseJsonArray(r.tools_called_json),
                    status: r.status,
                    created_at: r.created_at
                }))
            });
        } catch (err) {
            console.error('[Silas AI v2] GET /api/ai/usage error:', err && err.message ? err.message : err);
            return res.status(500).json({ success: false, error: 'Unable to load Silas AI usage rollups.' });
        }
    });

    // -------------------------------------------------------------------------
    // 4. PUT /api/ai/settings (Super Admin ONLY)
    // -------------------------------------------------------------------------
    app.put('/api/ai/settings', ...requireSuperAdminOnly, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const current = await loadAiSettings(db);

            let nextEnabled = current.enabled ? 1 : 0;
            if (body.enabled !== undefined) {
                if (typeof body.enabled === 'boolean') {
                    nextEnabled = body.enabled ? 1 : 0;
                } else if (body.enabled === 0 || body.enabled === 1 || body.enabled === '0' || body.enabled === '1') {
                    nextEnabled = Number(body.enabled) === 1 ? 1 : 0;
                } else {
                    return res.status(400).json({ success: false, error: 'enabled must be a boolean or 0/1.' });
                }
            }

            let nextBudget = current.monthly_budget_usd;
            if (body.monthly_budget_usd !== undefined) {
                const parsedBudget = Number(body.monthly_budget_usd);
                if (!Number.isFinite(parsedBudget) || parsedBudget < 1 || parsedBudget > 100) {
                    return res.status(400).json({
                        success: false,
                        error: 'monthly_budget_usd must be a number between 1 and 100.'
                    });
                }
                nextBudget = Math.round(parsedBudget * 100) / 100;
            }

            let nextSoftCap = current.soft_cap_usd;
            if (body.soft_cap_usd !== undefined) {
                const parsedCap = Number(body.soft_cap_usd);
                if (!Number.isFinite(parsedCap) || parsedCap < 0.5 || parsedCap > nextBudget) {
                    return res.status(400).json({
                        success: false,
                        error: `soft_cap_usd must be between 0.50 and monthly_budget_usd (${nextBudget.toFixed(2)}).`
                    });
                }
                nextSoftCap = Math.round(parsedCap * 100) / 100;
            } else if (nextSoftCap > nextBudget) {
                nextSoftCap = nextBudget;
            }

            const actor =
                (typeof getCanonicalAuditActor === 'function' && getCanonicalAuditActor(req)) ||
                (req.auth && req.auth.username) ||
                'SuperAdmin';

            await dbRun(
                db,
                `UPDATE ai_settings
                 SET enabled = ?,
                     monthly_budget_usd = ?,
                     soft_cap_usd = ?,
                     updated_by = ?,
                     updated_at = datetime('now')
                 WHERE id = 1`,
                [nextEnabled, nextBudget, nextSoftCap, actor]
            );

            if (typeof logActivity === 'function') {
                logActivity(
                    actor,
                    'UPDATE_AI_SETTINGS',
                    `Updated Silas AI settings: enabled=${nextEnabled === 1}, soft_cap=$${nextSoftCap.toFixed(2)}, monthly_budget=$${nextBudget.toFixed(2)}`
                );
            }

            const updated = await loadAiSettings(db);
            return res.json({
                success: true,
                settings: updated
            });
        } catch (err) {
            console.error('[Silas AI v2] PUT /api/ai/settings error:', err && err.message ? err.message : err);
            return res.status(500).json({ success: false, error: 'Unable to update Silas AI settings.' });
        }
    });
}

module.exports = {
    registerSilasAiRoutes,
    loadAiSettings,
    loadCurrentMonthSummary
};
