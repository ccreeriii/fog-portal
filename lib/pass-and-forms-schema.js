'use strict';

const crypto = require('node:crypto');

function runStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            return resolve(row || null);
        });
    });
}

function allStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            return resolve(rows || []);
        });
    });
}

const DEFAULT_FACILITATOR_FORM_SLUG = '2027-facilitator-signup';

const SAFE_FORM_THEME_COLORS = Object.freeze([
    '#EA580C',
    '#4F46E5',
    '#059669',
    '#DC2626',
    '#0284C7',
    '#7C3AED'
]);

const DEFAULT_FACILITATOR_FORM_SCHEMA = Object.freeze({
    version: 2,
    themeColor: '#EA580C',
    submitLabel: 'Submit Response 🔥',
    oneResponsePerUser: false,
    branchQuestionId: 'facilitator_journey',
    sections: [
        {
            id: 'section_1',
            title: "Section 1: Let's Get to Know You",
            description: 'Tell us a little about yourself so we can welcome you and build our 2027 Alpha Youth Facilitator team.',
            branch: null,
            questions: [
                {
                    id: 'full_name',
                    type: 'short_text',
                    label: 'Full Name',
                    required: true,
                    placeholder: 'e.g. Juan Dela Cruz'
                },
                {
                    id: 'nickname_fb',
                    type: 'short_text',
                    label: 'Nickname & FB/Messenger Name',
                    required: true,
                    placeholder: 'e.g. Juan / Juan D. Cruz (Messenger)'
                },
                {
                    id: 'age_group',
                    type: 'radio',
                    label: 'Age Group',
                    required: true,
                    options: [
                        '13–15 (Junior High)',
                        '16–18 (Senior High)',
                        '19–22 (College / Young Adult)',
                        '23–25 (Young Professional)',
                        '26+ (Older Youth / Mentor)'
                    ]
                },
                {
                    id: 'alpha_batch',
                    type: 'radio',
                    label: 'Alpha Youth Batch',
                    required: true,
                    options: [
                        'Alpha Youth Batch 1',
                        'Alpha Youth Batch 2',
                        'Alpha Youth Batch 3',
                        'Alpha Youth Batch 4',
                        'Alpha Youth 2025 / 2026',
                        'First time joining Alpha Youth / Other'
                    ]
                },
                {
                    id: 'facilitator_journey',
                    type: 'radio',
                    label: 'Facilitator Journey',
                    required: true,
                    options: [
                        {
                            value: 'new_facilitator',
                            label: 'Brand-New Facilitator — First time facilitating! 🌱',
                            nextSection: 'section_2a'
                        },
                        {
                            value: 'returning_facilitator',
                            label: 'Returning Facilitator — I have facilitated before! 🔥',
                            nextSection: 'section_2b'
                        }
                    ]
                }
            ]
        },
        {
            id: 'section_2a',
            title: 'Section 2A: For Brand-New Facilitators 🌱',
            description: "We're cheering for you as you step out in faith! You'll be trained, supported, and never left on your own.",
            branch: 'new_facilitator',
            questions: [
                {
                    id: 'new_excitement',
                    type: 'paragraph',
                    label: 'What excites you most about serving as an Alpha Youth Facilitator?',
                    required: true,
                    placeholder: 'Share what excites you or what God has placed on your heart...'
                },
                {
                    id: 'new_starting_style',
                    type: 'radio',
                    label: 'What starting style feels most comfortable for you?',
                    required: true,
                    options: [
                        'Co-facilitating alongside an experienced facilitator',
                        'Helping host & welcome first before leading discussion',
                        'Ready to co-lead a small group right away',
                        'Open wherever the team needs me'
                    ]
                },
                {
                    id: 'new_nervous',
                    type: 'checkbox',
                    label: 'Is there anything making you feel nervous? (Check all that apply)',
                    required: false,
                    allowOther: true,
                    options: [
                        'Awkward silences in small group discussions',
                        'Handling tough faith or life questions',
                        'Speaking in front of peers',
                        'Balancing school or work schedules',
                        'Feeling like I do not know enough Scripture yet'
                    ]
                }
            ]
        },
        {
            id: 'section_2b',
            title: 'Section 2B: For Returning Facilitators 🔥',
            description: 'Thank you for coming back to pour into the next wave of Alpha Youth!',
            branch: 'returning_facilitator',
            questions: [
                {
                    id: 'ret_highlight',
                    type: 'paragraph',
                    label: 'What is one thing you loved or learned from facilitating before?',
                    required: true,
                    placeholder: 'Share a favorite moment, breakthrough, or lesson...'
                },
                {
                    id: 'ret_mentoring',
                    type: 'radio',
                    label: 'Are you open to mentoring a new co-facilitator this year?',
                    required: true,
                    options: [
                        "Yes, I'd love to mentor a new co-facilitator!",
                        'Open to it with a bit of guidance',
                        'Prefer to pair with another returning facilitator this run'
                    ]
                },
                {
                    id: 'ret_refresher_topics',
                    type: 'checkbox',
                    label: 'Which refresher topics would help you most for 2027?',
                    required: false,
                    allowOther: true,
                    options: [
                        'Deepening group discussion & active listening',
                        'Praying with guests during Alpha Weekend',
                        'Mentoring and empowering a new co-facilitator',
                        'Navigating sensitive pastoral or emotional moments',
                        'Keeping group conversations warm and on time'
                    ]
                }
            ]
        },
        {
            id: 'section_3',
            title: 'Section 3: The Heart of a Facilitator ❤️',
            description: 'Great facilitators do not need to have every answer—just a warm, prayerful, and listening heart. Check all 5 to say "Count Me In!"',
            branch: null,
            questions: [
                {
                    id: 'heart_checklist',
                    type: 'checkbox',
                    label: '"Count Me In!" Best Practices Checklist',
                    required: true,
                    minSelected: 5,
                    options: [
                        'I will listen more than I talk—creating a safe, judgment-free space for honest questions.',
                        'I will pray regularly for my small group members by name.',
                        'I will show up prepared, on time, and communicate early if an emergency comes up.',
                        'I will honor confidentiality and protect every youth member’s trust and dignity.',
                        'I will stay teachable, depend on the Holy Spirit, and serve in unity with my co-facilitator and leaders.'
                    ]
                }
            ]
        },
        {
            id: 'section_4',
            title: 'Section 4: January 2027 Training & Service 📅',
            description: 'Help us coordinate our January 2027 training sessions and team assignments.',
            branch: null,
            questions: [
                {
                    id: 'service_contexts',
                    type: 'checkbox',
                    label: 'Which age groups or External Schools & Parishes are you open to serving?',
                    required: false,
                    options: [
                        'Junior High (13–15)',
                        'Senior High (16–18)',
                        'College / Young Adults (19–25)',
                        'External Schools & Campus Alpha',
                        'External Parishes & Community Outreaches'
                    ]
                },
                {
                    id: 'jan_2027_availability',
                    type: 'checkbox',
                    label: 'January 2027 Training Availability (Check all that work for you)',
                    required: true,
                    options: [
                        'Sat, Jan 16, 2027 (Session 1 — Note: Sinulog Weekend)',
                        'Sat, Jan 23, 2027 (Session 2)',
                        'Saturday mornings',
                        'Saturday afternoons before 4PM GIG',
                        'Sunday afternoons',
                        'Weekday evening online kickoff via Google Meet'
                    ]
                },
                {
                    id: 'prayer_or_notes',
                    type: 'paragraph',
                    label: 'Anything else to share or a prayer request?',
                    required: false,
                    placeholder: 'Optional — we would love to pray for you!'
                }
            ]
        }
    ]
});

