'use strict';

/**
 * FOG Portal v199 — Season 1: "Dawnbreak: Abide & Rebuild" (January 2027)
 * lib/koinonia-season-catalog.js
 *
 * Koinonia's first flagship 30-Day Solo + Weekend Co-Op Open-World Christian/Catholic Saga.
 * Theme: Holy Name of Jesus & Epiphany (John 15:5 · Psalm 127:1) — putting God at the
 * center before we build anything.
 *
 * 100% International English, zero Taglish, warm Catholic/Christian pastoral tone.
 * Celebrates faithfulness, teamwork & participation — NEVER a holiness score.
 */

const SEASON_SLUG = 'jan-2027-dawnbreak';
const SEASON_TITLE = 'Dawnbreak: Abide & Rebuild';
const SEASON_SUBTITLE = 'January 2027 · 30-Day Solo + Weekend Co-Op Saga';
const SEASON_ANCHOR_SCRIPTURE = 'John 15:5 · Psalm 127:1';
const SEASON_START_DATE = '2027-01-01';
const SEASON_TOTAL_DAYS = 30;
const SEASON_MIN_PLAUSIBLE_MS = 4000;
const SEASON_MAX_PLAUSIBLE_MS = 60 * 60 * 1000;
const SEASON_LANTERN_REWARD = 15;
const SEASON_PASTORAL_NOTE = 'Dawnbreak celebrates faithfulness, teamwork, and showing up together — never a holiness score.';

const SEASON_ROLES = Object.freeze([
    Object.freeze({
        key: 'navigator',
        label: 'Navigator',
        icon: '🧭',
        weekUnlocked: 1,
        dayUnlocked: 1,
        accentHex: '#0284C7',
        ability: 'Reveals mist-hidden stepping stones, shoreline clues & guiding markers.'
    }),
    Object.freeze({
        key: 'builder',
        label: 'Builder',
        icon: '🔨',
        weekUnlocked: 2,
        dayUnlocked: 8,
        accentHex: '#D97706',
        ability: 'Repairs harbor piers, chapel timber beams & supply docks with steady hands.'
    }),
    Object.freeze({
        key: 'light_bearer',
        label: 'Light-Bearer',
        icon: '🏮',
        weekUnlocked: 3,
        dayUnlocked: 15,
        accentHex: '#EA580C',
        ability: 'Quiets squall crosswinds & shares warm lantern light with weary islanders.'
    }),
    Object.freeze({
        key: 'peacemaker',
        label: 'Peacemaker',
        icon: '🕊️',
        weekUnlocked: 4,
        dayUnlocked: 22,
        accentHex: '#0D9488',
        ability: 'Reconciles harbor neighbors, rallies squads & unites all four roles at the Spire.'
    })
]);

const SEASON_ROLE_KEYS = Object.freeze(new Set(SEASON_ROLES.map((r) => r.key)));

const SEASON_SKY_PHASES = Object.freeze([
    Object.freeze({
        key: 'stormy_indigo',
        label: 'Stormy Indigo',
        dayStart: 1,
        dayEnd: 7,
        skyTop: '#1E1B4B',
        skyHorizon: '#4338CA',
        fogColor: '#312E81',
        oceanColor: '#1E3A8A',
        sunColor: '#93C5FD',
        ambientIntensity: 0.58,
        description: 'Pre-dawn harbor mist and indigo swells as we lay the first quiet stones.'
    }),
    Object.freeze({
        key: 'rose_dawn',
        label: 'Soft Rose Dawn',
        dayStart: 8,
        dayEnd: 15,
        skyTop: '#4C1D95',
        skyHorizon: '#F472B6',
        fogColor: '#FBCFE8',
        oceanColor: '#0369A1',
        sunColor: '#FDBA74',
        ambientIntensity: 0.72,
        description: 'Warm rose light breaks over the Harbor Chapel while steady hands rebuild.'
    }),
    Object.freeze({
        key: 'clear_morning',
        label: 'Clear Morning',
        dayStart: 16,
        dayEnd: 23,
        skyTop: '#0284C7',
        skyHorizon: '#7DD3FC',
        fogColor: '#BAE6FD',
        oceanColor: '#0284C7',
        sunColor: '#FEF08A',
        ambientIntensity: 0.86,
        description: 'Crisp morning skies and calm waters as lantern light steadies the ridge.'
    }),
    Object.freeze({
        key: 'golden_sunrise',
        label: 'Radiant Golden Sunrise',
        dayStart: 24,
        dayEnd: 30,
        skyTop: '#0369A1',
        skyHorizon: '#F59E0B',
        fogColor: '#FDE68A',
        oceanColor: '#0284C7',
        sunColor: '#FEF08A',
        ambientIntensity: 0.96,
        description: 'Full golden sunrise crowning the Great Harbor Spire and chapel bell.'
    })
]);

