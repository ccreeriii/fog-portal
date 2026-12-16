'use strict';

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

const VALID_TRACK_TYPES = Object.freeze([
    'new_facilitator',
    'returning_facilitator',
    'ministry',
    'general'
]);

const VALID_COURSE_STATUSES = Object.freeze([
    'published',
    'draft',
    'archived'
]);

const VALID_CONTENT_TYPES = Object.freeze([
    'youtube',
    'video_file',
    'reading'
]);

const VALID_ENROLLMENT_STATUSES = Object.freeze([
    'enrolled',
    'in_progress',
    'completed'
]);

const NEW_FACILITATOR_COURSE_SLUG = '2027-new-facilitator-track';
const RETURNING_FACILITATOR_COURSE_SLUG = '2027-returning-facilitator-refresher';

function getManilaTimestampString(nowDate = new Date()) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    }).formatToParts(nowDate);
    const map = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
    }
    const hour = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
}

const SEEDED_2027_COURSES = Object.freeze([
    {
        slug: NEW_FACILITATOR_COURSE_SLUG,
        title: '2027 Brand-New Facilitator Foundations 🌱',
        subtitle: 'Warm, practical foundations for first-time Alpha Youth & Fire Circle facilitators stepping out in faith.',
        track_type: 'new_facilitator',
        badge_label: '2027 Certified Facilitator',
        status: 'published',
        open_enrollment: 1,
        sort_order: 1,
        modules: [
            {
                sort_order: 1,
                title: 'The Heart of a Facilitator: Friend First, Not Lecturer',
                summary: 'Discover why hospitality, genuine curiosity, and listening matter more than knowing every theological answer.',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 180,
                min_watch_pct: 85,
                xp_reward: 25,
                guide_markdown: [
                    '# Friend First, Not Lecturer',
                    '',
                    'Welcome to the 2027 Alpha Youth & Fire Circle facilitator family! You were invited because you love Jesus and care about young people — not because you have a theology degree.',
                    '',
                    '## Core Posture of a FOG Facilitator',
                    '- **Listen 80%, speak 20%:** Your main job is creating a safe space where guests hear themselves think out loud and encounter God.',
                    '- **Be real, not polished:** Sharing honestly about your own questions gives students permission to be honest too.',
                    '- **Celebrate every voice:** Thank guests for sharing without immediately "correcting" or giving a mini-sermon.',
                    '- **Depend on the Holy Spirit:** You host the room; God transforms hearts.',
                    '',
                    '## Key Takeaway',
                    'A great Fire Circle feels like a warm campfire with friends, never a classroom pop quiz.'
                ].join('\n'),
                quiz: [
                    {
                        id: 'nf_m1_q1',
                        prompt: 'During discussion, a first-time guest shares an opinion about faith that sounds unsure or incomplete. What is the healthiest facilitator response?',
                        options: [
                            'Warmly thank them for being honest and ask an open follow-up like, "What made you think about it that way?"',
                            'Immediately correct them with three Bible verses so the group hears the right answer.',
                            'Skip past their comment quickly so the group does not get confused.'
                        ],
                        correctIndex: 0,
                        feedback: 'Affirming honesty builds trust and keeps the circle safe. The Holy Spirit works best in unhurried, judgment-free conversation.'
                    },
                    {
                        id: 'nf_m1_q2',
                        prompt: 'Roughly what balance of talking vs. listening should a facilitator aim for in a Fire Circle?',
                        options: [
                            'Talk 70% of the time so the group learns enough doctrine.',
                            'Listen around 80% of the time and guide gently with short, open questions.',
                            'Stay completely silent for the entire session.'
                        ],
                        correctIndex: 1,
                        feedback: 'Aiming for ~80% listening keeps the spotlight on your guests while your gentle prompts keep the conversation warm and moving.'
                    }
                ]
            },
            {
                sort_order: 2,
                title: 'Hosting a Warm Fire Circle',
                summary: 'Simple practical habits—before, during, and after the session—that help every young person feel genuinely seen.',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 180,
                min_watch_pct: 85,
                xp_reward: 25,
                guide_markdown: [
                    '# Hosting a Warm Fire Circle',
                    '',
                    'Before a young person ever opens up about faith, they ask one silent question: **"Do I belong here?"**',
                    '',
                    '## The 3-Part Rhythm',
                    '- **Before the circle:** Arrive 15 minutes early, pray with your co-facilitator, learn names, and make sure seating forms a welcoming circle with no one pushed behind.',
                    '- **Starting gently:** Open with a low-pressure icebreaker ("What was a small win this week?") before moving into episode questions.',
                    '- **Wrapping warmly:** End on time, thank everyone for showing up, and send a short encouraging Messenger check-in mid-week.',
                    '',
                    '## Co-Facilitator Teamwork',
                    '- Coordinate roles ahead of time: one leads the opening question while the other notices quiet guests and keeps an eye on time.'
                ].join('\n'),
                quiz: [
                    {
                        id: 'nf_m2_q1',
                        prompt: 'You notice a brand-new student sitting quietly on the edge of the circle looking at their phone. What is the best move?',
                        options: [
                            'Put them on the spot by calling their name first for the deepest question.',
                            'Warmly welcome them, invite them into the circle naturally, and let them know sharing is always optional.',
                            'Ignore them completely so they do not feel bothered.'
                        ],
                        correctIndex: 1,
                        feedback: 'Warm inclusion without pressure helps shy guests relax and open up at their own pace.'
                    },
                    {
                        id: 'nf_m2_q2',
                        prompt: 'Why is ending your Fire Circle on time an important act of hospitality?',
                        options: [
                            'It respects students’ curfews, rides, and energy—making them excited to come back next week.',
                            'Because deep conversations are not supposed to happen in small groups.',
                            'So facilitators can rush out without greeting anyone.'
                        ],
                        correctIndex: 0,
                        feedback: 'Respecting time honors parents, students, and the overall gathering rhythm—leaving guests wanting to return!'
                    }
                ]
            },
            {
                sort_order: 3,
                title: 'Handling Awkward Silences & Tough Faith Questions',
                summary: 'Stay calm when the room goes quiet, navigate dominant talkers with grace, and respond honestly to hard questions.',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 240,
                min_watch_pct: 85,
                xp_reward: 30,
                guide_markdown: [
                    '# Silences & Tough Questions Are Good Signs',
                    '',
                    'Every facilitator hits a quiet moment or a tricky question—and both are signs that real thinking is happening!',
                    '',
                    '## Embracing the 7-Second Pause',
                    '- Count slowly to **7 in your head** after asking a question. Teens often need a few seconds to translate thoughts into words.',
                    '- If it stays quiet, rephrase the question more simply or let your co-facilitator model a short, honest 20-second answer.',
                    '',
                    '## When Someone Asks a Tough Question',
                    '- **It is 100% okay to say "I don’t know!"** Try: *"That is such a real question. What do the rest of you think?"* or *"I’d love to ask our Shepherd Lead and get back to you next week."*',
                    '- Never fake an answer or get defensive—humility makes Jesus look real.',
                    '',
                    '## Balancing One Talkative Voice',
                    '- Affirm their thought kindly, then widen the circle: *"Thanks for sharing that, Marco! Let’s hear from someone who hasn’t had a chance to jump in yet."*'
                ].join('\n'),
                quiz: [
                    {
                        id: 'nf_m3_q1',
                        prompt: 'You ask a discussion question and the circle goes quiet for 4 seconds. What should you do first?',
                        options: [
                            'Panic and immediately answer your own question for 3 minutes.',
                            'Smile calmly, hold a comfortable 7-second pause to give students space to think, and simplify if still quiet.',
                            'End the discussion early.'
                        ],
                        correctIndex: 1,
                        feedback: 'A relaxed 7-second pause tells the group there is no rush—often the bravest answer arrives right at second 6!'
                    },
                    {
                        id: 'nf_m3_q2',
                        prompt: 'A student asks, "Why does God allow suffering?" and you feel unsure how to explain it fully. What is the best response?',
                        options: [
                            'Affirm how honest and important the question is, invite the group’s thoughts, and offer to explore it together or follow up with a Shepherd Lead.',
                            'Tell them they should not ask doubting questions at Alpha Youth.',
                            'Make up a complicated theological answer on the spot so you look knowledgeable.'
                        ],
                        correctIndex: 0,
                        feedback: 'Honesty and empathy beat having polished answers every time. Guests remember how safe they felt asking!'
                    },
                    {
                        id: 'nf_m3_q3',
                        prompt: 'One enthusiastic member has been answering every question first for 15 minutes while quieter members shrink back. How do you guide the room?',
                        options: [
                            'Publicly scold them for talking too much.',
                            'Let them keep talking for the whole session so there are no silences.',
                            'Warmly affirm their contribution, then gently invite unheard voices: "Love that perspective—let’s hear from someone who hasn’t shared yet!"'
                        ],
                        correctIndex: 2,
                        feedback: 'Affirming and redirecting keeps the enthusiastic member encouraged while opening space for quieter guests.'
                    }
                ]
            },
            {
                sort_order: 4,
                title: 'Alpha Youth Series Official Facilitator Training',
                summary: 'Watch the official Alpha Youth small-group facilitation training clip and apply its core principles to our 2027 runs.',
                content_type: 'youtube',
                video_url: 'https://www.youtube.com/watch?v=fViYK_Xb3Wg',
                duration_seconds: 300,
                min_watch_pct: 85,
                xp_reward: 35,
                guide_markdown: [
                    '# Official Alpha Youth Training Session',
                    '',
                    'Watch at least **85%** of this training video to unlock the Scenario Check below.',
                    '',
                    '## Watch & Reflect',
                    '- Notice how facilitators keep discussion relational, welcoming, and centered on listening rather than debating.',
                    '- Pay attention to how transitions from the episode into discussion feel natural and unforced.',
                    '',
                    '> **Admin / Coach Note:** Shepherd Leads can update this module in **Manage Courses** anytime to link a specific official Alpha Youth YouTube training URL or upload a private MyAlpha MP4 clip directly into secure FOG Equip storage.'
                ].join('\n'),
                quiz: [
                    {
                        id: 'nf_m4_q1',
                        prompt: 'What is the main purpose of the discussion breaks in the Alpha Youth Series?',
                        options: [
                            'To test whether guests memorized the video script.',
                            'To give young people an open, relaxed space to share honest thoughts, questions, and life stories with friends.',
                            'To debate and win arguments against skeptics.'
                        ],
                        correctIndex: 1,
                        feedback: 'Alpha Youth thrives on friendship and honest conversation—never debates or pop quizzes.'
                    },
                    {
                        id: 'nf_m4_q2',
                        prompt: 'When moving from the Alpha Youth video back into small-group sharing, what helps keep the momentum natural?',
                        options: [
                            'Use the built-in discussion prompt on screen and invite casual reactions like "What stood out to you?"',
                            'Deliver a 15-minute recap lecture before asking anyone to speak.',
                            'Require every single person to answer in clockwise order even if they want to pass.'
                        ],
                        correctIndex: 0,
                        feedback: 'Simple, open reaction prompts ("What stood out to you?") make jumping into conversation effortless.'
                    }
                ]
            },
            {
                sort_order: 5,
                title: 'Safeguarding, Confidentiality & EmberCare Basics',
                summary: 'Protect every youth member’s trust, recognize pastoral red flags, and know when to escalate to a Shepherd Lead.',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 240,
                min_watch_pct: 85,
                xp_reward: 35,
                guide_markdown: [
                    '# Protecting Trust & Safeguarding Our Youth',
                    '',
                    'Our Fire Circles are sacred spaces of trust. Safeguarding protects both our young people and our facilitators.',
                    '',
                    '## Confidentiality — And Its One Vital Exception',
                    '- **Keep group stories private:** Never gossip or share personal stories outside the circle.',
                    '- **The Safety Exception:** If a young person discloses **self-harm, suicidal thoughts, abuse, or immediate danger**, you MUST gently let them know you care too much to carry it alone and immediately escalate to a **Shepherd Lead**.',
                    '',
                    '## Wise Boundaries & EmberCare',
                    '- Never meet 1-on-1 in an isolated room; keep meetups visible, group-friendly, or paired with a co-facilitator.',
                    '- Log simple, caring touchpoints in **EmberCare** once approved as an Active Facilitator—keeping notes respectful, factual, and free of gossip.',
                    '- Check in on your own heart too! Submit your Leader Energy Pulse honestly whenever you feel stretched.'
                ].join('\n'),
                quiz: [
                    {
                        id: 'nf_m5_q1',
                        prompt: 'After a Fire Circle, a student confides privately that they have been thinking about hurting themselves and asks you to "promise not to tell anyone." What MUST you do?',
                        options: [
                            'Keep it completely secret forever because confidentiality has no exceptions.',
                            'Listen with deep compassion, avoid shaming them, kindly explain that their safety comes first, and immediately escalate to a Shepherd Lead.',
                            'Post the details in the facilitator group chat asking everyone for advice.'
                        ],
                        correctIndex: 1,
                        feedback: 'Safety always comes before secrecy. Calmly escalating directly to a Shepherd Lead (never gossiping in group chats) protects the student with dignity and care.'
                    },
                    {
                        id: 'nf_m5_q2',
                        prompt: 'Which practice reflects healthy pastoral boundaries for FOG Youth facilitators?',
                        options: [
                            'Meeting a minor alone in a closed private room late at night.',
                            'Keeping mentoring visible or paired with a co-facilitator and logging concise, respectful EmberCare notes.',
                            'Writing rumors or personal judgments in shared notes.'
                        ],
                        correctIndex: 1,
                        feedback: 'Visible, accountable ministry and respectful notes keep everyone safe, honored, and cared for.'
                    }
                ]
            }
        ]
    },
    {
        slug: RETURNING_FACILITATOR_COURSE_SLUG,
        title: '2027 Returning Facilitator Refresher 🔥',
        subtitle: 'Sharpen your follow-up questions, mentor a brand-new co-facilitator, and serve sustainably across 2027 runs.',
        track_type: 'returning_facilitator',
        badge_label: '2027 Senior Facilitator',
        status: 'published',
        open_enrollment: 1,
        sort_order: 2,
        modules: [
            {
                sort_order: 1,
                title: 'Asking Deeper Follow-Up Questions That Spark Real Sharing',
                summary: 'Move beyond surface-level "yes/no" replies using curiosity-driven follow-up prompts that draw out heart stories.',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 180,
                min_watch_pct: 85,
                xp_reward: 30,
                guide_markdown: [
                    '# Going One Layer Deeper',
                    '',
                    'Thank you for returning to pour into another wave of Alpha Youth! As a seasoned facilitator, your superpower is **active listening paired with gentle curiosity**.',
                    '',
                    '## Three High-Impact Follow-Ups',
                    '- **"Tell me more about that..."** — Invites depth without putting words in their mouth.',
                    '- **"How did that season make you feel about God?"** — Bridges head knowledge to heart experience.',
                    '- **"Has anyone else ever felt something similar?"** — Connects one brave story to the whole circle so nobody feels alone.',
                    '',
                    '## Watch Out for Facilitator Autopilot',
                    '- Avoid rushing through every printed question on the sheet. One honest 12-minute conversation beats five rushed answers.'
                ].join('\n'),
                quiz: [
                    {
                        id: 'rf_m1_q1',
                        prompt: 'A student briefly mentions, "I used to pray a lot, but lately it feels quiet." Which follow-up best opens real conversation?',
                        options: [
                            'Move immediately to Question #4 so you finish the entire worksheet.',
                            'Thank them for sharing and gently ask, "What has that quiet season felt like for you—has anyone else here ever felt that too?"',
                            'Tell them they just need to read more chapters every morning.'
                        ],
                        correctIndex: 1,
                        feedback: 'Mirroring their honesty and inviting shared empathy turns a brief comment into a healing group moment.'
                    },
                    {
                        id: 'rf_m1_q2',
                        prompt: 'If your group is deeply engaged on Question #2 and time is almost up, what is the wisest facilitator move?',
                        options: [
                            'Cut them off mid-story so you can speed through Questions #3, #4, and #5.',
                            'Stay with the meaningful conversation God is already sparking and wrap up warmly on time.',
                            'Extend the session by 45 minutes without telling anyone.'
                        ],
                        correctIndex: 1,
                        feedback: 'Discussion questions are a launchpad, not a checklist! Go where the real life and honesty are happening.'
                    }
                ]
            },
            {
                sort_order: 2,
                title: 'Mentoring & Co-Facilitating With a Brand-New Partner',
                summary: 'Empower a first-time co-facilitator with clear roles, pre-huddle prayer, and encouraging 2-minute debriefs.',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 180,
                min_watch_pct: 85,
                xp_reward: 30,
                guide_markdown: [
                    '# Multiplying Facilitators Through Co-Leading',
                    '',
                    'One of the greatest gifts you can give FOG in 2027 is helping a brand-new facilitator grow in confidence beside you.',
                    '',
                    '## The 4-Step Co-Facilitation Ladder',
                    '- **Week 1–2:** You model the main facilitation while your partner opens the icebreaker and tracks names/check-ins.',
                    '- **Week 3–4:** Share the lead—your partner introduces 1–2 main questions while you back them up warmly.',
                    '- **Week 5+:** Let your partner anchor full segments while you support quiet guests and pray silently.',
                    '- **After every session (2-min debrief):** Share **1 thing they did well** ("I loved how warmly you welcomed Mia!") and **1 small tweak** for next week.'
                ].join('\n'),
                quiz: [
                    {
                        id: 'rf_m2_q1',
                        prompt: 'Your brand-new co-facilitator asks a question and looks nervous during a 5-second silence. How should you support them?',
                        options: [
                            'Take over the entire rest of the session so they do not feel awkward.',
                            'Stay calm, give a warm nod, and if needed jump in briefly as a peer to help spark sharing—then hand the baton right back.',
                            'Point out in front of the group that they asked the question poorly.'
                        ],
                        correctIndex: 1,
                        feedback: 'Backing up your partner gently while keeping their confidence intact helps them grow fast!'
                    },
                    {
                        id: 'rf_m2_q2',
                        prompt: 'What makes a post-session debrief most encouraging for a new co-facilitator?',
                        options: [
                            'A quick 2-minute chat highlighting one specific win they had plus one gentle growth tip for next time.',
                            'Skipping debriefs entirely until the end of the 10-week run.',
                            'Giving a long list of everything they forgot to say.'
                        ],
                        correctIndex: 0,
                        feedback: 'Short, specific encouragement builds lasting confidence and healthy leadership culture.'
                    }
                ]
            },
            {
                sort_order: 3,
                title: 'Running External School/Parish Alpha & Avoiding Burnout',
                summary: 'Adapt smoothly to campus/parish hosts, represent FOG with honor, and guard your own spiritual rest.',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 240,
                min_watch_pct: 85,
                xp_reward: 40,
                guide_markdown: [
                    '# Serving Beyond Our Walls — Without Running Empty',
                    '',
                    'In 2027, FOG is stepping into external schools, campuses, and partner parishes. We go as humble servants, not guests who take over.',
                    '',
                    '## External Campus & Parish Posture',
                    '- **Honor the host:** Respect school/parish guidelines, dress appropriately, leave every room cleaner than you found it, and follow host safeguarding rules.',
                    '- **Keep it simple & relational:** External groups may have tighter bell schedules—prepare 2 crisp core questions so every student still feels heard.',
                    '',
                    '## Guarding Against Facilitator Burnout',
                    '- **Ministry flows from overflow:** Stay rooted in your own prayer life, community, and rest—do not carry every guest’s burdens alone.',
                    '- **Speak up early:** Use the **EmberCare Leader Energy Pulse** honestly ("Stretched" or "Need Rest") so Shepherd Leads can step in with prayer and coverage before exhaustion hits.'
                ].join('\n'),
                quiz: [
                    {
                        id: 'rf_m3_q1',
                        prompt: 'You are facilitating an Alpha Youth session at a partner school and the bell gives you only 20 minutes for discussion. What is the best adjustment?',
                        options: [
                            'Keep students 15 minutes past dismissal so you finish all questions.',
                            'Respect the school schedule, choose 1–2 warm high-impact questions, leave the room tidy, and honor the host teachers.',
                            'Cancel discussion altogether.'
                        ],
                        correctIndex: 1,
                        feedback: 'Honoring host schedules and spaces builds long-term trust that keeps doors open for future Alpha runs.'
                    },
                    {
                        id: 'rf_m3_q2',
                        prompt: 'Midway through the semester, exams and work pile up and you feel emotionally drained before Saturday’s Fire Circle. What is the healthiest move?',
                        options: [
                            'Hide your fatigue and push through silently until you burn out.',
                            'Ghost the group without telling anyone.',
                            'Be honest early—log a "Stretched" or "Need Rest" EmberCare pulse and coordinate with your co-facilitator & Shepherd Lead for support.'
                        ],
                        correctIndex: 2,
                        feedback: 'Healthy leaders serve in teams! Communicating early lets the community pray for you and share the load.'
                    }
                ]
            }
        ]
    }
]);