const SCHEMA_STATEMENTS = Object.freeze([
    `CREATE TABLE IF NOT EXISTS auth_pass_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        youth_id INTEGER,
        token_hash TEXT NOT NULL UNIQUE,
        token_enc TEXT NOT NULL,
        created_by TEXT,
        created_at TEXT NOT NULL,
        last_used_at TEXT,
        use_count INTEGER DEFAULT 0,
        revoked_at TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_auth_pass_tokens_user
     ON auth_pass_tokens (user_id, revoked_at)`,
    `CREATE INDEX IF NOT EXISTS idx_auth_pass_tokens_youth
     ON auth_pass_tokens (youth_id, revoked_at)`,
    `CREATE TABLE IF NOT EXISTS user_security_pins (
        user_id INTEGER PRIMARY KEY,
        pin_hash TEXT NOT NULL,
        failed_attempts INTEGER DEFAULT 0,
        locked_until TEXT,
        updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS auth_persistent_sessions (
        session_id TEXT PRIMARY KEY,
        user_id INTEGER,
        youth_id INTEGER,
        username TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_auth_persistent_sessions_expires
     ON auth_persistent_sessions (expires_at)`,
    `CREATE TABLE IF NOT EXISTS app_runtime_secrets (
        secret_key TEXT PRIMARY KEY,
        secret_value TEXT NOT NULL,
        created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS fog_forms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        confirmation_message TEXT,
        status TEXT DEFAULT 'active'
            CHECK (status IN ('active', 'draft', 'closed')),
        allow_public INTEGER DEFAULT 1
            CHECK (allow_public IN (0, 1)),
        schema_json TEXT NOT NULL,
        created_by TEXT,
        created_at TEXT,
        updated_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS fog_form_responses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id INTEGER NOT NULL,
        youth_id INTEGER,
        respondent_name TEXT,
        branch_key TEXT,
        answers_json TEXT NOT NULL,
        submitted_at TEXT NOT NULL,
        FOREIGN KEY (form_id)
            REFERENCES fog_forms(id)
            ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_fog_form_responses_form
     ON fog_form_responses (form_id, submitted_at)`,
    `CREATE INDEX IF NOT EXISTS idx_fog_form_responses_branch
     ON fog_form_responses (form_id, branch_key)`
]);