const SEASON_WEEKS = Object.freeze([
    Object.freeze({
        week: 1,
        act: 'First Things First',
        dayStart: 1,
        dayEnd: 7,
        scriptureRef: 'Psalm 127:1',
        scriptureQuote: 'Unless the Lord builds the house, the builders labor in vain.',
        roleUnlocked: 'navigator',
        coopDay: 7,
        coopTitle: 'The Harbor Bridge Rebuild',
        accentHex: '#4338CA'
    }),
    Object.freeze({
        week: 2,
        act: 'Steady Hands',
        dayStart: 8,
        dayEnd: 14,
        scriptureRef: 'Luke 16:10',
        scriptureQuote: 'Whoever can be trusted with very little can also be trusted with much.',
        roleUnlocked: 'builder',
        coopDay: 14,
        coopTitle: 'Fogbound Lighthouse Rescue',
        accentHex: '#DB2777'
    }),
    Object.freeze({
        week: 3,
        act: 'Calm in the Squall',
        dayStart: 15,
        dayEnd: 21,
        scriptureRef: 'Mark 4:39',
        scriptureQuote: 'He got up, rebuked the wind and said to the waves, "Quiet! Be still!"',
        roleUnlocked: 'light_bearer',
        coopDay: 21,
        coopTitle: 'Storm on the Ridge',
        accentHex: '#0284C7'
    }),
    Object.freeze({
        week: 4,
        act: 'Built Together',
        dayStart: 22,
        dayEnd: 30,
        scriptureRef: 'John 15:5',
        scriptureQuote: 'I am the vine; you are the branches. Apart from Me you can do nothing.',
        roleUnlocked: 'peacemaker',
        coopDay: 30,
        coopTitle: 'Ignite the Dawn',
        accentHex: '#D97706'
    })
]);

