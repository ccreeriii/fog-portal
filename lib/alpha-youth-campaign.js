'use strict';

/**
 * FOG Portal v165 — Alpha Youth 10-Session 3D Companion Catalog (Wave B — Complete 10/10)
 * lib/alpha-youth-campaign.js
 *
 * 100% International English catalog of original FOG 3D worlds, procedural relics,
 * plain-English Bible verses (NIrV/NIV style), compassionate safeguarding notes,
 * and pressure-free small-group conversation prompts designed to pair seamlessly
 * with the 10-session Alpha Youth Series.
 *
 * Wave B unlocks playable 3D stages for Sessions 6–10 (completing all 10/10 sessions),
 * including the Alpha Youth Day double-chapter (Sessions 6–7), the Solo + 2–4P Co-Op
 * Armor stage (Session 8), compassionate sunset healing (Session 9), and the sky-lantern
 * outreach finale (Session 10).
 */

const TOTAL_ALPHA_SESSIONS = 10;
const PLAYABLE_WAVE_A_MAX = 5;
const PLAYABLE_SESSIONS_MAX = 10;

// v182 — Whitelisted Session 1 Big Question Sky-Pads (ZERO free-text input)
const ALPHA_SESSION1_BIG_QUESTIONS = Object.freeze([
    Object.freeze({
        key: 'why_am_i_here',
        label: 'Why am I really here?',
        shortLabel: 'Why Am I Here?',
        accent: '#F59E0B'
    }),
    Object.freeze({
        key: 'does_happiness_last',
        label: 'Why does happiness fade so fast?',
        shortLabel: 'Lasting Joy?',
        accent: '#38BDF8'
    }),
    Object.freeze({
        key: 'why_bad_things',
        label: 'Why do hard and unfair things happen?',
        shortLabel: 'Hard Times?',
        accent: '#F472B6'
    }),
    Object.freeze({
        key: 'how_to_stay_real',
        label: 'How do I stay real without wearing a mask?',
        shortLabel: 'Stay Real?',
        accent: '#A78BFA'
    }),
    Object.freeze({
        key: 'life_after_death',
        label: 'Is there more to life after this one?',
        shortLabel: 'Beyond Life?',
        accent: '#34D399'
    }),
    Object.freeze({
        key: 'does_god_care',
        label: 'If God is real, does He actually care about me?',
        shortLabel: 'Does God Care?',
        accent: '#FB923C'
    })
]);

const ALPHA_SESSION1_BIG_QUESTION_MAP = new Map(
    ALPHA_SESSION1_BIG_QUESTIONS.map((q) => [q.key, q])
);

const ALPHA_MINI_ISLAND_SESSIONS = Object.freeze([1, 2]);

const ALPHA_SESSION1_OBBY_TARGETS = Object.freeze({
    pre: Object.freeze({
        mode: 'pre',
        title: 'Welcome to the Conversation',
        subtitle: 'Spoiler-Free 4-Stage Mini-Island Warm-Up',
        goldTargetMs: 420000,
        silverTargetMs: 560000
    }),
    after: Object.freeze({
        mode: 'after',
        title: 'Life to the Full',
        subtitle: 'John 10:10 · 4-Stage Mini-Island Mastery',
        goldTargetMs: 450000,
        silverTargetMs: 600000
    })
});

const ALPHA_SESSION2_OBBY_TARGETS = Object.freeze({
    pre: Object.freeze({
        mode: 'pre',
        title: 'Who Is He?',
        subtitle: 'Spoiler-Free 4-Stage Mini-Island Warm-Up',
        goldTargetMs: 420000,
        silverTargetMs: 560000
    }),
    after: Object.freeze({
        mode: 'after',
        title: 'More Than a Man',
        subtitle: 'Romans 8:28 · 4-Stage Mini-Island Mastery',
        goldTargetMs: 450000,
        silverTargetMs: 600000
    })
});

const ALPHA_SESSION_TARGETS_BY_SESSION = Object.freeze({
    1: ALPHA_SESSION1_OBBY_TARGETS,
    2: ALPHA_SESSION2_OBBY_TARGETS
});

const ALPHA_SESSION1_OTHER_PRIVACY_NOTE = 'Private — never shown to other players. Shared anonymously with Alpha leaders to help prepare the session.';