async function ensurePassFormsMasterSecret(database) {
    const envSecret =
        (typeof process.env.SESSION_SECRET === 'string' && process.env.SESSION_SECRET.trim()) ||
        (typeof process.env.KOINONIA_SESSION_SECRET === 'string' && process.env.KOINONIA_SESSION_SECRET.trim()) ||
        (typeof process.env.EMAIL_OUTBOX_ENCRYPTION_KEY === 'string' && process.env.EMAIL_OUTBOX_ENCRYPTION_KEY.trim()) ||
        '';
    if (envSecret) return envSecret;

    const existing = await getStatement(
        database,
        `SELECT secret_value FROM app_runtime_secrets WHERE secret_key = ?`,
        ['pass_forms_master_secret']
    );
    if (existing && typeof existing.secret_value === 'string' && existing.secret_value.length >= 32) {
        return existing.secret_value;
    }

    const generated = crypto.randomBytes(32).toString('hex');
    const nowIso = new Date().toISOString();
    await runStatement(
        database,
        `INSERT OR IGNORE INTO app_runtime_secrets (secret_key, secret_value, created_at) VALUES (?, ?, ?)`,
        ['pass_forms_master_secret', generated, nowIso]
    );
    const persisted = await getStatement(
        database,
        `SELECT secret_value FROM app_runtime_secrets WHERE secret_key = ?`,
        ['pass_forms_master_secret']
    );
    return persisted && persisted.secret_value ? persisted.secret_value : generated;
}

async function seedDefaultFacilitatorForm(database) {
    const existing = await getStatement(
        database,
        `SELECT id FROM fog_forms WHERE slug = ?`,
        [DEFAULT_FACILITATOR_FORM_SLUG]
    );
    if (existing) return existing.id;

    const nowIso = new Date().toISOString();
    const result = await runStatement(
        database,
        `INSERT OR IGNORE INTO fog_forms (
            slug,
            title,
            description,
            confirmation_message,
            status,
            allow_public,
            schema_json,
            created_by,
            created_at,
            updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            DEFAULT_FACILITATOR_FORM_SLUG,
            'Step Up & Spark the Fire: 2027 Alpha Youth Facilitator Sign-Up 🔥',
            'Ready to walk with young people in faith, friendship, and honest conversation? Whether this is your very first time facilitating or you are returning to pour into another wave, we would love to serve alongside you in 2027!',
            'Woohoo! Thank you for saying YES to sparking the fire in 2027! 🔥 Our Alpha Youth leadership team received your sign-up and will reach out on Messenger with our January 2027 training details. We are already praying for you!',
            'active',
            1,
            JSON.stringify(DEFAULT_FACILITATOR_FORM_SCHEMA),
            'system-seed',
            nowIso,
            nowIso
        ]
    );
    return result.lastID;
}

async function loadActivePersistentSessions(database) {
    const now = Date.now();
    await runStatement(
        database,
        `DELETE FROM auth_persistent_sessions WHERE expires_at <= ?`,
        [now]
    );
    return allStatement(
        database,
        `SELECT session_id, user_id, youth_id, username, created_at, expires_at
         FROM auth_persistent_sessions
         WHERE expires_at > ?`,
        [now]
    );
}

async function initializePassAndFormsSchema(database) {
    for (const statement of SCHEMA_STATEMENTS) {
        await runStatement(database, statement);
    }
    const masterSecret = await ensurePassFormsMasterSecret(database);
    await seedDefaultFacilitatorForm(database);
    const persistentSessions = await loadActivePersistentSessions(database);
    return { masterSecret, persistentSessions };
}

const PIN_UNLOCK_COOKIE_NAME = 'fog_pin_unlock';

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

module.exports = {
    DEFAULT_FACILITATOR_FORM_SLUG,
    DEFAULT_FACILITATOR_FORM_SCHEMA,
    SAFE_FORM_THEME_COLORS,
    SCHEMA_STATEMENTS,
    PIN_UNLOCK_COOKIE_NAME,
    expirePinUnlockCookie,
    initializePassAndFormsSchema,
    ensurePassFormsMasterSecret,
    seedDefaultFacilitatorForm,
    loadActivePersistentSessions
};