const SEASON_DAYS = Object.freeze([
    // =========================================================================
    // WEEK 1 (Days 1–7) — First Things First (Psalm 127:1) · Unlocks Navigator
    // =========================================================================
    Object.freeze({
        day: 1,
        slug: 'day-01-first-stones',
        title: 'First Stones in the Mist',
        week: 1,
        act: 'First Things First',
        mode: 'solo',
        roleUnlocked: 'navigator',
        activeRole: 'navigator',
        scriptureRef: 'Psalm 127:1',
        scriptureLine: 'Unless the Lord builds the house, the builders labor in vain.',
        anchorPrayers: Object.freeze([
            'Lord, guide my steps before I begin.',
            'Jesus, be the cornerstone of this year.',
            'Lord, quiet my heart in the morning mist.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pause at the Harbor Chapel Anchor, then follow 4 mist-revealed stepping stones to the West Pier.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Every faithful year begins by pausing to place God at the center before picking up the first stone.',
        hangoutPrompt: 'What is one thing you want to invite God into first before rushing into your January plans?'
    }),
    Object.freeze({
        day: 2,
        slug: 'day-02-holy-name-beacon',
        title: 'The Holy Name Beacon',
        week: 1,
        act: 'First Things First',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Luke 2:21',
        scriptureLine: 'He was given the name Jesus, the name the angel had given Him.',
        anchorPrayers: Object.freeze([
            'Jesus, Your name is our shelter and peace.',
            'Lord, keep my eyes fixed on Your light.',
            'Lord, teach me to listen before I hurry.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Seek the Lord at the Shoreline Cross-Beacon and reveal 4 fogbound harbor markers.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Calling on the name of Jesus brings clarity when the path ahead looks foggy.',
        hangoutPrompt: 'When life feels noisy or rushed, what helps you remember to pause and call on Jesus?'
    }),
    Object.freeze({
        day: 3,
        slug: 'day-03-driftwood-clearing',
        title: 'Clearing the Storm Driftwood',
        week: 1,
        act: 'First Things First',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Proverbs 3:5-6',
        scriptureLine: 'Trust in the Lord with all your heart and He will make your paths straight.',
        anchorPrayers: Object.freeze([
            'Lord, show me what needs to be cleared away.',
            'Lord, be my strength as I serve today.',
            'Jesus, help me trust Your timing.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Pause at the Chapel Anchor, then gather 4 storm driftwood bundles along the south cove.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Making room for grace often starts with clearing small clutter from our daily routines.',
        hangoutPrompt: 'What small habit or distraction could you clear away this week to make room for prayer?'
    }),
    Object.freeze({
        day: 4,
        slug: 'day-04-star-over-harbor',
        title: 'Star Over the Harbor',
        week: 1,
        act: 'First Things First',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Matthew 2:9-10',
        scriptureLine: 'When they saw the star, they were overjoyed.',
        anchorPrayers: Object.freeze([
            'Lord, lead us by Your star of truth.',
            'Jesus, fill our journey with Epiphany joy.',
            'Lord, guide my steps to those who need hope.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pray at the Quiet Anchor to reveal the starlit stepping stones toward the North Lookout.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Like the Magi, we do not need the whole map at once — just enough light for the next faithful step.',
        hangoutPrompt: 'Who has been a guiding "star" in your life who pointed you closer to Christ?'
    }),
    Object.freeze({
        day: 5,
        slug: 'day-05-lantern-for-elder-marta',
        title: 'A Lantern for Elder Marta',
        week: 1,
        act: 'First Things First',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Matthew 5:16',
        scriptureLine: 'Let your light shine before others, that they may see your good deeds.',
        anchorPrayers: Object.freeze([
            'Lord, let my kindness reflect Your warmth.',
            'Jesus, help me notice people who feel overlooked.',
            'Lord, steady my feet on the pier.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Pause at the Anchor to calm the harbor chill and bring warm lantern light to 3 discouraged islanders.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'A small act of genuine kindness can warm someone’s entire week.',
        hangoutPrompt: 'Who is one person in your family, school, or parish you can encourage today?'
    }),
    Object.freeze({
        day: 6,
        slug: 'day-06-chapel-sabbath-pause',
        title: 'Quiet Chapel Vigil',
        week: 1,
        act: 'First Things First',
        mode: 'reflection',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Psalm 46:10',
        scriptureLine: 'Be still, and know that I am God.',
        anchorPrayers: Object.freeze([
            'Lord, teach me to rest in Your presence.',
            'Jesus, thank You for carrying me through this week.',
            'Lord, prepare our hearts to build together tomorrow.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Visit the Harbor Chapel Anchor, light 3 evening vigil candles, and take a peaceful breath.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Rest is not wasted time — it is how we remember that the work belongs to God, not just our hustle.',
        hangoutPrompt: 'What moment from this past week are you most grateful to offer back to God?'
    }),
    Object.freeze({
        day: 7,
        slug: 'day-07-harbor-bridge-rebuild',
        title: 'Co-Op Op 1: The Harbor Bridge Rebuild',
        week: 1,
        act: 'First Things First',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Ecclesiastes 4:9',
        scriptureLine: 'Two are better than one, because they have a good return for their labor.',
        anchorPrayers: Object.freeze([
            'Lord, unite our team and steady the tide.',
            'Jesus, be at the center of our teamwork.',
            'Lord, guide our steps across the bridge.'
        ]),
        objectiveType: 'coop_beacon',
        objectiveLabel: 'Pray together at the Anchor with friends (or Pip the Bot), sync bridge switches, and relay 3 timber beams.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'When we pray together first, the tide settles and the bridge becomes strong enough for everyone to cross.',
        hangoutPrompt: 'How did working alongside someone else change the way you approached a tough challenge?'
    }),

    // =========================================================================
    // WEEK 2 (Days 8–14) — Steady Hands (Luke 16:10) · Unlocks Builder
    // =========================================================================
    Object.freeze({
        day: 8,
        slug: 'day-08-builder-calling',
        title: 'Steady Hands at the Pier',
        week: 2,
        act: 'Steady Hands',
        mode: 'solo',
        roleUnlocked: 'builder',
        activeRole: 'builder',
        scriptureRef: 'Luke 16:10',
        scriptureLine: 'Whoever can be trusted with very little can also be trusted with much.',
        anchorPrayers: Object.freeze([
            'Lord, bless the work of my hands today.',
            'Jesus, make me faithful in the small tasks.',
            'Lord, give me patience as we rebuild.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Equip the Builder role, pause at the Anchor, and repair 4 loose planks along the Rose-Dawn Pier.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'God honors quiet faithfulness in ordinary chores just as much as big public milestones.',
        hangoutPrompt: 'What is one "small" responsibility this week that you can do with extra care and love?'
    }),
    Object.freeze({
        day: 9,
        slug: 'day-09-chapel-rafters',
        title: 'Mending the Chapel Roof',
        week: 2,
        act: 'Steady Hands',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Colossians 3:23',
        scriptureLine: 'Whatever you do, work at it with all your heart, as working for the Lord.',
        anchorPrayers: Object.freeze([
            'Lord, I offer my effort today to You.',
            'Jesus, strengthen my hands to serve well.',
            'Lord, let this chapel welcome every traveler.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Pray at the Harbor Chapel Anchor and deliver 4 cedar timber bundles to restore the chapel awning.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Doing ordinary work with love turns everyday effort into a living prayer.',
        hangoutPrompt: 'How does your attitude toward school or chores shift when you offer them to God?'
    }),
    Object.freeze({
        day: 10,
        slug: 'day-10-fishing-net-dock',
        title: 'Supply Dock for the Fishermen',
        week: 2,
        act: 'Steady Hands',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Galatians 6:9',
        scriptureLine: 'Let us not become weary in doing good, for at the proper time we will reap a harvest.',
        anchorPrayers: Object.freeze([
            'Lord, renew my strength when I grow tired.',
            'Jesus, help me finish well what I start.',
            'Lord, guide our hands to help our neighbors.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Seek the Lord at the Anchor and stack 4 supply crates cleanly at the Boatyard Dock.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Perseverance grows one steady plank at a time when we draw strength from Christ.',
        hangoutPrompt: 'What helps you keep going when a good habit or project starts feeling repetitive?'
    }),
    Object.freeze({
        day: 11,
        slug: 'day-11-path-to-boathouse',
        title: 'The Boathouse Stepping Stones',
        week: 2,
        act: 'Steady Hands',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Psalm 119:105',
        scriptureLine: 'Your word is a lamp for my feet, a light on my path.',
        anchorPrayers: Object.freeze([
            'Lord, light the next step before me.',
            'Jesus, keep me grounded in Your Word.',
            'Lord, open my eyes to see clearly.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pause at the Anchor and trace 4 hidden shoreline stones to recover the Boathouse Compass.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Scripture does not always show the distant horizon, but it always lights the step right under our feet.',
        hangoutPrompt: 'Which Bible verse has comforted or guided you during a confusing season?'
    }),
    Object.freeze({
        day: 12,
        slug: 'day-12-string-lantern-walk',
        title: 'Hanging the Pier Lanterns',
        week: 2,
        act: 'Steady Hands',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Romans 12:10',
        scriptureLine: 'Be devoted to one another in love. Honor one another above yourselves.',
        anchorPrayers: Object.freeze([
            'Lord, make our community a place of warm welcome.',
            'Jesus, teach me to put others first.',
            'Lord, bless every friend who walks this pier.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Pray at the Campfire Anchor and restore 4 hanging string-lantern posts along the main boardwalk.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Warm hospitality is built by people who care about the details that make guests feel safe.',
        hangoutPrompt: 'What makes a newcomer feel truly welcomed at your parish, school, or friend group?'
    }),
    Object.freeze({
        day: 13,
        slug: 'day-13-rose-dawn-gratitude',
        title: 'Rose-Dawn Gratitude Walk',
        week: 2,
        act: 'Steady Hands',
        mode: 'reflection',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: '1 Thessalonians 5:18',
        scriptureLine: 'Give thanks in all circumstances.',
        anchorPrayers: Object.freeze([
            'Lord, thank You for the quiet progress of this week.',
            'Jesus, give me a grateful and humble heart.',
            'Lord, bless the people who serve beside me.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Pause at the Harbor Chapel Anchor and greet 3 island craftspeople with gratitude.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Gratitude turns what we have into enough and reminds us how much God has already done.',
        hangoutPrompt: 'Who is someone whose quiet behind-the-scenes service you want to thank this week?'
    }),
    Object.freeze({
        day: 14,
        slug: 'day-14-fogbound-lighthouse-rescue',
        title: 'Co-Op Op 2: Fogbound Lighthouse Rescue',
        week: 2,
        act: 'Steady Hands',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Hebrews 10:24',
        scriptureLine: 'Let us consider how we may spur one another on toward love and good deeds.',
        anchorPrayers: Object.freeze([
            'Lord, unite our team to guide the boats safely home.',
            'Jesus, be our steady light in the harbor fog.',
            'Lord, give us calm coordination and joy.'
        ]),
        objectiveType: 'coop_beacon',
        objectiveLabel: 'Link lanterns at the Anchor with your team (or Pip the Bot), sync the lighthouse lens, and deliver 3 skiff supplies.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Steady hands and shared prayer turn a foggy rescue into a joyful harbor homecoming.',
        hangoutPrompt: 'What does it look like to cheer a friend on instead of competing with them?'
    }),

    // =========================================================================
    // WEEK 3 (Days 15–21) — Calm in the Squall (Mark 4:39) · Unlocks Light-Bearer
    // =========================================================================
    Object.freeze({
        day: 15,
        slug: 'day-15-quiet-the-gust',
        title: 'Peace in the Crosswind',
        week: 3,
        act: 'Calm in the Squall',
        mode: 'solo',
        roleUnlocked: 'light_bearer',
        activeRole: 'light_bearer',
        scriptureRef: 'Mark 4:39',
        scriptureLine: 'He got up, rebuked the wind and said to the waves, "Quiet! Be still!"',
        anchorPrayers: Object.freeze([
            'Jesus, speak peace over the storm around me.',
            'Lord, steady my heart when the wind pushes back.',
            'Lord, be my calm in the squall.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Equip the Light-Bearer role, pray at the Anchor to still the squall, and shelter 3 windy ridge lanterns.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Even when circumstances feel gusty, Jesus stands right beside us in the boat.',
        hangoutPrompt: 'When anxiety or stress blows in like a sudden squall, what brings you back to peace?'
    }),
    Object.freeze({
        day: 16,
        slug: 'day-16-clear-morning-ridge',
        title: 'First Clear Morning on the Ridge',
        week: 3,
        act: 'Calm in the Squall',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Lamentations 3:22-23',
        scriptureLine: 'His compassions never fail. They are new every morning.',
        anchorPrayers: Object.freeze([
            'Lord, thank You for new mercies this morning.',
            'Jesus, let Your peace overflow through me.',
            'Lord, guide my steps up the cliff trail.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pause at the Cross-Beacon Anchor and reveal 4 morning ridge stepping stones above the bay.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Yesterday’s stumbles never cancel today’s mercy — every sunrise is a fresh invitation to abide in Christ.',
        hangoutPrompt: 'Why is it comforting to know that God’s mercy is brand new every morning?'
    }),
    Object.freeze({
        day: 17,
        slug: 'day-17-warmth-for-weary',
        title: 'Warmth for Weary Travelers',
        week: 3,
        act: 'Calm in the Squall',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Matthew 11:28',
        scriptureLine: 'Come to Me, all you who are weary and burdened, and I will give you rest.',
        anchorPrayers: Object.freeze([
            'Jesus, refresh every weary soul on this island.',
            'Lord, help me carry kindness wherever I go.',
            'Lord, be our strength and gentle refuge.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Pray at the Campfire Anchor and share lantern warmth with 3 weary islanders along the bluff.',
        environmentMood: 'clear_morning',
        reflectionLine: 'We carry light best when we first receive rest from Jesus ourselves.',
        hangoutPrompt: 'How can you tell when a friend is quietly carrying a heavy burden?'
    }),
    Object.freeze({
        day: 18,
        slug: 'day-18-windbreak-repairs',
        title: 'Rebuilding the Windbreak',
        week: 3,
        act: 'Calm in the Squall',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Isaiah 41:10',
        scriptureLine: 'So do not fear, for I am with you; I will strengthen you and help you.',
        anchorPrayers: Object.freeze([
            'Lord, You are with me; I will not be afraid.',
            'Jesus, steady my hands in the morning breeze.',
            'Lord, protect our harbor and our friends.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Pause at the Anchor and reinforce 4 harbor windbreak posts with steady timber planks.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Courage is not the absence of wind — it is choosing to build faithfully because God is with you.',
        hangoutPrompt: 'What is one fear you want to hand over to God this week?'
    }),
    Object.freeze({
        day: 19,
        slug: 'day-19-signal-across-cove',
        title: 'Signal Across the Cove',
        week: 3,
        act: 'Calm in the Squall',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'John 8:12',
        scriptureLine: 'Whoever follows Me will never walk in darkness, but will have the light of life.',
        anchorPrayers: Object.freeze([
            'Jesus, You are the Light of the world.',
            'Lord, let my lantern point people to Your hope.',
            'Lord, steady my resolve on the rocky trail.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Seek the Lord at the Anchor to calm the ridge breeze and kindle 4 cove signal braziers.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Following Jesus means we never have to navigate life’s hardest trails in the dark.',
        hangoutPrompt: 'How can your friend group shine Christ’s hope in a practical way this month?'
    }),
    Object.freeze({
        day: 20,
        slug: 'day-20-still-waters-reflection',
        title: 'Beside Still Waters',
        week: 3,
        act: 'Calm in the Squall',
        mode: 'reflection',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Psalm 23:2-3',
        scriptureLine: 'He leads me beside quiet waters, He refreshes my soul.',
        anchorPrayers: Object.freeze([
            'Lord, You are my Good Shepherd; refresh my soul.',
            'Jesus, thank You for walking beside me.',
            'Lord, unite our hearts for tomorrow’s ridge climb.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pause at the Harbor Chapel Anchor and walk the calm shoreline loop, lighting 3 peace lanterns.',
        environmentMood: 'clear_morning',
        reflectionLine: 'The Good Shepherd never drives His flock in panic — He leads us beside still waters.',
        hangoutPrompt: 'Where or how do you feel most refreshed in your relationship with God?'
    }),
    Object.freeze({
        day: 21,
        slug: 'day-21-storm-on-the-ridge',
        title: 'Co-Op Op 3: Storm on the Ridge',
        week: 3,
        act: 'Calm in the Squall',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Philippians 4:6-7',
        scriptureLine: 'The peace of God, which transcends all understanding, will guard your hearts.',
        anchorPrayers: Object.freeze([
            'Lord, guard our hearts with Your peace.',
            'Jesus, link our lanterns as we climb together.',
            'Lord, calm the ridge winds before us.'
        ]),
        objectiveType: 'coop_beacon',
        objectiveLabel: 'Pray at the Anchor with friends (or Pip the Bot) to link lanterns, quiet the ridge gusts, and ignite 3 summit beacons.',
        environmentMood: 'clear_morning',
        reflectionLine: 'When teammates link their lanterns in prayer, no ridge wind can blow out their shared resolve.',
        hangoutPrompt: 'How does praying for a friend before a hard day help both of you?'
    }),

    // =========================================================================
    // WEEK 4 (Days 22–30) — Built Together (John 15:5) · Unlocks Peacemaker
    // =========================================================================
    Object.freeze({
        day: 22,
        slug: 'day-22-peacemaker-table',
        title: 'The Peacemaker’s Table',
        week: 4,
        act: 'Built Together',
        mode: 'solo',
        roleUnlocked: 'peacemaker',
        activeRole: 'peacemaker',
        scriptureRef: 'Matthew 5:9',
        scriptureLine: 'Blessed are the peacemakers, for they will be called children of God.',
        anchorPrayers: Object.freeze([
            'Lord, make me an instrument of Your peace.',
            'Jesus, help me listen with humility and grace.',
            'Lord, heal misunderstandings in our community.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Equip the Peacemaker role, pause at the Anchor, and bring 3 disagreeing harbor neighbors back to the table.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Peacemaking is not avoiding tough talks — it is bringing Christ’s gentleness into the middle of them.',
        hangoutPrompt: 'What is one practical way to be a peacemaker when friends or siblings disagree?'
    }),
    Object.freeze({
        day: 23,
        slug: 'day-23-abiding-branches',
        title: 'Abiding in the Vine',
        week: 4,
        act: 'Built Together',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'John 15:5',
        scriptureLine: 'I am the vine; you are the branches. If you remain in Me, you will bear much fruit.',
        anchorPrayers: Object.freeze([
            'Jesus, help me abide in You every single day.',
            'Lord, apart from You I can do nothing; stay close.',
            'Lord, let our work bear good fruit for others.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pray at the Chapel Anchor and trace 4 golden vine-trail markers around the terraced garden.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Branches do not strain to produce fruit — they simply stay connected to the Vine.',
        hangoutPrompt: 'What does "abiding in Jesus" look like on an ordinary Tuesday?'
    }),
    Object.freeze({
        day: 24,
        slug: 'day-24-golden-sunrise-banners',
        title: 'Raising the Dawn Banners',
        week: 4,
        act: 'Built Together',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Psalm 30:5',
        scriptureLine: 'Weeping may stay for the night, but rejoicing comes in the morning.',
        anchorPrayers: Object.freeze([
            'Lord, fill this harbor with morning joy.',
            'Jesus, thank You for bringing us into the light.',
            'Lord, bless the festival we are preparing together.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Pause at the Anchor and raise 4 golden festival banners along the Harbor Chapel plaza.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Joy grows brightest when a whole community celebrates what God has rebuilt together.',
        hangoutPrompt: 'What is something worth celebrating with your friends or community right now?'
    }),
    Object.freeze({
        day: 25,
        slug: 'day-25-mentoring-rookie-sam',
        title: 'Walking with Rookie Sam',
        week: 4,
        act: 'Built Together',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: '1 Timothy 4:12',
        scriptureLine: 'Set an example for the believers in speech, in conduct, in love, in faith.',
        anchorPrayers: Object.freeze([
            'Lord, help me encourage someone younger in faith.',
            'Jesus, make my words patient and kind.',
            'Lord, let us grow stronger side by side.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pray at the Anchor and guide Rookie Sam across 4 golden stepping stones to the Harbor Pier.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'You never have to be perfect to mentor a friend — just willing to walk faithfully alongside them.',
        hangoutPrompt: 'Who is someone you can invite to join you in serving or growing this month?'
    }),
    Object.freeze({
        day: 26,
        slug: 'day-26-feast-tables-prep',
        title: 'Setting the Fellowship Tables',
        week: 4,
        act: 'Built Together',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Acts 2:46',
        scriptureLine: 'They broke bread in their homes and ate together with glad and sincere hearts.',
        anchorPrayers: Object.freeze([
            'Lord, bless our fellowship and shared meals.',
            'Jesus, make room at our table for every guest.',
            'Lord, keep our hearts glad and sincere.'
        ]),
        objectiveType: 'repair_supplies',
        objectiveLabel: 'Pause at the Anchor and deliver 4 harvest baskets to the Chapel Courtyard tables.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'True koinonia — Christian fellowship — turns a crowd of individuals into a welcoming family.',
        hangoutPrompt: 'What is your favorite memory of sharing food and laughter with friends in community?'
    }),
    Object.freeze({
        day: 27,
        slug: 'day-27-harbor-choir-bells',
        title: 'Tuning the Chapel Bells',
        week: 4,
        act: 'Built Together',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Psalm 100:2',
        scriptureLine: 'Worship the Lord with gladness; come before Him with joyful songs.',
        anchorPrayers: Object.freeze([
            'Lord, we lift our voices and bells in praise.',
            'Jesus, let our joy ring across the harbor.',
            'Lord, keep our hearts tuned to Your grace.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Pray at the Chapel Anchor and chime 3 golden harbor bell-posts in harmony.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Praise shifts our eyes from how big our tasks are to how faithful our God is.',
        hangoutPrompt: 'What worship song or hymn always lifts your spirit when you sing it?'
    }),
    Object.freeze({
        day: 28,
        slug: 'day-28-four-roles-rehearsal',
        title: 'Four Roles, One Spire',
        week: 4,
        act: 'Built Together',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: '1 Corinthians 12:12',
        scriptureLine: 'Just as a body, though one, has many parts, so it is with Christ.',
        anchorPrayers: Object.freeze([
            'Lord, thank You for the different gifts in our team.',
            'Jesus, teach us to honor every role with humility.',
            'Lord, prepare us for the Dawnbreak finale.'
        ]),
        objectiveType: 'mist_trails',
        objectiveLabel: 'Pause at the Anchor and activate all 4 Servant Role markers (Navigator, Builder, Light-Bearer, Peacemaker).',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'No single person has every gift — God designed us to need one another.',
        hangoutPrompt: 'Which of the four servant roles (Navigator, Builder, Light-Bearer, Peacemaker) feels most like you right now?'
    }),
    Object.freeze({
        day: 29,
        slug: 'day-29-eve-of-dawnbreak',
        title: 'Gratitude Vigil Before Sunrise',
        week: 4,
        act: 'Built Together',
        mode: 'reflection',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'Philippians 1:6',
        scriptureLine: 'He who began a good work in you will carry it on to completion.',
        anchorPrayers: Object.freeze([
            'Lord, thank You for walking every step of January with us.',
            'Jesus, complete the good work You began in our hearts.',
            'Lord, unite our whole harbor tomorrow morning.'
        ]),
        objectiveType: 'calm_squall',
        objectiveLabel: 'Visit the Harbor Chapel Anchor, light 3 gratitude lanterns, and reflect on your 29-day journey.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Look back at where Day 1 started in the mist — faithfulness one day at a time transforms the whole horizon.',
        hangoutPrompt: 'What is one way you noticed God’s faithfulness over the past month?'
    }),
    Object.freeze({
        day: 30,
        slug: 'day-30-ignite-the-dawn',
        title: 'Grand Co-Op Finale: Ignite the Dawn',
        week: 4,
        act: 'Built Together',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'John 15:5 · Psalm 127:1',
        scriptureLine: 'Apart from Me you can do nothing — unless the Lord builds the house, the builders labor in vain.',
        anchorPrayers: Object.freeze([
            'Lord, we dedicate this harbor and this year to You.',
            'Jesus, shine through our unity and service.',
            'Lord, abide with us as we ignite the dawn!'
        ]),
        objectiveType: 'coop_beacon',
        objectiveLabel: 'Unite all 4 roles at the Anchor with friends (or Pip the Bot) and ignite the Great Harbor Spire together!',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'You stayed rooted in Christ, served with steady hands, and built together. May Golden Sunrise stay in your heart all year long!',
        hangoutPrompt: 'As January wraps up, what one rhythm from Dawnbreak will you carry into February with your friends?'
    })
]);

const SEASON_DAY_BY_NUM = Object.freeze(
    SEASON_DAYS.reduce((acc, d) => {
        acc[d.day] = d;
        return acc;
    }, Object.create(null))
);

function getSeasonDay(dayNum) {
    const n = Math.floor(Number(dayNum));
    return SEASON_DAY_BY_NUM[n] || null;
}

function getSkyPhaseForDay(dayNum) {
    const n = Math.max(1, Math.min(SEASON_TOTAL_DAYS, Math.floor(Number(dayNum) || 1)));
    for (let i = 0; i < SEASON_SKY_PHASES.length; i += 1) {
        const phase = SEASON_SKY_PHASES[i];
        if (n >= phase.dayStart && n <= phase.dayEnd) return phase;
    }
    return SEASON_SKY_PHASES[0];
}

function computeUnlockedRolesForProgress(highestCompletedDay = 0, existingRoles = []) {
    const highest = Math.max(0, Math.min(SEASON_TOTAL_DAYS, Math.floor(Number(highestCompletedDay) || 0)));
    const nextPlayableDay = Math.min(SEASON_TOTAL_DAYS, highest + 1);
    const unlocked = new Set(['navigator']);
    if (Array.isArray(existingRoles)) {
        for (let i = 0; i < existingRoles.length; i += 1) {
            const key = String(existingRoles[i] || '').trim();
            if (SEASON_ROLE_KEYS.has(key)) unlocked.add(key);
        }
    }
    for (let i = 0; i < SEASON_ROLES.length; i += 1) {
        const role = SEASON_ROLES[i];
        if (nextPlayableDay >= role.dayUnlocked || highest >= role.dayUnlocked) {
            unlocked.add(role.key);
        }
    }
    return SEASON_ROLES.map((r) => r.key).filter((k) => unlocked.has(k));
}

function diffManilaDateDays(startDateKey, endDateKey) {
    const re = /^\d{4}-\d{2}-\d{2}$/;
    if (!re.test(String(startDateKey || '')) || !re.test(String(endDateKey || ''))) return 0;
    const [sy, sm, sd] = String(startDateKey).split('-').map(Number);
    const [ey, em, ed] = String(endDateKey).split('-').map(Number);
    const startUtc = Date.UTC(sy, sm - 1, sd);
    const endUtc = Date.UTC(ey, em - 1, ed);
    return Math.floor((endUtc - startUtc) / (24 * 60 * 60 * 1000));
}

function computeDailyUnlockedCap({ startedDateKey, todayDateKey, playtestUnlockAll = false } = {}) {
    if (playtestUnlockAll) return SEASON_TOTAL_DAYS;
    const elapsedDays = Math.max(0, diffManilaDateDays(startedDateKey, todayDateKey));
    return Math.max(1, Math.min(SEASON_TOTAL_DAYS, 1 + elapsedDays));
}

function buildKeepsakeCard({ displayName = 'Friend', unlockedAt = null, completedCount = 0, unlockedRoles = [] } = {}) {
    const unlocked = completedCount >= SEASON_TOTAL_DAYS;
    return {
        unlocked,
        title: 'January 2027 Dawnbreak Keepsake',
        subtitle: 'Season 1: Abide & Rebuild — 30-Day Harbor Saga',
        recipientName: String(displayName || 'Friend').slice(0, 24),
        scriptureRef: SEASON_ANCHOR_SCRIPTURE,
        scriptureLine: 'I am the vine; you are the branches. Unless the Lord builds the house, the builders labor in vain.',
        rolesEarned: Array.isArray(unlockedRoles) ? unlockedRoles : ['navigator'],
        unlockedAt: unlocked ? (unlockedAt || null) : null,
        badgeLabel: unlocked ? '🌅 Golden Sunrise Finisher' : `🌅 ${completedCount} / ${SEASON_TOTAL_DAYS} Days`
    };
}

module.exports = {
    SEASON_SLUG,
    SEASON_TITLE,
    SEASON_SUBTITLE,
    SEASON_ANCHOR_SCRIPTURE,
    SEASON_START_DATE,
    SEASON_TOTAL_DAYS,
    SEASON_MIN_PLAUSIBLE_MS,
    SEASON_MAX_PLAUSIBLE_MS,
    SEASON_LANTERN_REWARD,
    SEASON_PASTORAL_NOTE,
    SEASON_ROLES,
    SEASON_ROLE_KEYS,
    SEASON_SKY_PHASES,
    SEASON_WEEKS,
    SEASON_DAYS,
    SEASON_DAY_BY_NUM,
    getSeasonDay,
    getSkyPhaseForDay,
    computeUnlockedRolesForProgress,
    diffManilaDateDays,
    computeDailyUnlockedCap,
    buildKeepsakeCard
};