// v183 — Alpha Youth Session 1 10-Gate Pre-Session & Post-Session Supplement Schemas
// 100% International English, copyright-safe original FOG metaphors grounded in Episode 1.
const ALPHA_SESSION1_GATES = Object.freeze({
    pre: Object.freeze([
        // Stage 1 · Morning Rush (North)
        Object.freeze({
            questionId: 'pre_q1',
            stageNum: 1,
            stageTitle: 'Morning Rush',
            kind: 'survey',
            allowOther: true,
            prompt: 'What is one big question that hits you late at night?',
            spark: 'Every meaningful conversation starts with an honest question — you are in the right place.',
            choices: Object.freeze([
                Object.freeze({ key: 'why_here', label: 'Why am I really here?' }),
                Object.freeze({ key: 'real_happiness', label: 'What actually brings lasting happiness?' }),
                Object.freeze({ key: 'hard_times', label: 'Why do hard and unfair things happen?' }),
                Object.freeze({ key: 'future_purpose', label: 'Will my future actually matter?' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 'pre_q2',
            stageNum: 1,
            stageTitle: 'Morning Rush',
            kind: 'survey',
            allowOther: true,
            prompt: 'Honest check-in: what is your real vibe walking into Alpha?',
            spark: 'Whether you feel excited, unsure, or just along for the hangout, you are genuinely welcome.',
            choices: Object.freeze([
                Object.freeze({ key: 'curious', label: 'Genuinely curious to explore' }),
                Object.freeze({ key: 'skeptical', label: 'A little skeptical, keeping an open mind' }),
                Object.freeze({ key: 'just_for_friends', label: 'Mostly here for friends and food' }),
                Object.freeze({ key: 'hoping_for_more', label: 'Hoping to find something deeper' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 2 · The Hype Tower (East)
        Object.freeze({
            questionId: 'pre_q3',
            stageNum: 2,
            stageTitle: 'The Hype Tower',
            kind: 'survey',
            allowOther: true,
            prompt: 'What makes you happiest right now?',
            spark: 'Good moments are real gifts — noticing what lights you up tells a lot about your heart.',
            choices: Object.freeze([
                Object.freeze({ key: 'friends_hangouts', label: 'Laughing and hanging out with friends' }),
                Object.freeze({ key: 'music_games', label: 'Music, gaming, sports, or creative hobbies' }),
                Object.freeze({ key: 'goals_wins', label: 'Crushing a goal or winning something big' }),
                Object.freeze({ key: 'online_scroll', label: 'Good vibes, clips, and hype online' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 'pre_q4',
            stageNum: 2,
            stageTitle: 'The Hype Tower',
            kind: 'survey',
            allowOther: true,
            prompt: 'Think of your last big rush or win — how long did that feeling really last?',
            spark: 'It is wild how fast even the loudest highs can fade once the moment passes.',
            choices: Object.freeze([
                Object.freeze({ key: 'few_minutes', label: 'Only a few minutes or hours' }),
                Object.freeze({ key: 'rest_of_day', label: 'Maybe the rest of the day' }),
                Object.freeze({ key: 'fades_fast', label: 'Faded fast once I was alone again' }),
                Object.freeze({ key: 'leaves_wanting_more', label: 'Left me immediately chasing the next thing' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 'pre_q5',
            stageNum: 2,
            stageTitle: 'The Hype Tower',
            kind: 'survey',
            allowOther: true,
            prompt: 'When you hit a low "valley moment", what is your usual first reaction?',
            spark: 'Everyone walks through valleys — you never have to pretend everything is fine here.',
            choices: Object.freeze([
                Object.freeze({ key: 'distract_myself', label: 'Scroll, binge, or distract myself' }),
                Object.freeze({ key: 'talk_to_friend', label: 'Reach out to a close friend or family member' }),
                Object.freeze({ key: 'bottle_it_up', label: 'Keep quiet and carry it by myself' }),
                Object.freeze({ key: 'push_harder', label: 'Work harder to prove myself' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 3 · Masks & 24 Hours (South)
        Object.freeze({
            questionId: 'pre_q6',
            stageNum: 3,
            stageTitle: 'Masks & 24 Hours',
            kind: 'survey',
            allowOther: true,
            prompt: 'If you had 24 hours with zero limits to do anything, what would you pick first?',
            spark: 'Our wildest 24-hour dreams reveal what we secretly hunger for most.',
            choices: Object.freeze([
                Object.freeze({ key: 'travel_world', label: 'Fly somewhere unforgettable with zero budget' }),
                Object.freeze({ key: 'wild_adventure', label: 'Try an epic bucket-list thrill or stunt' }),
                Object.freeze({ key: 'time_with_people', label: 'Spend every hour with the people I love' }),
                Object.freeze({ key: 'make_difference', label: 'Do something bold that helps others' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 'pre_q7',
            stageNum: 3,
            stageTitle: 'Masks & 24 Hours',
            kind: 'survey',
            allowOther: true,
            prompt: 'Do you think a "happy life" and a "full, meaningful life" are the same thing?',
            spark: 'Happiness reacts to what happens around us; fullness runs deeper than any single day.',
            choices: Object.freeze([
                Object.freeze({ key: 'totally_same', label: 'Pretty much the same thing' }),
                Object.freeze({ key: 'overlapping', label: 'They overlap, but not always' }),
                Object.freeze({ key: 'meaning_runs_deeper', label: 'A full life runs deeper than quick happiness' }),
                Object.freeze({ key: 'still_figuring_out', label: 'Honestly still figuring that out' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 'pre_q8',
            stageNum: 3,
            stageTitle: 'Masks & 24 Hours',
            kind: 'survey',
            allowOther: true,
            prompt: 'Where do you feel the most pressure to fit in or people-please?',
            spark: 'Wearing a mask to earn approval is exhausting — real space lets you breathe.',
            choices: Object.freeze([
                Object.freeze({ key: 'school_peers', label: 'At school or around friend groups' }),
                Object.freeze({ key: 'social_media', label: 'Online and on social media' }),
                Object.freeze({ key: 'family_expectations', label: 'Living up to expectations at home' }),
                Object.freeze({ key: 'own_standards', label: 'Pressure I put on myself' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 4 · The Open Table (West -> Center Finale)
        Object.freeze({
            questionId: 'pre_q9',
            stageNum: 4,
            stageTitle: 'The Open Table',
            kind: 'survey',
            allowOther: true,
            prompt: 'If God exists, what is the #1 question you would want to ask?',
            spark: 'Big questions are never rude here — bringing them to the table is the whole point.',
            choices: Object.freeze([
                Object.freeze({ key: 'why_suffering', label: 'Why is there so much pain and unfairness?' }),
                Object.freeze({ key: 'do_you_care', label: 'Do You actually notice and care about me?' }),
                Object.freeze({ key: 'what_is_purpose', label: 'What was I actually made for?' }),
                Object.freeze({ key: 'how_know_real', label: 'How can anyone know what is really true?' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 'pre_q10',
            stageNum: 4,
            stageTitle: 'The Open Table',
            kind: 'survey',
            allowOther: true,
            prompt: 'Pin one honest question or expectation you are bringing to your Alpha group:',
            spark: 'Your Table Card is saved privately for you — share as much or as little as you want.',
            choices: Object.freeze([
                Object.freeze({ key: 'safe_space_no_judgment', label: 'A chill space with zero judgment or pressure' }),
                Object.freeze({ key: 'real_answers', label: 'Honest, real conversations about tough questions' }),
                Object.freeze({ key: 'genuine_friends', label: 'Real friendships where I can be myself' }),
                Object.freeze({ key: 'just_listen_first', label: 'I mostly want to listen and take it in first' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        })
    ]),
    after: Object.freeze([
        // Stage 1 · Beyond the Hype (North)
        Object.freeze({
            questionId: 'after_m1',
            stageNum: 1,
            stageTitle: 'Beyond the Hype',
            kind: 'mastery',
            allowOther: false,
            prompt: 'Why did reaching 10M subscribers and world records still feel empty once the views dropped?',
            correctChoiceKey: 'external_hype_leaks',
            spark: 'Spotlight, records, and applause are fun, but they leak fast when you build your worth on them.',
            choices: Object.freeze([
                Object.freeze({ key: 'external_hype_leaks', label: 'External applause and views fade fast and cannot fill the deeper heart' }),
                Object.freeze({ key: 'needed_more_stunts', label: 'Because the stunts were not risky enough yet' }),
                Object.freeze({ key: 'algorithm_only', label: 'Only because social media algorithms changed' }),
                Object.freeze({ key: 'no_friends_celebrating', label: 'Because nobody watched the celebration video' })
            ])
        }),
        Object.freeze({
            questionId: 'after_e1',
            stageNum: 1,
            stageTitle: 'Beyond the Hype',
            kind: 'echo',
            allowOther: true,
            prompt: 'Which Episode 1 story or metaphor stuck with you the most?',
            spark: 'Holding onto the story that resonated helps you notice where life feels deepest this week.',
            choices: Object.freeze([
                Object.freeze({ key: 'trick_shot_bucket', label: 'The trick-shot host and chasing hype that fades' }),
                Object.freeze({ key: 'nyc_unmasked', label: 'The NYC teenager dropping the people-pleasing mask' }),
                Object.freeze({ key: 'bread_of_life', label: 'Jesus as the Bread of Life for deeper hunger' }),
                Object.freeze({ key: 'open_table', label: 'An open table where honest doubts are welcome' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 2 · The Leaking Bucket (East)
        Object.freeze({
            questionId: 'after_m2',
            stageNum: 2,
            stageTitle: 'The Leaking Bucket',
            kind: 'mastery',
            allowOther: false,
            prompt: 'When Jesus called himself the "Bread of Life" (John 6:35), what deeper hunger was he addressing?',
            correctChoiceKey: 'soul_hunger_meaning',
            spark: 'Jesus meets the deep hunger for meaning, belonging, and lasting life — not just quick thrills.',
            choices: Object.freeze([
                Object.freeze({ key: 'soul_hunger_meaning', label: 'Our deeper spiritual hunger for meaning, love, and lasting life' }),
                Object.freeze({ key: 'only_physical_meals', label: 'Only getting free physical snacks after a crowd event' }),
                Object.freeze({ key: 'strict_diet_rules', label: 'Following strict menu rules to earn points' }),
                Object.freeze({ key: 'fame_and_status', label: 'Becoming famous enough to impress everyone' })
            ])
        }),
        Object.freeze({
            questionId: 'after_m3',
            stageNum: 2,
            stageTitle: 'The Leaking Bucket',
            kind: 'mastery',
            allowOther: false,
            prompt: 'During tough "valley moments", what did the trick-shot host anchor his hope in?',
            correctChoiceKey: 'unconditional_worth',
            spark: 'An anchor rooted in God’s steady love holds firm even when numbers and circumstances dip.',
            choices: Object.freeze([
                Object.freeze({ key: 'unconditional_worth', label: 'A steady relationship with God that does not rise or fall with views' }),
                Object.freeze({ key: 'buying_new_gear', label: 'Buying newer gadgets until the mood lifted' }),
                Object.freeze({ key: 'ignoring_feelings', label: 'Pretending valleys never happen to successful people' }),
                Object.freeze({ key: 'chasing_viral_clips', label: 'Posting twice as many viral clips to feel better' })
            ])
        }),
        Object.freeze({
            questionId: 'after_e2',
            stageNum: 2,
            stageTitle: 'The Leaking Bucket',
            kind: 'echo',
            allowOther: true,
            prompt: 'What "leaking bucket" pursuit tempts you most when you want to feel enough?',
            spark: 'Naming what leaks is the first step toward finding something that truly holds.',
            choices: Object.freeze([
                Object.freeze({ key: 'likes_validation', label: 'Likes, compliments, and online validation' }),
                Object.freeze({ key: 'achievements', label: 'Grades, trophies, and constant performance' }),
                Object.freeze({ key: 'fitting_in', label: 'Blending in so nobody judges me' }),
                Object.freeze({ key: 'nonstop_entertainment', label: 'Nonstop scrolling, gaming, or distractions' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 3 · Unmasked & Known (South)
        Object.freeze({
            questionId: 'after_m4',
            stageNum: 3,
            stageTitle: 'Unmasked & Known',
            kind: 'mastery',
            allowOther: false,
            prompt: 'What broke the NYC teenager’s exhausting people-pleasing cycle?',
            correctChoiceKey: 'loved_and_liked',
            spark: 'Real freedom starts when you discover God does not just tolerate you — He loves and genuinely likes you.',
            choices: Object.freeze([
                Object.freeze({ key: 'loved_and_liked', label: 'Discovering that God truly loves her AND genuinely likes who she is' }),
                Object.freeze({ key: 'moving_away', label: 'Moving to a quieter town with fewer classmates' }),
                Object.freeze({ key: 'deleting_all_friends', label: 'Cutting off every friendship completely' }),
                Object.freeze({ key: 'becoming_perfect', label: 'Finally achieving a flawless image everyone praised' })
            ])
        }),
        Object.freeze({
            questionId: 'after_m5',
            stageNum: 3,
            stageTitle: 'Unmasked & Known',
            kind: 'mastery',
            allowOther: false,
            prompt: 'In John 14:6 ("I am the way and the truth and the life"), what did "Truth" mean beyond head knowledge?',
            correctChoiceKey: 'relational_truth',
            spark: 'Truth in John 14:6 is not a cold checklist — it is a living person you can actually know and trust.',
            choices: Object.freeze([
                Object.freeze({ key: 'relational_truth', label: 'Truth is a person — Jesus himself — whom you can know personally' }),
                Object.freeze({ key: 'winning_debates', label: 'Memorizing trivia facts to win online arguments' }),
                Object.freeze({ key: 'never_asking_questions', label: 'Stopping all doubts and never asking questions again' }),
                Object.freeze({ key: 'secret_password', label: 'A secret code reserved only for religious experts' })
            ])
        }),
        Object.freeze({
            questionId: 'after_e3',
            stageNum: 3,
            stageTitle: 'Unmasked & Known',
            kind: 'echo',
            allowOther: true,
            prompt: 'What is your honest reaction to the idea of being both loved and liked just as you are?',
            spark: 'There is zero rush — letting that truth sink in is a journey.',
            choices: Object.freeze([
                Object.freeze({ key: 'deeply_relieving', label: 'Honestly relieving — I am tired of performing' }),
                Object.freeze({ key: 'hard_to_believe', label: 'Sounds good, though it feels hard to believe' }),
                Object.freeze({ key: 'want_to_explore', label: 'Makes me curious to learn more about Jesus' }),
                Object.freeze({ key: 'still_processing', label: 'Still thinking it through at my own pace' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 4 · Welcome to the Table (West -> Center Finale)
        Object.freeze({
            questionId: 'after_m6',
            stageNum: 4,
            stageTitle: 'Welcome to the Table',
            kind: 'mastery_wordbank',
            allowOther: false,
            prompt: 'Tap the word that completes John 10:10: "I have come that they may have life, and have it to the _____."',
            correctChoiceKey: 'full',
            spark: 'John 10:10 — Jesus invites us out of empty survival and into life to the full!',
            choices: Object.freeze([
                Object.freeze({ key: 'full', label: 'full' }),
                Object.freeze({ key: 'limit', label: 'limit' }),
                Object.freeze({ key: 'edge', label: 'edge' }),
                Object.freeze({ key: 'crowd', label: 'crowd' }),
                Object.freeze({ key: 'surface', label: 'surface' }),
                Object.freeze({ key: 'stage', label: 'stage' }),
                Object.freeze({ key: 'hype', label: 'hype' }),
                Object.freeze({ key: 'top', label: 'top' })
            ])
        }),
        Object.freeze({
            questionId: 'after_e4',
            stageNum: 4,
            stageTitle: 'Welcome to the Table',
            kind: 'echo',
            allowOther: true,
            prompt: 'Heading into Session 2 ("Jesus Is...?"), what are you most curious about?',
            spark: 'Your Session 1 Table Card & Relic are ready — see you around the Fire Circle!',
            choices: Object.freeze([
                Object.freeze({ key: 'who_jesus_really_is', label: 'Who Jesus really was beyond stereotypes' }),
                Object.freeze({ key: 'historical_evidence', label: 'Historical evidence for Jesus and his story' }),
                Object.freeze({ key: 'why_jesus_matters', label: 'Why Jesus still matters to my everyday life' }),
                Object.freeze({ key: 'honest_doubts', label: 'Bringing my toughest doubts into Session 2' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        })
    ])
});

// v184 — Alpha Youth Session 2 ("Jesus Is...?") 10-Gate Pre-Session & Post-Session Supplement Schemas
// 100% International English, copyright-safe original FOG worlds & metaphors grounded in Episode 2.
const ALPHA_SESSION2_GATES = Object.freeze({
    pre: Object.freeze([
        // Stage 1 · Hall of Fame Plaza (North)
        Object.freeze({
            questionId: 's2_pre_q1',
            stageNum: 1,
            stageTitle: 'Hall of Fame Plaza',
            kind: 'survey',
            allowOther: true,
            prompt: 'If you became famous overnight, what would you most want to be known for?',
            spark: 'What we hope to be remembered for reveals what we deeply admire in a person.',
            choices: Object.freeze([
                Object.freeze({ key: 'kindness_impact', label: 'Helping people and leaving the world genuinely better' }),
                Object.freeze({ key: 'creative_talent', label: 'Music, art, sports, or creating something unforgettable' }),
                Object.freeze({ key: 'bold_courage', label: 'Standing up for truth and fairness when it counts' }),
                Object.freeze({ key: 'making_people_laugh', label: 'Bringing joy, laughter, and real friendship everywhere' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 's2_pre_q2',
            stageNum: 1,
            stageTitle: 'Hall of Fame Plaza',
            kind: 'survey',
            allowOther: true,
            prompt: 'Who do you think is the most influential person in history, and why?',
            spark: 'Influence outlasts trends when a life reshapes how millions of people see hope and humanity.',
            choices: Object.freeze([
                Object.freeze({ key: 'jesus_of_nazareth', label: 'Jesus — his story still shapes calendars, art, and lives' }),
                Object.freeze({ key: 'science_inventor', label: 'A scientist or inventor who changed everyday life' }),
                Object.freeze({ key: 'peace_leader', label: 'A courageous leader who fought for peace and justice' }),
                Object.freeze({ key: 'unsung_everyday', label: 'Honestly, everyday mentors and parents who shape us up close' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 2 · Fact-Check Harbor (East)
        Object.freeze({
            questionId: 's2_pre_q3',
            stageNum: 2,
            stageTitle: 'Fact-Check Harbor',
            kind: 'survey',
            allowOther: true,
            prompt: 'How do you usually tell real truth from fake news or hype online?',
            spark: 'Checking eyewitnesses and real sources is a smart instinct — faith welcomes honest investigation.',
            choices: Object.freeze([
                Object.freeze({ key: 'check_sources', label: 'Check primary sources and eyewitness accounts myself' }),
                Object.freeze({ key: 'ask_trusted_people', label: 'Ask friends, teachers, or mentors I genuinely trust' }),
                Object.freeze({ key: 'compare_angles', label: 'Compare multiple perspectives before deciding' }),
                Object.freeze({ key: 'hard_to_tell', label: 'Honestly, it feels harder than ever to know what is real' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 's2_pre_q4',
            stageNum: 2,
            stageTitle: 'Fact-Check Harbor',
            kind: 'survey',
            allowOther: true,
            prompt: 'Where does your current impression of Jesus mostly come from?',
            spark: 'Most of us start with secondhand impressions — taking a fresh look for yourself changes everything.',
            choices: Object.freeze([
                Object.freeze({ key: 'family_church', label: 'Growing up with family, school, or church' }),
                Object.freeze({ key: 'movies_memes', label: 'Movies, memes, social media, and pop culture' }),
                Object.freeze({ key: 'friends_stories', label: 'Friends or people I know who follow him' }),
                Object.freeze({ key: 'reading_exploring', label: 'Reading the Gospels or exploring questions on my own' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 3 · Pressure Court (South)
        Object.freeze({
            questionId: 's2_pre_q5',
            stageNum: 3,
            stageTitle: 'Pressure Court',
            kind: 'survey',
            allowOther: true,
            prompt: 'Where do you feel the biggest pressure to perform just to feel "enough"?',
            spark: 'Constantly playing for a scoreboard wears anyone down — you are worth more than your stats.',
            choices: Object.freeze([
                Object.freeze({ key: 'grades_future', label: 'Grades, exams, and proving I have a bright future' }),
                Object.freeze({ key: 'sports_talents', label: 'Sports, competitions, or always staying at the top' }),
                Object.freeze({ key: 'social_acceptance', label: 'Fitting in, looks, and keeping everyone happy' }),
                Object.freeze({ key: 'family_expectations', label: 'Not letting down the people who count on me' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 's2_pre_q6',
            stageNum: 3,
            stageTitle: 'Pressure Court',
            kind: 'survey',
            allowOther: true,
            prompt: 'Have you ever felt unseen in a crowd or worried your smaller struggles do not matter?',
            spark: 'Being truly noticed — even in the quiet details nobody else sees — is something every heart longs for.',
            choices: Object.freeze([
                Object.freeze({ key: 'often_unseen', label: 'Yes — it is easy to feel invisible even around lots of people' }),
                Object.freeze({ key: 'sometimes_small', label: 'Sometimes I downplay my stress because others have it worse' }),
                Object.freeze({ key: 'rarely_but_get_it', label: 'Not often, though I notice friends carrying quiet weight' }),
                Object.freeze({ key: 'prefer_blending_in', label: 'I usually prefer blending in so nobody asks too much' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 's2_pre_q7',
            stageNum: 3,
            stageTitle: 'Pressure Court',
            kind: 'survey',
            allowOther: true,
            prompt: 'Honestly, how hard is it to forgive someone who really hurt you?',
            spark: 'Real forgiveness is never cheap or fake — it takes extraordinary strength and grace.',
            choices: Object.freeze([
                Object.freeze({ key: 'very_hard', label: 'Really hard — especially if they never apologized' }),
                Object.freeze({ key: 'takes_long_time', label: 'Possible, though it takes a long time to rebuild trust' }),
                Object.freeze({ key: 'depends_on_hurt', label: 'Depends on how close they were and how deep the hurt went' }),
                Object.freeze({ key: 'try_to_let_go', label: 'I try to let go quickly so bitterness does not stick' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 4 · The Storm Boat Deck (West -> Center Turn-In)
        Object.freeze({
            questionId: 's2_pre_q8',
            stageNum: 4,
            stageTitle: 'The Storm Boat Deck',
            kind: 'survey',
            allowOther: true,
            prompt: 'What is the very first mental image that pops up when you hear the word "God"?',
            spark: 'Our picture of God shapes everything — and Session 2 invites us to compare that image with Jesus.',
            choices: Object.freeze([
                Object.freeze({ key: 'distant_judge', label: 'Someone strict or distant keeping score from far away' }),
                Object.freeze({ key: 'warm_friend', label: 'A loving, approachable Father and true friend' }),
                Object.freeze({ key: 'mysterious_force', label: 'A powerful mystery or creator beyond words' }),
                Object.freeze({ key: 'blank_question_mark', label: 'Mostly a big question mark — still exploring' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 's2_pre_q9',
            stageNum: 4,
            stageTitle: 'The Storm Boat Deck',
            kind: 'survey',
            allowOther: true,
            prompt: 'Right now, who do you honestly think Jesus was?',
            spark: 'There is zero pressure to give a textbook answer — honesty is always the best starting point.',
            choices: Object.freeze([
                Object.freeze({ key: 'good_teacher', label: 'An inspiring moral teacher or revolutionary leader' }),
                Object.freeze({ key: 'son_of_god', label: 'God himself who stepped into human history' }),
                Object.freeze({ key: 'historical_mystery', label: 'A real historical person, though I am unsure about the rest' }),
                Object.freeze({ key: 'still_deciding', label: 'Honestly not sure yet — I want to look closer' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        Object.freeze({
            questionId: 's2_pre_q10',
            stageNum: 4,
            stageTitle: 'The Storm Boat Deck',
            kind: 'survey',
            allowOther: true,
            prompt: 'Pin one honest question about Jesus to your private Session 2 Table Card:',
            spark: 'Your Session 2 Table Card is saved privately for you — bring any question to the Fire Circle!',
            choices: Object.freeze([
                Object.freeze({ key: 'did_he_really_rise', label: 'Is there real evidence that he actually rose from the dead?' }),
                Object.freeze({ key: 'why_claim_god', label: 'Did Jesus really claim to be God, or was that added later?' }),
                Object.freeze({ key: 'does_he_understand_me', label: 'Does Jesus actually understand what my generation faces?' }),
                Object.freeze({ key: 'how_know_him_today', label: 'How could someone know Jesus personally today?' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        })
    ]),
    after: Object.freeze([
        // Stage 1 · Historical Archives (North)
        Object.freeze({
            questionId: 's2_after_m1',
            stageNum: 1,
            stageTitle: 'Historical Archives',
            kind: 'mastery',
            allowOther: false,
            prompt: 'Beyond splitting history into BC and AD, what is the strongest historical evidence for Jesus’ life?',
            correctChoiceKey: 'eyewitness_accounts',
            spark: 'Multiple eyewitness accounts written by people who lived and walked with Jesus — plus outside historians — anchor his story in real history.',
            choices: Object.freeze([
                Object.freeze({ key: 'eyewitness_accounts', label: 'Eyewitness accounts written by people who actually lived and walked with him' }),
                Object.freeze({ key: 'ancient_viral_posters', label: 'Roman billboards carved only centuries later' }),
                Object.freeze({ key: 'modern_movies_only', label: 'Popular modern documentaries and TV dramas' }),
                Object.freeze({ key: 'calendar_tradition_alone', label: 'Only holiday calendar traditions with no written records' })
            ])
        }),
        Object.freeze({
            questionId: 's2_after_m2',
            stageNum: 1,
            stageTitle: 'Historical Archives',
            kind: 'mastery',
            allowOther: false,
            prompt: 'What do Jesus stopping for the woman who touched his cloak and feeding the 5,000 reveal about his character?',
            correctChoiceKey: 'sees_overlooked_cares',
            spark: 'Jesus never rushes past the invisible — he sees the overlooked and cares deeply for both big and small needs.',
            choices: Object.freeze([
                Object.freeze({ key: 'sees_overlooked_cares', label: 'He notices the overlooked and cares deeply for both big and small needs' }),
                Object.freeze({ key: 'only_helped_vip', label: 'He only made time for powerful and well-known leaders' }),
                Object.freeze({ key: 'avoided_crowds', label: 'He ignored practical everyday hunger to focus only on speeches' }),
                Object.freeze({ key: 'required_payment', label: 'He expected crowds to earn his attention first' })
            ])
        }),
        Object.freeze({
            questionId: 's2_after_e1',
            stageNum: 1,
            stageTitle: 'Historical Archives',
            kind: 'echo',
            allowOther: true,
            prompt: 'Which character moment of Jesus from Session 2 stood out to you the most?',
            spark: 'Seeing how Jesus treats real people in the Gospels makes him come alive off the page.',
            choices: Object.freeze([
                Object.freeze({ key: 'woman_touching_cloak', label: 'Stopping in a huge crowd for the woman who touched his cloak' }),
                Object.freeze({ key: 'feeding_five_thousand', label: 'Caring about everyday hunger by feeding the 5,000' }),
                Object.freeze({ key: 'forgiving_enemies', label: 'His radical call to forgive and love even enemies' }),
                Object.freeze({ key: 'calming_the_storm', label: 'Speaking peace directly into a terrifying storm on the lake' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 2 · Unconditional Court (East)
        Object.freeze({
            questionId: 's2_after_m3',
            stageNum: 2,
            stageTitle: 'Unconditional Court',
            kind: 'mastery',
            allowOther: false,
            prompt: 'What contrast did Jeremy Lin highlight between worldly love and Jesus’ love?',
            correctChoiceKey: 'unconditional_not_performance',
            spark: 'Crowds cheer when you score and turn away when you miss — Jesus loves you unconditionally whether you succeed or fail today.',
            choices: Object.freeze([
                Object.freeze({ key: 'unconditional_not_performance', label: 'Worldly love depends on performance, while Jesus loves you unconditionally whether you succeed or fail' }),
                Object.freeze({ key: 'train_harder_for_love', label: 'You earn God’s favor by winning every game and never making mistakes' }),
                Object.freeze({ key: 'quit_all_goals', label: 'Sports and personal goals do not matter at all' }),
                Object.freeze({ key: 'hide_failures', label: 'Hiding your losses keeps everyone supportive' })
            ])
        }),
        Object.freeze({
            questionId: 's2_after_e2',
            stageNum: 2,
            stageTitle: 'Unconditional Court',
            kind: 'echo',
            allowOther: true,
            prompt: 'What pressure would lift first if you truly knew you did not have to perform to earn love?',
            spark: 'Letting go of the performance scoreboard opens space to breathe and actually enjoy life.',
            choices: Object.freeze([
                Object.freeze({ key: 'fear_of_failing', label: 'The constant fear of failing or disappointing people' }),
                Object.freeze({ key: 'comparing_scores', label: 'Comparing my grades, looks, or talent against everyone else' }),
                Object.freeze({ key: 'pretending_strong', label: 'Pretending I always have it together when I am exhausted' }),
                Object.freeze({ key: 'chasing_applause', label: 'Needing likes and applause just to feel okay about myself' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 3 · Storm of Galilee (South)
        Object.freeze({
            questionId: 's2_after_m4',
            stageNum: 3,
            stageTitle: 'Storm of Galilee',
            kind: 'mastery',
            allowOther: false,
            prompt: 'After Jesus claimed "I and the Father are one" and calmed the storm, what three options does the Trilemma leave?',
            correctChoiceKey: 'liar_delusional_or_god',
            spark: 'Because Jesus made bold claims to be equal with God, he does not leave us the option of calling him just a good teacher — he is either a liar, delusional, or truly God.',
            choices: Object.freeze([
                Object.freeze({ key: 'liar_delusional_or_god', label: 'Liar, Delusional, or truly God' }),
                Object.freeze({ key: 'teacher_poet_philosopher', label: 'Merely a nice teacher, poet, or philosopher' }),
                Object.freeze({ key: 'myth_rumor_fiction', label: 'A modern rumor with no historical claims' }),
                Object.freeze({ key: 'politician_king_soldier', label: 'A military general, senator, or merchant' })
            ])
        }),
        Object.freeze({
            questionId: 's2_after_m5',
            stageNum: 3,
            stageTitle: 'Storm of Galilee',
            kind: 'mastery',
            allowOther: false,
            prompt: 'Why is it so unlikely that the disciples stole Jesus’ body and fabricated the resurrection?',
            correctChoiceKey: 'nobody_dies_for_invented_lie',
            spark: 'The earliest followers were beaten, imprisoned, and killed for insisting they saw him alive — nobody endures suffering and death for a hoax they invented themselves.',
            choices: Object.freeze([
                Object.freeze({ key: 'nobody_dies_for_invented_lie', label: 'They were beaten, imprisoned, and killed for their testimony — nobody dies for a lie they invented' }),
                Object.freeze({ key: 'got_rich_famous', label: 'Because they immediately became wealthy Roman governors' }),
                Object.freeze({ key: 'forgot_tomb_location', label: 'Because nobody in Jerusalem knew where the tomb was' }),
                Object.freeze({ key: 'wrote_fiction_novel', label: 'Because they openly called it a fictional story from day one' })
            ])
        }),
        Object.freeze({
            questionId: 's2_after_e3',
            stageNum: 3,
            stageTitle: 'Storm of Galilee',
            kind: 'echo',
            allowOther: true,
            prompt: 'Which part of the evidence or the empty tomb surprises or challenges you the most?',
            spark: 'Wrestling honestly with the evidence is how real conviction grows — zero rush.',
            choices: Object.freeze([
                Object.freeze({ key: 'disciples_transformation', label: 'How terrified friends turned bold enough to face prison and death' }),
                Object.freeze({ key: 'trilemma_claims', label: 'The Trilemma — Jesus claiming to be much more than a good teacher' }),
                Object.freeze({ key: 'eyewitness_history', label: 'How early and grounded the historical eyewitness accounts are' }),
                Object.freeze({ key: 'still_have_questions', label: 'It intrigues me, though I still have honest questions to unpack' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        }),
        // Stage 4 · True Friend Cove (West -> Center Finale)
        Object.freeze({
            questionId: 's2_after_m6',
            stageNum: 4,
            stageTitle: 'True Friend Cove',
            kind: 'mastery_wordbank',
            allowOther: false,
            prompt: 'Tap the word that completes Romans 8:28: "God works for the _____ of those who love him."',
            correctChoiceKey: 'good',
            spark: 'Romans 8:28 — Even through storms and setbacks, God faithfully works for the GOOD of those who love him!',
            choices: Object.freeze([
                Object.freeze({ key: 'good', label: 'GOOD' }),
                Object.freeze({ key: 'fame', label: 'FAME' }),
                Object.freeze({ key: 'score', label: 'SCORE' }),
                Object.freeze({ key: 'crowd', label: 'CROWD' }),
                Object.freeze({ key: 'rules', label: 'RULES' }),
                Object.freeze({ key: 'stage', label: 'STAGE' }),
                Object.freeze({ key: 'trend', label: 'TREND' }),
                Object.freeze({ key: 'luck', label: 'LUCK' })
            ])
        }),
        Object.freeze({
            questionId: 's2_after_e4',
            stageNum: 4,
            stageTitle: 'True Friend Cove',
            kind: 'echo',
            allowOther: true,
            prompt: 'After Kenya’s story of shifting from picturing an angry judge to meeting a true friend, how has your view of Jesus shifted — or what question do you carry into Session 3?',
            spark: 'Your Session 2 Table Card & Still-Waters Boat Relic are ready — see you around the Fire Circle!',
            choices: Object.freeze([
                Object.freeze({ key: 'closer_true_friend', label: 'Jesus feels much more like a compassionate, approachable true friend' }),
                Object.freeze({ key: 'curious_about_cross', label: 'I want to explore why he died and what real love looks like in Session 3' }),
                Object.freeze({ key: 'rethinking_old_image', label: 'Rethinking the strict or distant image of God I grew up with' }),
                Object.freeze({ key: 'taking_it_slow', label: 'Still processing at my own pace with an open mind' }),
                Object.freeze({ key: 'other', label: 'Other (My Own Answer)' })
            ])
        })
    ])
});

const ALPHA_SESSION_GATES_BY_SESSION = Object.freeze({
    1: ALPHA_SESSION1_GATES,
    2: ALPHA_SESSION2_GATES
});

const ALPHA_SESSION_GATE_LOOKUPS = Object.freeze({
    1: Object.freeze({
        pre: new Map(ALPHA_SESSION1_GATES.pre.map((g) => [g.questionId, g])),
        after: new Map(ALPHA_SESSION1_GATES.after.map((g) => [g.questionId, g]))
    }),
    2: Object.freeze({
        pre: new Map(ALPHA_SESSION2_GATES.pre.map((g) => [g.questionId, g])),
        after: new Map(ALPHA_SESSION2_GATES.after.map((g) => [g.questionId, g]))
    })
});

function isAlphaMiniIslandSession(sessionNumber) {
    const num = Number(sessionNumber);
    return Number.isInteger(num) && ALPHA_MINI_ISLAND_SESSIONS.includes(num);
}

function getAlphaSessionGates(sessionNumber) {
    const num = Number(sessionNumber);
    return ALPHA_SESSION_GATES_BY_SESSION[num] || null;
}

function getAlphaSessionTargets(sessionNumber) {
    const num = Number(sessionNumber);
    return ALPHA_SESSION_TARGETS_BY_SESSION[num] || null;
}

function getAlphaSessionGate(sessionNumber, mode, questionId) {
    const num = Number(sessionNumber);
    const lookup = ALPHA_SESSION_GATE_LOOKUPS[num];
    const cleanMode = mode === 'after' ? 'after' : (mode === 'pre' ? 'pre' : '');
    if (!lookup || !cleanMode || typeof questionId !== 'string') return null;
    return lookup[cleanMode].get(questionId.trim()) || null;
}

function validateAlphaSessionResponse(sessionNumber, mode, questionId, selectedChoiceKey, customAnswerText) {
    if (!isAlphaMiniIslandSession(sessionNumber)) {
        return { ok: false, code: 'OBBY_SESSION_NOT_FOUND', error: `Unsupported Mini-Island session "${sessionNumber}".` };
    }
    const cleanMode = mode === 'after' ? 'after' : (mode === 'pre' ? 'pre' : '');
    if (!cleanMode) {
        return { ok: false, code: 'INVALID_MODE', error: 'mode must be "pre" or "after".' };
    }
    const qid = typeof questionId === 'string' ? questionId.trim() : '';
    const gate = getAlphaSessionGate(sessionNumber, cleanMode, qid);
    if (!gate) {
        return { ok: false, code: 'INVALID_QUESTION_ID', error: `Unknown questionId "${qid}" for session ${sessionNumber} mode "${cleanMode}".` };
    }
    const choiceKey = typeof selectedChoiceKey === 'string' ? selectedChoiceKey.trim() : '';
    const validChoice = gate.choices.find((c) => c.key === choiceKey);
    if (!validChoice) {
        return { ok: false, code: 'INVALID_CHOICE_KEY', error: `Unknown choice "${choiceKey}" for question "${qid}".` };
    }
    if (choiceKey === 'other' && !gate.allowOther) {
        return { ok: false, code: 'OTHER_NOT_ALLOWED', error: `Custom "Other" answer is not allowed on gate "${qid}".` };
    }
    let cleanCustom = null;
    if (choiceKey === 'other' && customAnswerText !== undefined && customAnswerText !== null) {
        const sanitized = String(customAnswerText)
            .replace(/[<>]/g, '')
            .replace(/[\u0000-\u001F\u007F]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 240);
        cleanCustom = sanitized || null;
    }
    return {
        ok: true,
        sessionNumber: Number(sessionNumber),
        mode: cleanMode,
        questionId: gate.questionId,
        selectedChoiceKey: validChoice.key,
        customAnswerText: cleanCustom
    };
}

function getAlphaSession1Gate(mode, questionId) {
    return getAlphaSessionGate(1, mode, questionId);
}

function validateAlphaSession1Response(mode, questionId, selectedChoiceKey, customAnswerText) {
    return validateAlphaSessionResponse(1, mode, questionId, selectedChoiceKey, customAnswerText);
}

function getAlphaSession1BigQuestion(key) {
    if (typeof key !== 'string' || !key.trim()) return null;
    return ALPHA_SESSION1_BIG_QUESTION_MAP.get(key.trim()) || null;
}

const ALPHA_YOUTH_CHAPTERS = Object.freeze([
    Object.freeze({
        sessionNumber: 1,
        weekLabel: 'Week 1',
        playable: true,
        comingInWaveB: false,
        miniIslandHub: true,
        obbyModes: Object.freeze(['pre', 'after']),
        obbyTitles: Object.freeze({
            pre: 'Welcome to the Conversation',
            after: 'Life to the Full'
        }),
        title: 'Welcome to the Conversation',
        sessionTag: 'Launch Party',
        subtitle: 'Mini-Island Survey-Campaign & Life to the Full',
        relicKey: 'welcome_lantern_table',
        relicName: 'Welcome Lantern Table',
        keyVerseRef: 'John 10:10',
        keyVerseText: 'I have come so they may have life. I want them to have it in the fullest possible way.',
        beforePrompt: 'If every thrill, view, or bucket-list rush eventually leaks out, what are you still hoping will truly last?',
        afterPrompt: 'Which Stage 1–4 conversation gate or story from "Life to the Full" sparked the most curiosity for you?',
        discussionSparks: Object.freeze([
            'In Pre-Session Stages 1–4, why do hype, likes, and wearing a mask to fit in feel exciting at first yet drain so fast?',
            'Looking at your private Session 1 Table Card, what honest question or expectation feels biggest on your mind today?',
            'In "Life to the Full", how does being loved and liked at the Welcome Table differ from performing for approval?'
        ]),
        facilitatorBridge: 'Bridge Saturday’s Fire Circle directly from Session 1’s Stage 1–4 Mini-Island Pre-Session & Post-Session campaigns (featuring The Leaking Bucket & Life to the Full): review your anonymous Leader Prep Insights before the table opens, invite youth to glance at their private Session 1 Table Card if they wish, and remind everyone: nothing is off-limits, and you don’t have to say anything at all.',
        keepInMindNote: 'Nothing is off-limits, and you don’t have to say anything at all. Bring your honest questions and curiosity at your own pace.',
        stageConfig: Object.freeze({
            skyTop: '#1E1B4B',
            skyMid: '#EA580C',
            skyBottom: '#FDE68A',
            fogColor: '#3B2340',
            fogDensity: 0.015,
            mechanicType: 'lantern_island',
            actionLabel: 'Light',
            objectiveCount: 5,
            objectiveVerb: 'Light Big Question Lanterns',
            objectiveLabels: Object.freeze([
                'Happiness',
                'Bucket List',
                'Purpose',
                'Dreams',
                'Truth'
            ]),
            objectivePrompts: Object.freeze([
                'Happiness: What everyday moments bring you genuine joy that lasts?',
                'Bucket List: If you had 24 hours with zero limits, what would you do first?',
                'Purpose: What kind of difference do you hope your life makes for others?',
                'Dreams: What bold dream would you chase if fear were not in the way?',
                'Truth: Where do you usually look when trying to figure out what is really true?'
            ]),
            spriteCoord: Object.freeze({ x: 11.4, y: 1.15, z: -9.6 })
        })
    }),
    Object.freeze({
        sessionNumber: 2,
        weekLabel: 'Week 2',
        playable: true,
        comingInWaveB: false,
        miniIslandHub: true,
        obbyModes: Object.freeze(['pre', 'after']),
        obbyTitles: Object.freeze({
            pre: 'Who Is He?',
            after: 'More Than a Man'
        }),
        title: 'Jesus Is...?',
        sessionTag: 'Exploring the Story',
        subtitle: 'Mini-Island Survey-Campaign · Who Is He? & More Than a Man',
        relicKey: 'still_waters_boat',
        relicName: 'Still-Waters Boat',
        keyVerseRef: 'Mark 4:39–41 · Romans 8:28',
        keyVerseText: 'He got up and ordered the wind to stop. He said to the waves, "Quiet! Be still!" Then the wind died down, and it was completely calm.',
        beforePrompt: 'When you hear the name Jesus—from history, culture, or people you know—what single word or image comes to mind first?',
        afterPrompt: 'Out of Session 2’s four stages (Historical Archives, Unconditional Court, Storm of Galilee, True Friend Cove), which part of Jesus’ story surprises or moves you most?',
        discussionSparks: Object.freeze([
            'Why do you think people across so many centuries and cultures are still talking about Jesus?',
            'How does Jesus’ unconditional love compare to the performance pressure we feel every day?',
            'Which question from your private Session 2 Table Card would you most like to look into with the group?'
        ]),
        facilitatorBridge: 'Bridge Saturday’s Fire Circle directly from Session 2’s Stage 1–4 Mini-Island campaigns ("Who Is He?" Pre-Session warm-up & "More Than a Man" Post-Session mastery): review your anonymous Leader Prep Insights before the table opens, invite youth to glance at their private Session 2 Table Card if they wish, and keep the space completely pressure-free.',
        keepInMindNote: 'Exploring who Jesus is takes time and honesty. Tough questions and differing perspectives make the conversation richer.',
        stageConfig: Object.freeze({
            skyTop: '#0B132B',
            skyMid: '#1C2541',
            skyBottom: '#3A506B',
            fogColor: '#13203A',
            fogDensity: 0.017,
            mechanicType: 'storm_boat',
            actionLabel: 'Be Still',
            objectiveCount: 4,
            objectiveVerb: 'Calm Waves & Reach Story Beacons',
            objectiveLabels: Object.freeze([
                'History',
                'Goodness',
                'Teaching',
                'Resurrection'
            ]),
            objectivePrompts: Object.freeze([
                'History: Historians from inside and outside the Bible agree Jesus lived in first-century Galilee.',
                'Goodness: Even critics noticed his compassion for outsiders, the hurting, and the overlooked.',
                'Teaching: Love your neighbor, forgive deeply, and build your life on solid rock.',
                'Resurrection: His earliest friends claimed the tomb was empty—changing history forever.'
            ]),
            spriteCoord: Object.freeze({ x: -13.2, y: 1.25, z: -12.4 })
        })
    }),
    Object.freeze({
        sessionNumber: 3,
        weekLabel: 'Week 3',
        playable: true,
        comingInWaveB: false,
        title: 'What Does Real Love Look Like?',
        sessionTag: 'Grace & Welcome',
        subtitle: 'The Road Home',
        relicKey: 'bridge_of_grace',
        relicName: 'Bridge of Grace',
        keyVerseRef: 'Luke 15:20 · Romans 5:8',
        keyVerseText: 'While he was still a long way off, his father saw him and was filled with love for him. He ran to his son, threw his arms around him, and welcomed him home.',
        beforePrompt: 'Think of a time someone showed you unexpected kindness or forgave you when you did not expect it. What made that love feel real?',
        afterPrompt: 'How does the picture of a parent running out to meet someone halfway change how you think about forgiveness and real love?',
        discussionSparks: Object.freeze([
            'What separates real, selfless love from the kind of love that keeps score?',
            'Why can accepting grace or forgiveness sometimes feel harder than earning approval?',
            'What part of the Road Home story felt most relatable to everyday life?'
        ]),
        facilitatorBridge: 'Connect the glowing Bridge of Grace in the game to the idea that love takes the first step toward us across the distance.',
        keepInMindNote: 'No pressure at all to respond, pray, or decide anything today. You are completely welcome to simply listen, reflect at your own pace, and share only what you want to share.',
        stageConfig: Object.freeze({
            skyTop: '#1E1B3A',
            skyMid: '#7C2D12',
            skyBottom: '#FDBA74',
            fogColor: '#2B1D36',
            fogDensity: 0.0155,
            mechanicType: 'grace_bridge',
            actionLabel: 'Shine',
            objectiveCount: 4,
            objectiveVerb: 'Build the Bridge of Grace & Reach the Lighthouse',
            objectiveLabels: Object.freeze([
                'First Span',
                'Second Span',
                'Third Span',
                'Father’s Lighthouse'
            ]),
            objectivePrompts: Object.freeze([
                'First Span: Real love notices you even when you feel far from home.',
                'Second Span: Grace builds a bridge where distance and regret once stood.',
                'Third Span: Forgiveness is a gift offered freely, never a debt you have to earn.',
                'Welcome Home: The lighthouse stays lit—you are seen, valued, and welcomed with open arms.'
            ]),
            spriteCoord: Object.freeze({ x: -11.0, y: 1.15, z: 7.2 })
        })
    }),
    Object.freeze({
        sessionNumber: 4,
        weekLabel: 'Week 4',
        playable: true,
        comingInWaveB: false,
        title: 'Why Would I Want a Relationship With God?',
        sessionTag: 'Friendship & Belonging',
        subtitle: 'Called Friends',
        relicKey: 'friendship_hearth',
        relicName: 'Friendship Hearth',
        keyVerseRef: 'John 15:15 · 2 Corinthians 5:17',
        keyVerseText: 'I have called you friends, for everything that I learned from my Father I have made known to you.',
        beforePrompt: 'What qualities turn a casual acquaintance into a true friend you can completely be yourself around?',
        afterPrompt: 'If faith is less about strict rules and more about genuine friendship with God, how does that shift your perspective?',
        discussionSparks: Object.freeze([
            'What makes a friendship feel life-giving rather than draining or one-sided?',
            'When life feels muted or grey, what helps bring color, hope, and meaning back?',
            'What questions do you still have about what trusting God looks like in real life?'
        ]),
        facilitatorBridge: 'Ask the group what it was like watching the grey valley turn into color beacon by beacon, and what brings real color to their week.',
        keepInMindNote: 'Trust and friendship always grow freely—never forced. Feel free to be completely honest about doubts, hopes, or mixed feelings.',
        stageConfig: Object.freeze({
            skyTop: '#334155',
            skyMid: '#64748B',
            skyBottom: '#CBD5E1',
            fogColor: '#475569',
            fogDensity: 0.016,
            mechanicType: 'color_valley',
            actionLabel: 'Bloom',
            objectiveCount: 5,
            objectiveVerb: 'Awaken Friendship Beacons & Restore Color',
            objectiveLabels: Object.freeze([
                'Honesty',
                'Trust',
                'Forgiveness',
                'Presence',
                'New Life'
            ]),
            objectivePrompts: Object.freeze([
                'Honesty: Real friendship starts when you can drop every mask and be yourself.',
                'Trust: Step by step, trust grows through presence—not perfection.',
                'Forgiveness: Grace clears away yesterday’s weight so today can breathe.',
                'Presence: You were never meant to walk through the valley alone.',
                'New Life: Friendship with God brings fresh warmth, purpose, and color.'
            ]),
            spriteCoord: Object.freeze({ x: 12.2, y: 1.15, z: 6.8 })
        })
    }),
    Object.freeze({
        sessionNumber: 5,
        weekLabel: 'Week 5',
        playable: true,
        comingInWaveB: false,
        title: 'What Does a Relationship With God Look Like?',
        sessionTag: 'Everyday Rhythms',
        subtitle: 'Three Rhythms',
        relicKey: 'dawn_chime_arch',
        relicName: 'Dawn Chime Arch',
        keyVerseRef: 'Matthew 7:7 · 2 Timothy 3:16',
        keyVerseText: 'Ask, and it will be given to you. Search, and you will find. Knock, and the door will be opened to you.',
        beforePrompt: 'How do you stay close to the people who matter most to you when life gets busy?',
        afterPrompt: 'Out of the three rhythms—Talk (Prayer), Discover (Scripture), and Express (Worship)—which one feels most natural to try this week, and which feels newest?',
        discussionSparks: Object.freeze([
            'Why do you think prayer can sometimes feel awkward at first, and what makes it feel more natural?',
            'If you opened the Bible for five minutes a day, where would you even want to start?',
            'Beyond music, what are creative everyday ways people express gratitude and wonder?'
        ]),
        facilitatorBridge: 'Invite each person to share which of the three sunrise shrines—Talk, Discover, or Express—resonated most with them.',
        keepInMindNote: 'Small, honest steps beat perfection every time. Nobody expects you to have all the rhythms figured out—start right where you are.',
        stageConfig: Object.freeze({
            skyTop: '#1E1B4B',
            skyMid: '#9A3412',
            skyBottom: '#FDE68A',
            fogColor: '#2E1F3A',
            fogDensity: 0.014,
            mechanicType: 'three_rhythms',
            actionLabel: 'Awaken',
            objectiveCount: 3,
            objectiveVerb: 'Awaken the Three Sanctuary Shrines',
            objectiveLabels: Object.freeze([
                'Talk · Prayer Chimes',
                'Discover · Scripture Scrolls',
                'Express · Worship Lanterns'
            ]),
            objectivePrompts: Object.freeze([
                'Talk (Prayer): Honest, unscripted conversation with a God who loves to listen.',
                'Discover (Scripture): Ancient words that still bring clarity, courage, and wisdom today.',
                'Express (Worship): Lifting gratitude, music, and everyday life as a joyful thank-you.'
            ]),
            spriteCoord: Object.freeze({ x: -10.8, y: 1.2, z: -8.6 })
        })
    }),
    Object.freeze({
        sessionNumber: 6,
        weekLabel: 'Alpha Youth Day · Week 5',
        playable: true,
        comingInWaveB: false,
        title: 'Who Is the Holy Spirit?',
        sessionTag: 'Alpha Youth Day · Part 1',
        subtitle: 'Winds of the 9 Fruits',
        relicKey: 'wind_sail_spire',
        relicName: 'Wind-Sail Spire',
        keyVerseRef: 'Acts 2:1–4 · Galatians 5:22–23',
        keyVerseText: 'Suddenly a sound like a rushing wind filled the house... The fruit the Holy Spirit produces is love, joy, peace, patience, kindness, goodness, faithfulness, gentleness, and self-control.',
        beforePrompt: 'When you hear the phrase "Holy Spirit"—wind, mystery, peace, or mostly question marks—what comes to mind first?',
        afterPrompt: 'Out of the 9 Fruit of the Spirit (Love, Joy, Peace, Patience, Kindness, Goodness, Faithfulness, Gentleness, Self-Control), which fruit do you think our world needs most right now?',
        discussionSparks: Object.freeze([
            'Like a golden wind filling sails, you cannot see the Spirit directly, yet you see the difference—where have you noticed unexpected peace or courage?',
            'Which of the 9 Fruit of the Spirit orbs stood out most to you while gliding through the valley, and why?',
            'What honest questions come up for you when people talk about the Holy Spirit as a personal Helper and Friend?'
        ]),
        facilitatorBridge: 'Ask everyone which of the 9 Fruit of the Spirit orbs they tapped as what our world needs most right now after riding the golden wind currents.',
        keepInMindNote: 'Exploring who the Holy Spirit is can feel brand new or mysterious—and that is completely okay. Bring your curiosity and honest questions with zero pressure.',
        stageConfig: Object.freeze({
            skyTop: '#0F172A',
            skyMid: '#0284C7',
            skyBottom: '#FEF3C7',
            fogColor: '#1E3A5F',
            fogDensity: 0.0135,
            mechanicType: 'winds_of_fruits',
            actionLabel: 'Catch Wind',
            objectiveCount: 9,
            objectiveVerb: 'Ride Golden Wind Currents & Gather 9 Fruit Orbs',
            objectiveLabels: Object.freeze([
                'Love',
                'Joy',
                'Peace',
                'Patience',
                'Kindness',
                'Goodness',
                'Faithfulness',
                'Gentleness',
                'Self-Control'
            ]),
            objectivePrompts: Object.freeze([
                'Love: Choosing the good of others freely—even when it is not easy.',
                'Joy: A deep gladness that holds steady even when circumstances shift.',
                'Peace: Calm wholeness in the middle of a noisy, hurried world.',
                'Patience: Steady grace for others and for yourself while growth takes time.',
                'Kindness: Small, unexpected acts of warmth that brighten someone’s day.',
                'Goodness: Integrity and generosity that show up when nobody is watching.',
                'Faithfulness: Showing up loyally for the people and promises that matter.',
                'Gentleness: Real strength wrapped in tenderness, humility, and care.',
                'Self-Control: Choosing what gives life over whatever pulls you off course.'
            ]),
            spriteCoord: Object.freeze({ x: 12.6, y: 1.4, z: -11.4 })
        })
    }),
    Object.freeze({
        sessionNumber: 7,
        weekLabel: 'Alpha Youth Day · Week 5',
        playable: true,
        comingInWaveB: false,
        title: 'How Can I Be Filled With the Holy Spirit?',
        sessionTag: 'Alpha Youth Day · Part 2',
        subtitle: 'Ask, Search, Knock',
        relicKey: 'overflowing_spring',
        relicName: 'Overflowing Spring',
        keyVerseRef: 'Matthew 7:7–8 · Romans 5:5',
        keyVerseText: 'Ask, and it will be given to you. Search, and you will find. Knock, and the door will be opened to you. God’s love has been poured out into our hearts through the Holy Spirit.',
        beforePrompt: 'When you feel like you are running on empty, what barriers—like fear, doubt, or distraction—make it hardest to pause and feel refreshed?',
        afterPrompt: 'What stood out to you about clearing away fear, doubt, and distraction to welcome God’s Spirit in a calm, respectful, and personal way?',
        discussionSparks: Object.freeze([
            'Between Fear, Doubt, and Distraction, which misty barrier feels loudest in everyday life right now?',
            'Why do you think different people experience God’s presence in quiet, personal, and unique ways?',
            'What helps prayer feel genuinely safe, unpressured, and honest for you?'
        ]),
        facilitatorBridge: 'Invite the group to share which of the three misty waterfall barriers—Fear, Doubt, or Distraction—felt most relatable, and remind everyone there is zero pressure to pray out loud.',
        keepInMindNote: 'Zero pressure, always: you never have to feel a specific emotion or pray out loud. Anyone is welcome to simply pray "Come, Holy Spirit" anytime, anywhere—at your own pace.',
        stageConfig: Object.freeze({
            skyTop: '#1E3A8A',
            skyMid: '#D97706',
            skyBottom: '#FEF3C7',
            fogColor: '#2B2440',
            fogDensity: 0.014,
            mechanicType: 'ask_search_knock',
            actionLabel: 'Dissolve',
            objectiveCount: 3,
            objectiveVerb: 'Dissolve 3 Misty Barriers Blocking the Golden Waterfall',
            objectiveLabels: Object.freeze([
                'Fear',
                'Doubt',
                'Distraction'
            ]),
            objectivePrompts: Object.freeze([
                'Ask · Fear Dissolved: You never have to perform or pretend—God meets honest hearts with love.',
                'Search · Doubt Dissolved: Honest questions never push God away; seeking truth opens the door to peace.',
                'Knock · Distraction Dissolved: Quiet the noise and watch Living Water overflow the Sanctuary basin.'
            ]),
            spriteCoord: Object.freeze({ x: -11.6, y: 1.25, z: 9.8 })
        })
    }),
    Object.freeze({
        sessionNumber: 8,
        weekLabel: 'Week 6',
        playable: true,
        comingInWaveB: false,
        coopSupported: true,
        title: 'How Does God Help Us Overcome Evil?',
        sessionTag: 'Light in the Shadows · Co-Op Ready',
        subtitle: 'Stand Strong',
        relicKey: 'shield_of_faith_brazier',
        relicName: 'Shield of Faith Brazier',
        keyVerseRef: 'Ephesians 6:13–17',
        keyVerseText: 'Put on the full armor of God, so that when the day of evil comes, you may be able to stand your ground... Take up the shield of faith, with which you can extinguish all the flaming arrows.',
        beforePrompt: 'When negativity, temptation, or lies try to pull you down, what helps you stand firm and hold onto what is true?',
        afterPrompt: 'Out of the six pieces of armor—Truth, Godliness, Peace, Faith, Salvation, and God’s Word—which one feels most helpful for your week?',
        discussionSparks: Object.freeze([
            'Why is standing strong together in honest community so much more resilient than trying to deflect life’s arrows alone?',
            'Which "flaming arrow" of worry, comparison, or discouragement do teens face most often today?',
            'What is one practical way to answer negativity with truth and goodness this week?'
        ]),
        facilitatorBridge: 'Ask everyone which piece of armor stood out while using Shield Pulse to deflect flaming arrows of lies in Stand Strong (Solo or 2–4P Co-Op).',
        keepInMindNote: 'Struggling with hard days, doubts, or pressure is completely human. Honest friendship and shared courage turn isolation into strength.',
        stageConfig: Object.freeze({
            skyTop: '#0F172A',
            skyMid: '#312E81',
            skyBottom: '#F59E0B',
            fogColor: '#1E1B3A',
            fogDensity: 0.0155,
            mechanicType: 'stand_strong_armor',
            actionLabel: 'Shield Pulse',
            coopSupported: true,
            objectiveCount: 6,
            objectiveVerb: 'Collect 6 Pieces of Armor & Deflect Flaming Arrows',
            objectiveLabels: Object.freeze([
                'Belt of Truth',
                'Breastplate of Godliness',
                'Gospel of Peace',
                'Shield of Faith',
                'Helmet of Salvation',
                'Sword of the Spirit'
            ]),
            objectivePrompts: Object.freeze([
                'Belt of Truth: Anchoring your identity in what is real instead of noisy lies.',
                'Breastplate of Godliness: Guarding your heart with integrity, honesty, and care.',
                'Gospel of Peace: Stepping into every room grounded in steady, reconciling peace.',
                'Shield of Faith: Lifting trust together to extinguish flaming arrows of fear and discouragement.',
                'Helmet of Salvation: Protecting your mind with the unshakable hope that you are loved and rescued.',
                'Sword of the Spirit: Carrying living truth and encouraging words that bring light in dark moments.'
            ]),
            spriteCoord: Object.freeze({ x: 12.2, y: 1.25, z: 10.6 })
        })
    }),
    Object.freeze({
        sessionNumber: 9,
        weekLabel: 'Week 7',
        playable: true,
        comingInWaveB: false,
        title: 'Does God Heal Today?',
        sessionTag: 'Hope & Wholeness',
        subtitle: 'At Sunset',
        relicKey: 'sunset_olive_tree',
        relicName: 'Sunset Olive Tree',
        keyVerseRef: 'Luke 4:40 · Matthew 9:35',
        keyVerseText: 'At sunset, the people brought to Jesus all who had various kinds of sickness, and laying his hands on each one, he healed them.',
        beforePrompt: 'When someone you care about is hurting in body, mind, or heart, what is the kindest way to show up and sit with them?',
        afterPrompt: 'How do we hold onto genuine hope for healing while staying deeply honest and compassionate when prayers are not answered the way we hoped?',
        discussionSparks: Object.freeze([
            'Why does wholeness matter across all three areas—body, mind, and heart—and not just one?',
            'How can we pray or care for one another warmly while respecting personal comfort and boundaries?',
            'When answers take time or feel hard to understand, who are the trusted people you can talk openly with?'
        ]),
        facilitatorBridge: 'Hold space with extra warmth around the twilight village story—ask what it looks like to bring gentle healing light to weary hearts in body, mind, and spirit.',
        keepInMindNote: 'Honest questions about unanswered prayer are completely welcome and respected here. Healing topics can feel deeply personal—if you are carrying hurt or unanswered prayers, please feel safe reaching out directly to your group leader or a trusted mentor.',
        stageConfig: Object.freeze({
            skyTop: '#1E1B4B',
            skyMid: '#9A3412',
            skyBottom: '#FDE68A',
            fogColor: '#2E1F32',
            fogDensity: 0.014,
            mechanicType: 'at_sunset_village',
            actionLabel: 'Shine Light',
            objectiveCount: 6,
            objectiveVerb: 'Bring Golden Healing Light to 6 Cracked Stones & Weary Lanterns',
            objectiveLabels: Object.freeze([
                'Body · Cracked Courtyard',
                'Body · Weary Lantern',
                'Mind · Anxious Stone',
                'Mind · Peace Lantern',
                'Heart · Broken Arch',
                'Heart · Hope Lantern'
            ]),
            objectivePrompts: Object.freeze([
                'Body · Cracked Courtyard: Gentle light meets physical weariness with compassion and care.',
                'Body · Weary Lantern: Rest and renewed strength begin when no one has to carry pain alone.',
                'Mind · Anxious Stone: Golden calm threads through racing thoughts and heavy stress.',
                'Mind · Peace Lantern: You are allowed to breathe, ask for help, and speak honestly about how you feel.',
                'Heart · Broken Arch: Tender scars can be stitched with gold rather than hidden in the dark.',
                'Heart · Hope Lantern: Even when tough questions about unanswered prayer remain, love stays close beside you.'
            ]),
            spriteCoord: Object.freeze({ x: -12.4, y: 1.25, z: -8.6 })
        })
    }),
    Object.freeze({
        sessionNumber: 10,
        weekLabel: 'Week 8 · Finale',
        playable: true,
        comingInWaveB: false,
        title: 'What Happens Next?',
        sessionTag: 'The Finale · Community & Outreach',
        subtitle: 'People, Not a Building',
        relicKey: 'community_lighthouse',
        relicName: 'Community Lighthouse',
        keyVerseRef: 'Ephesians 2:19 · 1 Corinthians 12:27',
        keyVerseText: 'You are no longer strangers and foreigners. You are fellow citizens with God’s people and members of his household. Now you are the body of Christ, and each one of you is a part of it.',
        beforePrompt: 'Looking back over all ten sessions, what has been your favorite moment, laugh, or takeaway from this circle?',
        afterPrompt: 'If church is people—not a building—how would you love to stay connected and shine light toward friends, school, and your city next?',
        discussionSparks: Object.freeze([
            'What made this circle feel genuinely welcoming—whether you came full of faith, questions, or curiosity?',
            'Has any question or perspective shifted for you since lighting the first lanterns in Session 1?',
            'Which outreach island—Friends, School, Family, Neighborhood, or City—do you feel most excited to carry light into next?'
        ]),
        facilitatorBridge: 'Celebrate every voice around the circle after launching sky-lanterns across the ocean—invite everyone to share one highlight or next step they are carrying forward.',
        keepInMindNote: 'Completing all 10 sessions is just the beginning of real friendships and shared purpose. Whether you are still exploring or taking a next step, you always have a seat in this community.',
        stageConfig: Object.freeze({
            skyTop: '#0F172A',
            skyMid: '#1E3A5F',
            skyBottom: '#F59E0B',
            fogColor: '#162442',
            fogDensity: 0.0125,
            mechanicType: 'people_not_building',
            actionLabel: 'Launch Lantern',
            objectiveCount: 5,
            objectiveVerb: 'Gather the Circle & Launch 5 Sky-Lanterns to Outreach Islands',
            objectiveLabels: Object.freeze([
                'Friends Island',
                'School Island',
                'Family Island',
                'Neighborhood Island',
                'City Outreach Island'
            ]),
            objectivePrompts: Object.freeze([
                'Friends Island: Church is not empty stone walls—it is friends walking together in love and honesty.',
                'School Island: One warm sky-lantern of kindness can change the whole atmosphere of a hallway or classroom.',
                'Family Island: Carrying patience, grace, and encouragement back to the people closest to home.',
                'Neighborhood Island: Showing up with practical goodness for the community right outside your door.',
                'City Outreach Island: Together, a circle of lantern-bearers lights up the horizon!'
            ]),
            spriteCoord: Object.freeze({ x: 9.8, y: 1.35, z: -11.4 })
        })
    })
]);

const CHAPTER_BY_SESSION = new Map(
    ALPHA_YOUTH_CHAPTERS.map((ch) => [ch.sessionNumber, ch])
);

const CHAPTER_BY_RELIC_KEY = new Map(
    ALPHA_YOUTH_CHAPTERS.map((ch) => [ch.relicKey, ch])
);

function getChapterBySession(sessionNumber) {
    const num = Number(sessionNumber);
    if (!Number.isInteger(num)) return null;
    return CHAPTER_BY_SESSION.get(num) || null;
}

function getChapterByRelicKey(relicKey) {
    if (typeof relicKey !== 'string' || !relicKey.trim()) return null;
    return CHAPTER_BY_RELIC_KEY.get(relicKey.trim()) || null;
}

module.exports = {
    TOTAL_ALPHA_SESSIONS,
    PLAYABLE_WAVE_A_MAX,
    PLAYABLE_SESSIONS_MAX,
    ALPHA_MINI_ISLAND_SESSIONS,
    ALPHA_SESSION1_BIG_QUESTIONS,
    ALPHA_SESSION1_OBBY_TARGETS,
    ALPHA_SESSION2_OBBY_TARGETS,
    ALPHA_SESSION_TARGETS_BY_SESSION,
    ALPHA_SESSION1_GATES,
    ALPHA_SESSION2_GATES,
    ALPHA_SESSION_GATES_BY_SESSION,
    ALPHA_SESSION1_OTHER_PRIVACY_NOTE,
    ALPHA_YOUTH_CHAPTERS,
    isAlphaMiniIslandSession,
    getAlphaSessionGates,
    getAlphaSessionTargets,
    getAlphaSessionGate,
    validateAlphaSessionResponse,
    getAlphaSession1BigQuestion,
    getAlphaSession1Gate,
    validateAlphaSession1Response,
    getChapterBySession,
    getChapterByRelicKey
};