async function initializeFogEquipSchema(database, options = {}) {
    if (!database) {
        throw new Error('Database instance is required for initializeFogEquipSchema.');
    }

    const nowFn = typeof options.getManilaTime === 'function'
        ? options.getManilaTime
        : () => getManilaTimestampString();

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS equip_courses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            subtitle TEXT,
            track_type TEXT DEFAULT 'general',
            badge_label TEXT DEFAULT 'Certified Facilitator',
            status TEXT DEFAULT 'published',
            open_enrollment INTEGER DEFAULT 1,
            sort_order INTEGER DEFAULT 0,
            created_by TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS equip_modules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            course_id INTEGER NOT NULL,
            sort_order INTEGER DEFAULT 0,
            title TEXT NOT NULL,
            summary TEXT,
            content_type TEXT NOT NULL,
            video_url TEXT,
            duration_seconds INTEGER DEFAULT 300,
            min_watch_pct INTEGER DEFAULT 85,
            guide_markdown TEXT,
            quiz_json TEXT DEFAULT '[]',
            xp_reward INTEGER DEFAULT 25,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS equip_enrollments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            course_id INTEGER NOT NULL,
            youth_id INTEGER NOT NULL,
            user_id INTEGER,
            status TEXT DEFAULT 'enrolled',
            enrolled_via TEXT DEFAULT 'manual',
            certified_at TEXT,
            promoted_to_care_at TEXT,
            enrolled_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(course_id, youth_id)
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS equip_module_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            module_id INTEGER NOT NULL,
            course_id INTEGER NOT NULL,
            youth_id INTEGER NOT NULL,
            watched_seconds INTEGER DEFAULT 0,
            max_position_seconds INTEGER DEFAULT 0,
            watch_pct REAL DEFAULT 0,
            watch_verified INTEGER DEFAULT 0,
            last_heartbeat_at TEXT,
            quiz_attempts INTEGER DEFAULT 0,
            quiz_best_score INTEGER DEFAULT 0,
            quiz_passed INTEGER DEFAULT 0,
            completed_at TEXT,
            xp_awarded INTEGER DEFAULT 0,
            updated_at TEXT NOT NULL,
            UNIQUE(module_id, youth_id)
        )`
    );

    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_equip_modules_course_sort
         ON equip_modules (course_id, sort_order, id)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_equip_enrollments_youth
         ON equip_enrollments (youth_id, status)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_equip_enrollments_course
         ON equip_enrollments (course_id, status)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_equip_progress_youth_course
         ON equip_module_progress (youth_id, course_id)`
    );

    let seededCourses = 0;
    let seededModules = 0;
    const nowTs = nowFn();

    for (const course of SEEDED_2027_COURSES) {
        const existing = await getStatement(
            database,
            `SELECT id FROM equip_courses WHERE slug = ?`,
            [course.slug]
        );
        if (existing) continue;

        const insertCourse = await runStatement(
            database,
            `INSERT INTO equip_courses (
                slug,
                title,
                subtitle,
                track_type,
                badge_label,
                status,
                open_enrollment,
                sort_order,
                created_by,
                created_at,
                updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                course.slug,
                course.title,
                course.subtitle,
                course.track_type,
                course.badge_label,
                course.status,
                course.open_enrollment,
                course.sort_order,
                'system-seed',
                nowTs,
                nowTs
            ]
        );
        const courseId = insertCourse.lastID;
        seededCourses += 1;

        for (const mod of course.modules) {
            await runStatement(
                database,
                `INSERT INTO equip_modules (
                    course_id,
                    sort_order,
                    title,
                    summary,
                    content_type,
                    video_url,
                    duration_seconds,
                    min_watch_pct,
                    guide_markdown,
                    quiz_json,
                    xp_reward,
                    created_at,
                    updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    courseId,
                    mod.sort_order,
                    mod.title,
                    mod.summary,
                    mod.content_type,
                    mod.video_url || '',
                    mod.duration_seconds,
                    mod.min_watch_pct,
                    mod.guide_markdown || '',
                    JSON.stringify(mod.quiz || []),
                    mod.xp_reward,
                    nowTs,
                    nowTs
                ]
            );
            seededModules += 1;
        }
    }

    return {
        seededCourses,
        seededModules
    };
}

module.exports = {
    VALID_TRACK_TYPES,
    VALID_COURSE_STATUSES,
    VALID_CONTENT_TYPES,
    VALID_ENROLLMENT_STATUSES,
    NEW_FACILITATOR_COURSE_SLUG,
    RETURNING_FACILITATOR_COURSE_SLUG,
    SEEDED_2027_COURSES,
    getManilaTimestampString,
    initializeFogEquipSchema
};
