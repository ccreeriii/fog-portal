'use strict';

/**
 * FOG Portal v201 — Season 1: "Dawnbreak: Harbor Crew" (January 2027)
 * lib/koinonia-season-catalog.js
 *
 * Koinonia's flagship 30-Day Solo + Weekend Co-Op Archipelago Adventure.
 * Light, wholesome, relatable, and non-preachy — building real-world character
 * traits: friendship, trustworthiness, teamwork, helping others, commitment,
 * responsibility, accountability, efficiency, and servant leadership, with a
 * soft, warm, optional moment of gratitude/peace at the Peace Lantern.
 *
 * 100% International English, zero Taglish, zero holiness score.
 */

const SEASON_SLUG = 'jan-2027-dawnbreak';
const SEASON_TITLE = 'Dawnbreak: Harbor Crew';
const SEASON_SUBTITLE = 'January 2027 · 30-Day Archipelago Adventure (Solo + Co-Op)';
const SEASON_ANCHOR_SCRIPTURE = 'Ecclesiastes 4:9 · Proverbs 27:17';
const SEASON_START_DATE = '2027-01-01';
const SEASON_TOTAL_DAYS = 30;
const SEASON_MIN_PLAUSIBLE_MS = 4000;
const SEASON_MAX_PLAUSIBLE_MS = 60 * 60 * 1000;
const SEASON_LANTERN_REWARD = 15;
const SEASON_PASTORAL_NOTE = 'Dawnbreak celebrates friendship, teamwork, and showing up for each other — never a holiness score.';

const SEASON_REGIONS = Object.freeze([
    Object.freeze({
        key: 'harbor_port',
        label: 'Harbor Port & Docks',
        shortLabel: 'Harbor Port',
        icon: '⚓',
        accentHex: '#0284C7',
        days: Object.freeze([1, 2, 3, 4, 5, 6]),
        description: 'L-shaped stone quay, timber docks, cargo cranes, moored sailboats, and the cozy lakeside pavilion.'
    }),
    Object.freeze({
        key: 'open_sea_voyage',
        label: 'Open Sea & Lighthouse Channel',
        shortLabel: 'Open Sea',
        icon: '⛵',
        accentHex: '#0EA5E9',
        days: Object.freeze([7, 11, 12, 13, 14]),
        description: 'Steer a coastal sailboat past sea-stacks, channel buoys, sandbar islets, and dock checkpoints.'
    }),
    Object.freeze({
        key: 'mountain_ridge',
        label: 'Highland Switchback Ridge',
        shortLabel: 'Highland Ridge',
        icon: '⛰️',
        accentHex: '#059669',
        days: Object.freeze([8, 9, 10, 15, 16, 17, 18, 21]),
        description: 'Zigzagging 3-tier canyon switchbacks, wooden suspension bridge, cascading waterfall, and summit lookout.'
    }),
    Object.freeze({
        key: 'coral_lagoon',
        label: 'Crystal Coral Reef Lagoon',
        shortLabel: 'Coral Lagoon',
        icon: '🪸',
        accentHex: '#0D9488',
        days: Object.freeze([19, 20, 22, 23, 24, 25]),
        description: 'Translucent turquoise shallows, stepped reef causeways, glowing coral arches, kelp, and gliding fish.'
    }),
    Object.freeze({
        key: 'spire_terraces',
        label: 'Sunspire Terraced Town',
        shortLabel: 'Sunspire Town',
        icon: '🌅',
        accentHex: '#D97706',
        days: Object.freeze([26, 27, 28, 29, 30]),
        description: 'Multi-level Mediterranean hillside plaza, market awnings, amphitheater steps, and the sunlit Harbor Spire.'
    })
]);

const SEASON_REGION_KEYS = Object.freeze(new Set(SEASON_REGIONS.map((r) => r.key)));

const SEASON_ROLES = Object.freeze([
    Object.freeze({
        key: 'navigator',
        label: 'Navigator',
        icon: '🧭',
        weekUnlocked: 1,
        dayUnlocked: 1,
        accentHex: '#0284C7',
        ability: 'Spots route markers, hidden shortcuts, and buoy paths from farther away.'
    }),
    Object.freeze({
        key: 'builder',
        label: 'Builder',
        icon: '🔨',
        weekUnlocked: 2,
        dayUnlocked: 8,
        accentHex: '#D97706',
        ability: 'Carries timber & supply crates faster and repairs docks and bridges smoothly.'
    }),
    Object.freeze({
        key: 'light_bearer',
        label: 'Light-Bearer',
        icon: '🏮',
        weekUnlocked: 3,
        dayUnlocked: 15,
        accentHex: '#EA580C',
        ability: 'Keeps lanterns bright in breezy weather and boosts crew morale nearby.'
    }),
    Object.freeze({
        key: 'peacemaker',
        label: 'Peacemaker',
        icon: '🕊️',
        weekUnlocked: 4,
        dayUnlocked: 22,
        accentHex: '#0D9488',
        ability: 'Wider teamwork aura that helps neighbors and rallies the whole crew at the Spire.'
    })
]);

const SEASON_ROLE_KEYS = Object.freeze(new Set(SEASON_ROLES.map((r) => r.key)));

const SEASON_SKY_PHASES = Object.freeze([
    Object.freeze({
        key: 'stormy_indigo',
        label: 'Breezy Indigo',
        dayStart: 1,
        dayEnd: 7,
        skyTop: '#1E1B4B',
        skyHorizon: '#4338CA',
        fogColor: '#312E81',
        oceanColor: '#1E3A8A',
        sunColor: '#93C5FD',
        ambientIntensity: 0.62,
        description: 'Cool early-morning indigo skies as the harbor crew gets organized.'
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
        ambientIntensity: 0.76,
        description: 'Warm rose light over the ridge and open channel as teamwork clicks into gear.'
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
        ambientIntensity: 0.88,
        description: 'Bright coastal sunshine illuminating the highland trails and coral lagoon.'
    }),
    Object.freeze({
        key: 'golden_sunrise',
        label: 'Golden Sunrise',
        dayStart: 24,
        dayEnd: 30,
        skyTop: '#0369A1',
        skyHorizon: '#F59E0B',
        fogColor: '#FDE68A',
        oceanColor: '#0284C7',
        sunColor: '#FEF08A',
        ambientIntensity: 0.98,
        description: 'Radiant golden morning crowning Sunspire Town and the Harbor Spire celebration.'
    })
]);

const SEASON_WEEKS = Object.freeze([
    Object.freeze({
        week: 1,
        act: 'Good Start, Good Crew',
        dayStart: 1,
        dayEnd: 7,
        scriptureRef: 'Ecclesiastes 4:9',
        scriptureQuote: 'Two are better than one, because they have a good return for their labor.',
        roleUnlocked: 'navigator',
        coopDay: 7,
        coopTitle: 'Channel Beacon Run',
        accentHex: '#4338CA'
    }),
    Object.freeze({
        week: 2,
        act: 'Steady & Reliable',
        dayStart: 8,
        dayEnd: 14,
        scriptureRef: 'Luke 16:10',
        scriptureQuote: 'Whoever can be trusted with very little can also be trusted with much.',
        roleUnlocked: 'builder',
        coopDay: 14,
        coopTitle: 'Lighthouse Supply Regatta',
        accentHex: '#DB2777'
    }),
    Object.freeze({
        week: 3,
        act: 'Calm Under Pressure',
        dayStart: 15,
        dayEnd: 21,
        scriptureRef: 'Proverbs 17:17',
        scriptureQuote: 'A friend loves at all times, and a teammate stands ready in tough moments.',
        roleUnlocked: 'light_bearer',
        coopDay: 21,
        coopTitle: 'Summit Relay Rescue',
        accentHex: '#0284C7'
    }),
    Object.freeze({
        week: 4,
        act: 'Built Together',
        dayStart: 22,
        dayEnd: 30,
        scriptureRef: '1 Thessalonians 5:11',
        scriptureQuote: 'Encourage one another and build each other up, just as in fact you are doing.',
        roleUnlocked: 'peacemaker',
        coopDay: 30,
        coopTitle: 'Sunspire Festival Finale',
        accentHex: '#D97706'
    })
]);

const SEASON_DAYS = Object.freeze([
    // =========================================================================
    // WEEK 1 (Days 1–7) — Good Start, Good Crew · Unlocks Navigator
    // =========================================================================
    Object.freeze({
        day: 1,
        slug: 'day-01-harbor-welcome',
        title: 'First Shift at the Quay',
        week: 1,
        act: 'Good Start, Good Crew',
        region: 'harbor_port',
        characterTrait: 'Friendship',
        mode: 'solo',
        roleUnlocked: 'navigator',
        activeRole: 'navigator',
        scriptureRef: 'Proverbs 27:17',
        scriptureLine: 'As iron sharpens iron, so one friend sharpens another.',
        anchorPrayers: Object.freeze([
            'Grateful for good friends and a fresh start.',
            'Peace & focus for today’s goal.',
            'Lord, bless our teamwork today.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'South Lantern Docks',
        objectiveLabel: 'Leap and dash across the stepping-stone timber pier gaps at South Lantern Docks to light 3 coastal mooring beacons.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Great teams start with showing up warmly and taking the first step together.',
        hangoutPrompt: 'What makes someone a great friend or teammate to start a new project with?'
    }),
    Object.freeze({
        day: 2,
        slug: 'day-02-dockside-check',
        title: 'Morning Pier Check-In',
        week: 1,
        act: 'Good Start, Good Crew',
        region: 'harbor_port',
        characterTrait: 'Responsibility',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Proverbs 16:3',
        scriptureLine: 'Commit your work well and your plans will find steady footing.',
        anchorPrayers: Object.freeze([
            'Clear head and steady steps today.',
            'Grateful for people who count on me.',
            'Lord, help me do my part well.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Canal Rapids & Waterfall Gorge',
        objectiveLabel: 'Ride the moving timber ferry barges beside the foaming waterfall & flip the sluice-gate switch to light 3 mill-canal beacons.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Taking ownership of the small details keeps the whole harbor running smoothly.',
        hangoutPrompt: 'What is one small responsibility you can own this week without needing a reminder?'
    }),
    Object.freeze({
        day: 3,
        slug: 'day-03-tidy-the-quay',
        title: 'Clearing the Cargo Pier',
        week: 1,
        act: 'Good Start, Good Crew',
        region: 'harbor_port',
        characterTrait: 'Efficiency',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Proverbs 21:5',
        scriptureLine: 'Thoughtful planning leads to smooth, steady progress.',
        anchorPrayers: Object.freeze([
            'Focus on what matters most right now.',
            'Grateful for energy to get things done.',
            'Lord, bring order and peace to my day.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Cargo Yard & Crane Towers',
        objectiveLabel: 'Climb the tiered wooden cargo crates, cross the elevated timber catwalk, and ride the rising crane lift to light 3 overlook beacons.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'A tidy workspace and a smart plan save time for the people you care about.',
        hangoutPrompt: 'What is your favorite trick for staying organized when you have a busy week?'
    }),
    Object.freeze({
        day: 4,
        slug: 'day-04-starlight-route',
        title: 'Charting the Harbor Route',
        week: 1,
        act: 'Good Start, Good Crew',
        region: 'harbor_port',
        characterTrait: 'Trustworthiness',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Proverbs 3:3',
        scriptureLine: 'Let kindness and faithfulness never leave you.',
        anchorPrayers: Object.freeze([
            'Help me keep my word in big and small things.',
            'Grateful for mentors who show the way.',
            'Lord, guide our steps with wisdom.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Citadel Battlements',
        objectiveLabel: 'Ascend the stone stairways onto torch-lit fortress ramparts and time your sprints through crosswind gust corridors to light 3 watchtower beacons.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'People relax and do their best work when they know they can trust your word.',
        hangoutPrompt: 'Who is someone you really trust, and what habits make them so dependable?'
    }),
    Object.freeze({
        day: 5,
        slug: 'day-05-warm-lanterns',
        title: 'Helping Out Along the Docks',
        week: 1,
        act: 'Good Start, Good Crew',
        region: 'harbor_port',
        characterTrait: 'Helping Others',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Galatians 6:2',
        scriptureLine: 'Carry each other’s burdens and make the load lighter together.',
        anchorPrayers: Object.freeze([
            'Help me notice someone who could use a hand.',
            'Grateful for neighbors who look out for us.',
            'Lord, let my kindness brighten someone’s day.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'Sunken Floodgate Plaza',
        objectiveLabel: 'Time your steps across rising tidal stones around the ancient stone Obelisk Courtyard to light 3 open floodgate braziers.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Stepping in to help without being asked turns ordinary coworkers into close friends.',
        hangoutPrompt: 'What is a small, practical way you can make someone else’s day easier this week?'
    }),
    Object.freeze({
        day: 6,
        slug: 'day-06-harbor-breather',
        title: 'Sunset Breather at the Pavilion',
        week: 1,
        act: 'Good Start, Good Crew',
        region: 'harbor_port',
        characterTrait: 'Commitment',
        mode: 'reflection',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Psalm 46:10',
        scriptureLine: 'Take a quiet breath and find your peace.',
        anchorPrayers: Object.freeze([
            'Grateful for a good week with good people.',
            'Peace & recharge before tomorrow’s voyage.',
            'Lord, thank You for carrying us this week.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Cliffside Belltower Ascent',
        objectiveLabel: 'Bounce up the rocky cliff switchbacks and sprint across crumbling stone ledges to ring the 3 Harbor Belltower beacons.',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Real commitment includes resting well so you can show up fresh for your team.',
        hangoutPrompt: 'How do you like to recharge after a busy week so you don’t burn out?'
    }),
    Object.freeze({
        day: 7,
        slug: 'day-07-channel-beacon-run',
        title: 'Co-Op Op 1: Channel Beacon Run',
        week: 1,
        act: 'Good Start, Good Crew',
        region: 'open_sea_voyage',
        characterTrait: 'Teamwork',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'navigator',
        scriptureRef: 'Ecclesiastes 4:9',
        scriptureLine: 'Two are better than one, because they have a good return for their labor.',
        anchorPrayers: Object.freeze([
            'Smooth sailing and great communication today.',
            'Grateful for teammates who have my back.',
            'Lord, bless our crew across the channel.'
        ]),
        objectiveType: 'coop_beacon',
        zoneName: 'Great Harbor Bridge & Sea Channel',
        objectiveLabel: 'Sail past the illuminated Harbor Citadel skyline through wind-boost rings with friends (or Pip the Bot) to sync the Great Bridge & Lighthouse beacons!',
        environmentMood: 'stormy_indigo',
        reflectionLine: 'Steering through open water is way more fun — and way safer — when you have a crew.',
        hangoutPrompt: 'What’s a team win you’re proud of where everyone had to play their part?'
    }),

    // =========================================================================
    // WEEK 2 (Days 8–14) — Steady & Reliable · Unlocks Builder
    // =========================================================================
    Object.freeze({
        day: 8,
        slug: 'day-08-switchback-start',
        title: 'First Climb on Switchback Ridge',
        week: 2,
        act: 'Steady & Reliable',
        region: 'mountain_ridge',
        characterTrait: 'Commitment',
        mode: 'solo',
        roleUnlocked: 'builder',
        activeRole: 'builder',
        scriptureRef: 'Luke 16:10',
        scriptureLine: 'Whoever can be trusted with very little can also be trusted with much.',
        anchorPrayers: Object.freeze([
            'One steady step at a time up the trail.',
            'Grateful for new skills to learn today.',
            'Lord, give me patience and focus.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Foothill Quarry Switchbacks',
        objectiveLabel: 'Climb the tiered stone quarry switchbacks and ride the rising timber-and-stone quarry lift past carved alpine outcrops to light 3 high quarry beacons.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Big goals are just small, steady steps stacked one after another.',
        hangoutPrompt: 'What big goal feels a lot more doable when you break it into small daily steps?'
    }),
    Object.freeze({
        day: 9,
        slug: 'day-09-bridge-planks',
        title: 'Mending the Canyon Bridge',
        week: 2,
        act: 'Steady & Reliable',
        region: 'mountain_ridge',
        characterTrait: 'Accountability',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Colossians 3:23',
        scriptureLine: 'Whatever you do, put your whole heart into doing it well.',
        anchorPrayers: Object.freeze([
            'Help me do quality work even when no one’s watching.',
            'Grateful for teammates who keep me sharp.',
            'Lord, bless the work of our hands.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Gale-Force Ridge Bridge',
        objectiveLabel: 'Cross the suspended timber ridge catwalks and stone ledges, timing your steps through crosswind gust corridors beside warm shelter braziers to light 3 ridge beacons.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Accountability means caring about the quality of your work because others will walk across it.',
        hangoutPrompt: 'How does having a friend check in on your goals help you follow through?'
    }),
    Object.freeze({
        day: 10,
        slug: 'day-10-waterfall-lookout',
        title: 'Waterfall Trail Relay',
        week: 2,
        act: 'Steady & Reliable',
        region: 'mountain_ridge',
        characterTrait: 'Efficiency',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Galatians 6:9',
        scriptureLine: 'Keep going in doing good — steady effort pays off in time.',
        anchorPrayers: Object.freeze([
            'Smart pacing and calm energy on the climb.',
            'Grateful for scenic views along the way.',
            'Lord, renew my strength when I get tired.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Alpine Waterfall Ravine',
        objectiveLabel: 'Ascend the mountain waterfall ravine using springy geyser bounce pads and temporary crumbling rock ledges to light 3 summit overlook beacons.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Pacing yourself smartly beats rushing and running out of steam halfway up.',
        hangoutPrompt: 'When a project starts feeling long, what helps you keep your momentum going?'
    }),
    Object.freeze({
        day: 11,
        slug: 'day-11-channel-buoys',
        title: 'Open Sea Buoy Check',
        week: 2,
        act: 'Steady & Reliable',
        region: 'open_sea_voyage',
        characterTrait: 'Responsibility',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Proverbs 4:25',
        scriptureLine: 'Keep your eyes ahead and steer a steady course.',
        anchorPrayers: Object.freeze([
            'Steady hands on the helm today.',
            'Grateful for clear markers on the water.',
            'Lord, keep our voyage safe and joyful.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Driftwood Channel Slalom',
        objectiveLabel: 'Weave your sailboat through anchored slalom buoy markers, drifting timber hazards, and 3 golden tailwind boost rings to ignite 3 channel markers.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Staying attentive at the helm keeps everyone aboard confident and safe.',
        hangoutPrompt: 'What’s a moment when paying attention to the details saved a group project?'
    }),
    Object.freeze({
        day: 12,
        slug: 'day-12-sandbar-delivery',
        title: 'Sandbar Cargo Run',
        week: 2,
        act: 'Steady & Reliable',
        region: 'open_sea_voyage',
        characterTrait: 'Trustworthiness',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Proverbs 11:13',
        scriptureLine: 'A trustworthy friend keeps confidences and follows through.',
        anchorPrayers: Object.freeze([
            'Help me deliver on what I promised today.',
            'Grateful for friends who trust me.',
            'Lord, give us smooth winds and kind hearts.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Tidal Sea-Arch Passage',
        objectiveLabel: 'Sail beneath sculpted stone sea arches and towering basalt spires, catching wind-boost rings along the turns to ring 3 floating bell-buoy beacons.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Finishing what you promised — even when the route takes a detour — builds rock-solid trust.',
        hangoutPrompt: 'Why does keeping small promises matter so much in friendships?'
    }),
    Object.freeze({
        day: 13,
        slug: 'day-13-breezy-crossing',
        title: 'Check-In on the Sea-Stacks',
        week: 2,
        act: 'Steady & Reliable',
        region: 'open_sea_voyage',
        characterTrait: 'Helping Others',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: 'Philippians 2:4',
        scriptureLine: 'Look out not only for your own interests, but also for the interests of others.',
        anchorPrayers: Object.freeze([
            'Grateful for neighbors across the bay.',
            'Peace & focus on the open water.',
            'Lord, help us look out for one another.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'Storm Lantern Supply Run',
        objectiveLabel: 'Navigate past floating timber supply barges and shoal warning buoys through tailwind boost gates to deliver lantern relays across 3 anchored barge stations.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'Checking in on teammates working solo reminds them they are part of a bigger crew.',
        hangoutPrompt: 'Who is someone you haven’t checked in on lately that would appreciate a quick hello?'
    }),
    Object.freeze({
        day: 14,
        slug: 'day-14-lighthouse-regatta',
        title: 'Co-Op Op 2: Lighthouse Supply Regatta',
        week: 2,
        act: 'Steady & Reliable',
        region: 'open_sea_voyage',
        characterTrait: 'Teamwork',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'builder',
        scriptureRef: '1 Corinthians 3:9',
        scriptureLine: 'We are co-workers working side by side.',
        anchorPrayers: Object.freeze([
            'Great teamwork and good laughs on the water!',
            'Grateful for crewmates who pitch in.',
            'Lord, bless our regatta and keep us united.'
        ]),
        objectiveType: 'coop_beacon',
        zoneName: 'Fogbound Lighthouse Rescue',
        objectiveLabel: 'Sail with friends (or Pip the Bot) through tailwind boost gates toward the towering Coastal Lighthouse to sync both channel beacons and ignite the Lighthouse Rescue beacon!',
        environmentMood: 'rose_dawn',
        reflectionLine: 'When everyone pulls in the same direction, even choppy water feels like an adventure.',
        hangoutPrompt: 'What makes a group feel like a real team instead of just people in the same room?'
    }),

    // =========================================================================
    // WEEK 3 (Days 15–21) — Calm Under Pressure · Unlocks Light-Bearer
    // =========================================================================
    Object.freeze({
        day: 15,
        slug: 'day-15-ridge-lanterns',
        title: 'Highland Lantern Crew',
        week: 3,
        act: 'Calm Under Pressure',
        region: 'mountain_ridge',
        characterTrait: 'Servant Leadership',
        mode: 'solo',
        roleUnlocked: 'light_bearer',
        activeRole: 'light_bearer',
        scriptureRef: 'Mark 10:43',
        scriptureLine: 'True leaders lift others up by serving first.',
        anchorPrayers: Object.freeze([
            'Calm presence and clear head today.',
            'Grateful for the chance to lead by helping.',
            'Lord, help me bring calm wherever I go.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'Misty Ruins & Windbreak Battlements',
        objectiveLabel: 'Equip the Light-Bearer role, sprint between windbreak shelters across carved battlement walls, and ride dual rising stone lifts to light 3 highland ruin lanterns.',
        environmentMood: 'rose_dawn',
        reflectionLine: 'The best leaders aren’t the loudest — they are the calmest and most helpful in the room.',
        hangoutPrompt: 'Think of a great leader you admire. What do they do when things get stressful?'
    }),
    Object.freeze({
        day: 16,
        slug: 'day-16-pine-trail-scouts',
        title: 'Clearing the Pine Switchbacks',
        week: 3,
        act: 'Calm Under Pressure',
        region: 'mountain_ridge',
        characterTrait: 'Responsibility',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Proverbs 12:24',
        scriptureLine: 'Steady, diligent hands earn real respect.',
        anchorPrayers: Object.freeze([
            'Focus and grit for today’s climb.',
            'Grateful for crisp mountain air.',
            'Lord, steady my steps on the trail.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Twin-Bridge Pine Chasm',
        objectiveLabel: 'Cross the twin-bridge pine chasm over crumbling weathered timber planks and springy updraft bounce pads beside warm lantern braziers to ignite 3 chasm summit markers.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Owning a tough task without complaining lifts the whole group’s energy.',
        hangoutPrompt: 'How do you stay positive when you get assigned a task that isn’t your favorite?'
    }),
    Object.freeze({
        day: 17,
        slug: 'day-17-bridge-supply-drop',
        title: 'Highland Supply Relay',
        week: 3,
        act: 'Calm Under Pressure',
        region: 'mountain_ridge',
        characterTrait: 'Efficiency',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Colossians 4:5',
        scriptureLine: 'Make the most of every opportunity with wisdom.',
        anchorPrayers: Object.freeze([
            'Work smart and keep a cheerful spirit.',
            'Grateful for clear trails and good rhythm.',
            'Lord, help me use my time well today.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Cascading Highland Gorge',
        objectiveLabel: 'Ascend the terraced stone switchbacks beside the cascading gorge waterfall and trigger the sliding rock-gate switch to light 3 ridge supply beacons.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Good planning lets you do more with less stress.',
        hangoutPrompt: 'What’s one distraction that usually slows you down, and how do you handle it?'
    }),
    Object.freeze({
        day: 18,
        slug: 'day-18-lookout-check',
        title: 'Encouraging the Ridge Crew',
        week: 3,
        act: 'Calm Under Pressure',
        region: 'mountain_ridge',
        characterTrait: 'Friendship',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Proverbs 16:24',
        scriptureLine: 'Kind words are sweet like honey and give fresh energy.',
        anchorPrayers: Object.freeze([
            'Help me speak words that lift people up.',
            'Grateful for friends who cheer me on.',
            'Lord, fill our crew with encouragement.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'Sunlit Coastal Bluff & Tidal Atolls',
        objectiveLabel: 'Descend the sunlit coastal ridge onto tiered coral-and-stone atolls, timing your steps across rising tidal stepping stones beneath arched palms to light 3 overlook lanterns.',
        environmentMood: 'clear_morning',
        reflectionLine: 'One genuine compliment at the right moment can fuel someone for the rest of the climb.',
        hangoutPrompt: 'What is a kind comment someone once gave you that you still remember?'
    }),
    Object.freeze({
        day: 19,
        slug: 'day-19-coral-discovery',
        title: 'Stepping into Coral Lagoon',
        week: 3,
        act: 'Calm Under Pressure',
        region: 'coral_lagoon',
        characterTrait: 'Trustworthiness',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Psalm 104:24',
        scriptureLine: 'The earth and sea are full of wonder and thoughtful design.',
        anchorPrayers: Object.freeze([
            'Grateful for beauty and calm in the lagoon.',
            'Peace & curiosity for today’s adventure.',
            'Lord, thank You for this wonderful world.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Crystal Coral Lagoon Causeways',
        objectiveLabel: 'Ride the gliding timber ferry rafts between turquoise reef islets past glowing pearl-lantern buoys to illuminate 3 crystal lagoon beacons.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Taking time to appreciate the world around you keeps your mind clear and grounded.',
        hangoutPrompt: 'What place in nature always helps you slow down and feel refreshed?'
    }),
    Object.freeze({
        day: 20,
        slug: 'day-20-reef-caretakers',
        title: 'Caring for the Reef Causeway',
        week: 3,
        act: 'Calm Under Pressure',
        region: 'coral_lagoon',
        characterTrait: 'Accountability',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Genesis 2:15',
        scriptureLine: 'Take good care of the places entrusted to you.',
        anchorPrayers: Object.freeze([
            'Help me leave every place better than I found it.',
            'Grateful for friends who care about our community.',
            'Lord, guide our hands as we care for the reef.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Sunken Reef Sanctuary & Tidepool Arches',
        objectiveLabel: 'Leap from springy bounce-coral pads and sprint across crumbling tide-bridge ledges beneath sculpted coral-stone archways to restore 3 sanctuary reef beacons.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Leaving a place cleaner and kinder than you found it is quiet leadership at its best.',
        hangoutPrompt: 'What’s one shared space (home, school, or neighborhood) you can help keep awesome?'
    }),
    Object.freeze({
        day: 21,
        slug: 'day-21-summit-relay',
        title: 'Co-Op Op 3: Summit Relay Rescue',
        week: 3,
        act: 'Calm Under Pressure',
        region: 'mountain_ridge',
        characterTrait: 'Teamwork',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'light_bearer',
        scriptureRef: 'Proverbs 17:17',
        scriptureLine: 'A friend loves at all times, and a teammate stands ready in tough moments.',
        anchorPrayers: Object.freeze([
            'Stay calm, stick together, and finish strong!',
            'Grateful for teammates I can rely on.',
            'Lord, steady our crew on the summit ridge.'
        ]),
        objectiveType: 'coop_beacon',
        zoneName: 'Summit Bell-Sanctuary & Reef Citadel',
        objectiveLabel: 'Team up with friends (or Pip the Bot) across moving ferry bridges to sync both dual-switch co-op beacons and ring the illuminated Bell-Sanctuary Citadel!',
        environmentMood: 'clear_morning',
        reflectionLine: 'Tough climbs feel half as steep when you tackle them side by side.',
        hangoutPrompt: 'When something goes wrong in a team, what’s the most helpful first reaction?'
    }),

    // =========================================================================
    // WEEK 4 (Days 22–30) — Built Together · Unlocks Peacemaker
    // =========================================================================
    Object.freeze({
        day: 22,
        slug: 'day-22-peacemaker-reef',
        title: 'Bridge-Builder of the Lagoon',
        week: 4,
        act: 'Built Together',
        region: 'coral_lagoon',
        characterTrait: 'Servant Leadership',
        mode: 'solo',
        roleUnlocked: 'peacemaker',
        activeRole: 'peacemaker',
        scriptureRef: 'Matthew 5:9',
        scriptureLine: 'Blessed are the peacemakers who bring people together.',
        anchorPrayers: Object.freeze([
            'Help me listen first and bring people together.',
            'Grateful for diverse personalities on our team.',
            'Lord, make me a builder of peace today.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'Coral Sandbar Causeway',
        objectiveLabel: 'Equip the Peacemaker role and cross the expanded sandbar causeways, bamboo nipa pavilions, and tidal stepping bridges to light 3 wide-spaced lagoon beacons.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Listening carefully before speaking is one of the strongest leadership skills you can build.',
        hangoutPrompt: 'How do you help two friends find common ground when they disagree?'
    }),
    Object.freeze({
        day: 23,
        slug: 'day-23-kelp-garden-run',
        title: 'Lanterns in the Kelp Garden',
        week: 4,
        act: 'Built Together',
        region: 'coral_lagoon',
        characterTrait: 'Helping Others',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'Romans 12:10',
        scriptureLine: 'Be devoted to one another in friendship and honor each other.',
        anchorPrayers: Object.freeze([
            'Kindness and patience with everyone I meet.',
            'Grateful for the underwater glow of the reef.',
            'Lord, bless our community with unity.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Star-Lantern Pier & Outrigger Cove',
        objectiveLabel: 'Ride moving bamboo ferry rafts beneath festive bunting arches and glowing star-lanterns to reach 3 distant reef-headland beacons.',
        environmentMood: 'clear_morning',
        reflectionLine: 'Making sure nobody gets left behind turns a fast group into a great community.',
        hangoutPrompt: 'How can you make sure quieter people in a group feel heard and included?'
    }),
    Object.freeze({
        day: 24,
        slug: 'day-24-golden-lagoon',
        title: 'Golden Tide Supply Drop',
        week: 4,
        act: 'Built Together',
        region: 'coral_lagoon',
        characterTrait: 'Commitment',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'Proverbs 22:1',
        scriptureLine: 'A good name and steady character are worth more than gold.',
        anchorPrayers: Object.freeze([
            'Stay steady and finish strong this week.',
            'Grateful for how far we’ve come since Day 1.',
            'Lord, keep our hearts glad and generous.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Tidepool Stone Terraces',
        objectiveLabel: 'Launch off springy reef bounce pads, cross crumbling bamboo catwalks, and pass sculpted coral-stone archways to light 3 sunlit tidepool terrace beacons.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Showing up consistently for 24 days proves how much small daily habits add up.',
        hangoutPrompt: 'What habit have you stuck with lately that you’re genuinely proud of?'
    }),
    Object.freeze({
        day: 25,
        slug: 'day-25-coral-arch-celebration',
        title: 'Lagoon Crew Check-In',
        week: 4,
        act: 'Built Together',
        region: 'coral_lagoon',
        characterTrait: 'Friendship',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: '1 Thessalonians 5:11',
        scriptureLine: 'Encourage one another and build each other up.',
        anchorPrayers: Object.freeze([
            'Grateful for laughs and memories with friends.',
            'Peace & joy as we head toward Sunspire Town.',
            'Lord, thank You for good community.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'Lower Heritage Stone Steps',
        objectiveLabel: 'Climb the wide coral-stone switchbacks, ride twin rising quarry lifts, and stroll coconut-lined terraces to greet your crew at 3 heritage overlooks.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Celebrating other people’s wins makes every friendship stronger.',
        hangoutPrompt: 'Who deserves a shout-out this week for something awesome they did?'
    }),
    Object.freeze({
        day: 26,
        slug: 'day-26-market-terraces',
        title: 'Setting Up Sunspire Market',
        week: 4,
        act: 'Built Together',
        region: 'spire_terraces',
        characterTrait: 'Efficiency',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'Acts 2:46',
        scriptureLine: 'They shared meals together with glad and generous hearts.',
        anchorPrayers: Object.freeze([
            'Team spirit and smooth setup in the plaza!',
            'Grateful for shared meals and welcoming tables.',
            'Lord, bless our hillside town and guests.'
        ]),
        objectiveType: 'repair_supplies',
        zoneName: 'Windward Belfry Ramparts',
        objectiveLabel: 'Sprint through crosswind gust corridors, shelter behind carved coral-stone windbreaks, and light 3 glowing star-lantern belfry rampart beacons.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Hospitality is making room at the table so everyone feels right at home.',
        hangoutPrompt: 'What is your favorite food or activity to share when hanging out with friends?'
    }),
    Object.freeze({
        day: 27,
        slug: 'day-27-amphitheater-bells',
        title: 'Plaza Chimes & Banners',
        week: 4,
        act: 'Built Together',
        region: 'spire_terraces',
        characterTrait: 'Responsibility',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'Psalm 100:2',
        scriptureLine: 'Serve with gladness and bring joyful energy.',
        anchorPrayers: Object.freeze([
            'Bring good energy to the people around me.',
            'Grateful for music, laughter, and teamwork.',
            'Lord, let our joy ring across the harbor.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'Twin Waterfall Terraces',
        objectiveLabel: 'Cross terraced aqueduct bridges beside foaming twin waterfalls and time the sliding floodgate span to chime 3 sunlit summit beacons.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'A joyful attitude is contagious — it turns chores into celebrations.',
        hangoutPrompt: 'What song or playlist immediately puts you in a good mood when working on a task?'
    }),
    Object.freeze({
        day: 28,
        slug: 'day-28-four-roles-plaza',
        title: 'All Four Roles on the Terrace',
        week: 4,
        act: 'Built Together',
        region: 'spire_terraces',
        characterTrait: 'Accountability',
        mode: 'solo',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: '1 Corinthians 12:12',
        scriptureLine: 'Many different strengths, one great team.',
        anchorPrayers: Object.freeze([
            'Grateful for the different talents in our crew.',
            'Help me appreciate what others bring to the table.',
            'Lord, unite our strengths for the finale.'
        ]),
        objectiveType: 'mist_trails',
        zoneName: 'Fiesta Courtyard & Nipa Promenade',
        objectiveLabel: 'Leap across multi-tier bamboo nipa pavilions, festive bunting spans, and springy courtyard bounce pads to light 3 elevated watch-deck beacons.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Nobody has to be great at everything — great teams shine because everyone brings something different.',
        hangoutPrompt: 'Which of the four crew roles (Navigator, Builder, Light-Bearer, Peacemaker) fits your personality best?'
    }),
    Object.freeze({
        day: 29,
        slug: 'day-29-gratitude-terrace',
        title: 'Golden Hour at the Amphitheater',
        week: 4,
        act: 'Built Together',
        region: 'spire_terraces',
        characterTrait: 'Servant Leadership',
        mode: 'reflection',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'Philippians 1:6',
        scriptureLine: 'Good work begun with care grows into something lasting.',
        anchorPrayers: Object.freeze([
            'Grateful for every friend who walked this month with me.',
            'Peace & excitement for tomorrow’s finale.',
            'Lord, thank You for a wonderful journey.'
        ]),
        objectiveType: 'calm_squall',
        zoneName: 'High Spire Ascent Gauntlet',
        objectiveLabel: 'Ascend rising stone lifts, sprint across crumbling cliff bridges, and pause by windbreak braziers along panoramic coconut-lined ridges to light 3 gratitude beacons.',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'Looking back from the summit shows how much steady kindness and teamwork can build in 30 days.',
        hangoutPrompt: 'What is one highlight from this past month that you’re really thankful for?'
    }),
    Object.freeze({
        day: 30,
        slug: 'day-30-sunspire-finale',
        title: 'Grand Co-Op Finale: Light the Sunspire',
        week: 4,
        act: 'Built Together',
        region: 'spire_terraces',
        characterTrait: 'Teamwork',
        mode: 'coop',
        roleUnlocked: null,
        activeRole: 'peacemaker',
        scriptureRef: 'Ecclesiastes 4:9 · Proverbs 27:17',
        scriptureLine: 'Two are better than one — together we sharpen and lift each other up.',
        anchorPrayers: Object.freeze([
            'Grateful for this awesome crew and 30 days together!',
            'Peace, joy, and friendship into the new month.',
            'Lord, bless our teamwork as we light the Sunspire!'
        ]),
        objectiveType: 'coop_beacon',
        zoneName: 'Sunspire Grand Sanctuary & Fiesta Citadel',
        objectiveLabel: 'Team up with friends (or Pip the Bot) along the fiesta-lit causeway, moving ferry, and rising lifts to sync both Co-Op switches and ignite the Sunspire Grand Sanctuary!',
        environmentMood: 'golden_sunrise',
        reflectionLine: 'You showed up, helped others, stayed dependable, and built something awesome together. Happy Day 30!',
        hangoutPrompt: 'What’s one teamwork or friendship habit from Dawnbreak you want to keep going next month?'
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

function buildKeepsakeCard({ displayName = 'Friend', unlockedAt = null, completedCount = 0, unlockedRoles = [], pulseSummary = null } = {}) {
    const unlocked = completedCount >= SEASON_TOTAL_DAYS;
    const card = {
        unlocked,
        title: 'January 2027 Dawnbreak Keepsake',
        subtitle: 'Season 1: Dawnbreak: Harbor Crew — 30-Day Archipelago Adventure',
        recipientName: String(displayName || 'Friend').slice(0, 24),
        scriptureRef: SEASON_ANCHOR_SCRIPTURE,
        scriptureLine: 'Two are better than one — as iron sharpens iron, good friends lift each other up.',
        rolesEarned: Array.isArray(unlockedRoles) ? unlockedRoles : ['navigator'],
        unlockedAt: unlocked ? (unlockedAt || null) : null,
        badgeLabel: unlocked ? '🌅 Golden Sunrise Finisher' : `🌅 ${completedCount} / ${SEASON_TOTAL_DAYS} Days`
    };
    if (pulseSummary && typeof pulseSummary === 'object') {
        card.pulseSummary = {
            totalPoints: Number(pulseSummary.totalPoints) || 0,
            maxPoints: Number(pulseSummary.maxPoints) || 4500,
            topMatches: Number(pulseSummary.topMatches) || 0,
            daysAnswered: Number(pulseSummary.daysAnswered) || 0,
            answersCount: Number(pulseSummary.answersCount) || 0
        };
    }
    return card;
}

// ============================================================================
// v217 — Family Feud–Style "Community Pulse" Survey Game (90 Prompts × 4 Choices)
// 100% International English, zero Taglish, zero free text stored on server.
// ============================================================================
const PULSE_BASELINE_COUNTS = Object.freeze([42, 28, 18, 12]);
const PULSE_RANK_POINTS = Object.freeze([50, 30, 20, 10]);
const PULSE_PASTORAL_NOTE = 'Community Survey Game — see how your crew thinks! Never a holiness score.';

const DAWNBREAK_PULSE_PROMPTS = Object.freeze({
    1: Object.freeze([
        Object.freeze({
            q: 'You leaped across the first lantern dock gap! Who is one friend you are grateful to walk alongside this week?',
            c: Object.freeze(['A teammate who checks in', 'A friend who listens well', 'Someone who brings good laughs', 'A mentor who cheers me on'])
        }),
        Object.freeze({
            q: 'Lighting the breakwater bollard takes steady footing. How can you make a newcomer feel welcome on Day 1?',
            c: Object.freeze(['Greet them by name first', 'Invite them into the group', 'Share what I know kindly', 'Save them a seat nearby'])
        }),
        Object.freeze({
            q: 'North Harbor Beacon is lit! What kind of friend do you want to be as this 30-day voyage begins?',
            c: Object.freeze(['Warm and easy to talk to', 'Dependable when it counts', 'Quick to cheer others on', 'Patient and quick to forgive'])
        })
    ]),
    2: Object.freeze([
        Object.freeze({
            q: 'You checked the West Gorge sluice beside the rapids! What small task can you own today without waiting to be asked?',
            c: Object.freeze(['Finish a chore early', 'Follow up on a promise', 'Tidy up a shared space', 'Prep supplies for my group'])
        }),
        Object.freeze({
            q: 'Stepping onto a moving timber barge takes balance. How do you stay responsible when your schedule starts shifting?',
            c: Object.freeze(['Write down my top 3 priorities', 'Communicate early with my crew', 'Handle one step at a time', 'Protect buffer time on my calendar'])
        }),
        Object.freeze({
            q: 'You crossed the roaring waterfall overlook! Why does owning the small details protect the whole team?',
            c: Object.freeze(['Prevents surprises later', 'Builds quiet trust fast', 'Makes everyone’s load lighter', 'Sets a steady tone for newcomers'])
        })
    ]),
    3: Object.freeze([
        Object.freeze({
            q: 'Nice climb up the tiered cargo crates! What simple habit helps you start big projects without getting stuck?',
            c: Object.freeze(['Break it into 5-minute steps', 'Clear my desk before starting', 'Tackle the toughest part first', 'Set a 15-minute focus timer'])
        }),
        Object.freeze({
            q: 'Crossing the elevated timber catwalk takes a clean route. What distraction slows your week down most?',
            c: Object.freeze(['Endless scrolling between tasks', 'Saying yes to too many things', 'Switching tasks too often', 'Waiting for the perfect mood'])
        }),
        Object.freeze({
            q: 'You rode the crane lift to the high overlook! How does smart planning free up time for the people you love?',
            c: Object.freeze(['Less last-minute stress', 'More energy to be present', 'Room to help a friend out', 'Space for unhurried meals together'])
        })
    ]),
    4: Object.freeze([
        Object.freeze({
            q: 'You climbed the stone stairway onto the fortress ramparts! What makes someone’s word feel rock-solid to you?',
            c: Object.freeze(['They keep small promises', 'They tell the truth gently', 'They show up when they say', 'They own mistakes without excuses'])
        }),
        Object.freeze({
            q: 'Timing your sprint through the crosswind gust took patience. How do you stay trustworthy under pressure?',
            c: Object.freeze(['Be honest if I need help', 'Never cut corners on quality', 'Keep calm and follow through', 'Update my team before delays grow'])
        }),
        Object.freeze({
            q: 'The East Sea-Gate torch is blazing! What is one promise you want to keep faithfully this week?',
            c: Object.freeze(['Show up on time for my group', 'Keep a friend’s confidence', 'Finish what I committed to', 'Check in on someone I promised to call'])
        })
    ]),
    5: Object.freeze([
        Object.freeze({
            q: 'You timed the tidal stones to light the West Brazier! Who around you might be carrying a heavy load quietly today?',
            c: Object.freeze(['A busy family member', 'A friend under deadline stress', 'Someone sitting alone', 'A volunteer who rarely asks for help'])
        }),
        Object.freeze({
            q: 'The ancient obelisk plaza glows across the tide. What is one practical kindness you can offer without being asked?',
            c: Object.freeze(['Send an encouraging note', 'Lend a hand with cleanup', 'Share a snack or coffee', 'Carry something heavy for them'])
        }),
        Object.freeze({
            q: 'All three courtyard braziers shine bright! How does helping someone else change your own outlook?',
            c: Object.freeze(['Shifts focus off my worries', 'Turns teammates into close friends', 'Brings real joy and peace', 'Reminds me we are in this together'])
        })
    ]),
    6: Object.freeze([
        Object.freeze({
            q: 'Great spring bounce up to the cliff switchback! What helps you bounce back when a week feels tiring?',
            c: Object.freeze(['Taking a real screen-free rest', 'Talking it out with a friend', 'Remembering why I started', 'Stepping outside for fresh air'])
        }),
        Object.freeze({
            q: 'Crossing the crumbling cliff ledges rewards steady momentum. How do you stay committed after the excitement fades?',
            c: Object.freeze(['Keep a sustainable daily rhythm', 'Celebrate small progress wins', 'Ask a teammate to check in', 'Focus on one faithful step today'])
        }),
        Object.freeze({
            q: 'You rang the Harbor Belltower high above the bay! How will you recharge well tonight before tomorrow’s sea voyage?',
            c: Object.freeze(['Get solid sleep and unplug', 'Spend unhurried time in gratitude', 'Prep calmly for tomorrow', 'Enjoy a quiet meal with loved ones'])
        })
    ]),
    7: Object.freeze([
        Object.freeze({
            q: 'Your sailboat hit the West Bridge Buoy under the Citadel skyline! What makes teamwork feel effortless on the water?',
            c: Object.freeze(['Clear, kind communication', 'Everyone knowing their role', 'Cheering each other’s moves', 'Trusting each other under pressure'])
        }),
        Object.freeze({
            q: 'Syncing both bridge beacons takes two hands on deck. How can you back up a teammate who is stretched thin?',
            c: Object.freeze(['Step in to cover a gap', 'Listen and problem-solve together', 'Bring calm, positive energy', 'Take one task off their plate'])
        }),
        Object.freeze({
            q: 'Week 1 Sea Channel complete! What is one friendship or crew habit from Week 1 you are carrying into Week 2?',
            c: Object.freeze(['Showing up warmly every day', 'Following through on my part', 'Looking out for my crewmates', 'Celebrating small wins together'])
        })
    ]),
    8: Object.freeze([
        Object.freeze({
            q: 'You cleared the lower stone quarry switchbacks! What big goal feels lighter when you take it one steady ledge at a time?',
            c: Object.freeze(['A tough school or work milestone', 'Building a healthy daily routine', 'Learning a brand-new skill', 'Finishing a creative community project'])
        }),
        Object.freeze({
            q: 'Riding the rising timber quarry lift rewards patience. How do you stay committed when progress feels slower than expected?',
            c: Object.freeze(['Focus on today’s next step', 'Track small wins along the way', 'Remind myself who I am building for', 'Ask a friend for encouragement'])
        }),
        Object.freeze({
            q: 'High Quarry Summit Beacon is lit! What steady Builder habit will you practice for your crew this week?',
            c: Object.freeze(['Show up prepared and on time', 'Finish small jobs with care', 'Offer sturdy help when needed', 'Leave tools and spaces ready for others'])
        })
    ]),
    9: Object.freeze([
        Object.freeze({
            q: 'You steadied yourself beside the warm shelter brazier on the ridge! Who is a friend you can invite to check in on your goals?',
            c: Object.freeze(['A trusted group teammate', 'A close friend who keeps it real', 'A mentor who cheers me on', 'A family member I respect'])
        }),
        Object.freeze({
            q: 'Crossing the gale-force ridge bridge requires solid planks. Why does doing quality work matter even when nobody is watching?',
            c: Object.freeze(['Others will rely on what I build', 'It strengthens my own integrity', 'It brings quiet pride and peace', 'Good habits carry into big moments'])
        }),
        Object.freeze({
            q: 'All three ridge bridge beacons shine bright! How can you kindly encourage a teammate to follow through on their word too?',
            c: Object.freeze(['Ask how their week is going', 'Celebrate their steady effort', 'Offer to tackle a step together', 'Send a cheerful mid-week reminder'])
        })
    ]),
    10: Object.freeze([
        Object.freeze({
            q: 'Nice launch off the alpine geyser pad beside the waterfall! What smart routine gives you fresh energy mid-week?',
            c: Object.freeze(['A short walk outdoors', 'Drinking water and taking real breaks', 'Clearing my top task early', 'Listening to uplifting music'])
        }),
        Object.freeze({
            q: 'Sprinting across crumbling ravine ledges rewards clean timing. What helps you pace yourself instead of rushing and burning out?',
            c: Object.freeze(['Set realistic blocks of focus', 'Say no to extra distractions', 'Pause for a calm breath first', 'Protect a steady evening wind-down'])
        }),
        Object.freeze({
            q: 'You reached the Alpine Waterfall Summit! Which single step today will move your most important task forward fastest?',
            c: Object.freeze(['Finish the draft or outline', 'Send the message I put off', 'Organize my next three steps', 'Ask for quick feedback from a friend'])
        })
    ]),
    11: Object.freeze([
        Object.freeze({
            q: 'Clean turn around the driftwood slalom buoy! What is one detail on your plate this week that deserves your full attention?',
            c: Object.freeze(['Double-checking my schedule', 'Following up on a team assignment', 'Keeping my shared space neat', 'Preparing thoughtfully for a gathering'])
        }),
        Object.freeze({
            q: 'Catching a golden tailwind ring keeps your sailboat nimble. How do you spot and steer around avoidable obstacles early?',
            c: Object.freeze(['Look ahead at my week on Sunday', 'Ask clarifying questions early', 'Leave buffer time before deadlines', 'Review lessons from last week'])
        }),
        Object.freeze({
            q: 'All three driftwood channel markers are blazing! How does staying attentive at the helm help your whole crew relax?',
            c: Object.freeze(['Prevents last-minute scrambles', 'Shows people they can count on me', 'Keeps the whole voyage smooth', 'Gives everyone space to enjoy the ride'])
        })
    ]),
    12: Object.freeze([
        Object.freeze({
            q: 'You sailed right beneath the first sculpted sea arch! Why do small kept promises build such deep trust over time?',
            c: Object.freeze(['Consistency speaks louder than hype', 'Friends feel safe leaning on you', 'Trust grows brick by brick', 'Actions prove people truly matter'])
        }),
        Object.freeze({
            q: 'Weaving past towering basalt spires takes a steady hand. How do you handle a detour without giving up on what you promised?',
            c: Object.freeze(['Communicate the update honestly', 'Find a practical backup route', 'Stay calm and finish the job', 'Ask a crewmate to help adjust the plan'])
        }),
        Object.freeze({
            q: 'All three sea-arch bell buoys are ringing! What promise to a friend or family member can you follow through on today?',
            c: Object.freeze(['Return something I borrowed', 'Keep a time commitment', 'Follow through on a favor', 'Send the photo or note I promised'])
        })
    ]),
    13: Object.freeze([
        Object.freeze({
            q: 'First storm lantern delivered to the anchored supply barge! Who in your circle works quietly behind the scenes and deserves a thank-you?',
            c: Object.freeze(['A parent or family caretaker', 'A quiet volunteer or helper', 'A teammate who always sets up', 'A teacher or coach who stays late'])
        }),
        Object.freeze({
            q: 'Weaving past shoal warning buoys protects the whole convoy. How can you look out for a teammate before they even ask for help?',
            c: Object.freeze(['Notice when their hands are full', 'Share helpful notes or supplies', 'Check in when they seem quiet', 'Offer a ride or extra hand early'])
        }),
        Object.freeze({
            q: 'Every supply barge station is warmly lit! Who is one friend you can send a quick check-in message to right after this run?',
            c: Object.freeze(['Someone I have not seen lately', 'A friend going through a busy week', 'A teammate from my group', 'A family member who would love a hello'])
        })
    ]),
    14: Object.freeze([
        Object.freeze({
            q: 'You synced the West Fog-Channel Beacon beneath the sweeping lighthouse beam! What makes a partner easy to coordinate with in tough moments?',
            c: Object.freeze(['Calm voice and clear signals', 'Listening before reacting', 'Willingness to adjust together', 'Keeping a sense of humor handy'])
        }),
        Object.freeze({
            q: 'Both channel switches are locked in tandem! How can you celebrate a teammate’s contribution when you finish something together?',
            c: Object.freeze(['Give them specific credit', 'Share a warm high-five or note', 'Highlight their strength to others', 'Treat them to a favorite snack or drink'])
        }),
        Object.freeze({
            q: 'Fogbound Lighthouse Rescue complete! What steady Week 2 habit will you bring into Week 3’s challenges?',
            c: Object.freeze(['Steady daily follow-through', 'Checking in on teammates early', 'Keeping calm hands at the helm', 'Encouraging partners after every win'])
        })
    ]),
    15: Object.freeze([
        Object.freeze({
            q: 'You ducked behind the stone battlement shelter just as the highland wind surged! What keeps your tone calm when a group gets stressed?',
            c: Object.freeze(['Slowing down my breathing first', 'Listening before offering solutions', 'Speaking with steady warmth', 'Focusing on what we can solve now'])
        }),
        Object.freeze({
            q: 'Riding the twin stone lifts through the misty ruins unlocks the Light-Bearer role. How can you bring clarity into a confusing situation today?',
            c: Object.freeze(['Summarize the next clear step', 'Ask one helpful question', 'Share a calm word of reassurance', 'Put the key details in one short note'])
        }),
        Object.freeze({
            q: 'Highland Ruins Parapet Lantern is shining! What does servant leadership look like in your everyday circle this week?',
            c: Object.freeze(['Handling unglamorous tasks gladly', 'Making space for quieter voices', 'Checking that everyone feels supported', 'Leading by example before delegating'])
        })
    ]),
    16: Object.freeze([
        Object.freeze({
            q: 'Nice leap off the pine-chasm updraft pad! When a task feels intimidating at first, how do you build momentum right away?',
            c: Object.freeze(['Tackle the smallest five-minute piece', 'Set a cheerful timer and begin', 'Ask a friend to work alongside me', 'Write down the very first action'])
        }),
        Object.freeze({
            q: 'Sprinting cleanly over weathered chasm planks takes real presence of mind. How do you stay focused when a task is not your favorite?',
            c: Object.freeze(['Remember who benefits from it', 'Put away my phone for one block', 'Keep a grateful attitude as I go', 'Pair it with a good playlist or break'])
        }),
        Object.freeze({
            q: 'Twin-Bridge Pine Chasm summit lit! What tough responsibility can you step up and own smoothly before anyone has to ask?',
            c: Object.freeze(['Resetting a shared space', 'Finishing a tricky study or work item', 'Following up on an open group task', 'Welcoming and guiding new arrivals'])
        })
    ]),
    17: Object.freeze([
        Object.freeze({
            q: 'You triggered the sliding rock gate beside the roaring gorge waterfall! What small system saves you the most stress on busy days?',
            c: Object.freeze(['Writing down my top three priorities', 'Prepping what I need the night before', 'Batching messages at set times', 'Keeping a single simple checklist'])
        }),
        Object.freeze({
            q: 'Climbing the terraced gorge switchbacks shows how smart timing beats frantic rushing. Which distraction will you gently pause today?',
            c: Object.freeze(['Endless scrolling between tasks', 'Checking notifications every minute', 'Switching tabs before finishing one thing', 'Saying yes to unplanned detours'])
        }),
        Object.freeze({
            q: 'Waterfall Crest Summit Beacon is glowing! How does organizing your time well free you up to show up better for friends?',
            c: Object.freeze(['I arrive present instead of frazzled', 'I have margin to help someone in need', 'I keep promises without rushing', 'I can listen deeply without clock-watching'])
        })
    ]),
    18: Object.freeze([
        Object.freeze({
            q: 'You timed the rising tidal stepping stones across the sunlit coastal bluff! What kind phrase from a friend recently lifted your spirits?',
            c: Object.freeze(['Someone noticing my quiet effort', 'A friend saying they are glad I came', 'Encouragement before a tough moment', 'A simple thank-you for being reliable'])
        }),
        Object.freeze({
            q: 'Pausing beneath the arched palms on the lagoon bluff brings fresh air. Who around you could use a genuine word of encouragement today?',
            c: Object.freeze(['A friend carrying a heavy week', 'A family member who works hard', 'A teammate trying something new', 'Someone waiting on big news'])
        }),
        Object.freeze({
            q: 'Coastal Ridge Horizon Beacon is bright! How can you make your encouragement specific and heartfelt instead of generic?',
            c: Object.freeze(['Name one exact strength I saw', 'Thank them for how they helped others', 'Send a short sincere voice or text note', 'Tell them in person with a warm smile'])
        })
    ]),
    19: Object.freeze([
        Object.freeze({
            q: 'Smooth glide aboard the turquoise lagoon ferry raft past the pearl-lantern buoys! What spot in nature always helps your mind unwind?',
            c: Object.freeze(['Watching waves along the water', 'Sitting under leafy trees outdoors', 'Catching a quiet sunrise or sunset', 'Walking a breezy hillside trail'])
        }),
        Object.freeze({
            q: 'Stepping between crystal reef islets rewards curiosity and wonder. What ordinary beauty around you are you grateful for right now?',
            c: Object.freeze(['Warm light and fresh air', 'Laughter shared with good friends', 'A quiet moment to breathe deeply', 'Good food and a welcoming table'])
        }),
        Object.freeze({
            q: 'Crystal Lagoon Sanctuary Islet is illuminated! How does taking a brief pause for gratitude steady your perspective in a busy week?',
            c: Object.freeze(['Shrinks minor worries back to size', 'Reminds me of what truly matters', 'Sparks fresh patience and joy', 'Helps me notice blessings already here'])
        })
    ]),
    20: Object.freeze([
        Object.freeze({
            q: 'Awesome spring off the bounce-coral pad beneath the carved reef archway! Which shared space in your life can you help care for this week?',
            c: Object.freeze(['Our home kitchen or living room', 'A classroom, desk, or study lounge', 'A neighborhood park or gathering spot', 'Our youth hangout room after events'])
        }),
        Object.freeze({
            q: 'Crossing the crumbling tide-bridge ledges shows how fragile ecosystems and communities need steady caretakers. What small act leaves a place better?',
            c: Object.freeze(['Tidying up even what I did not drop', 'Returning gear neatly after use', 'Welcoming newcomers warmly', 'Saving water and energy thoughtfully'])
        }),
        Object.freeze({
            q: 'Sunken Reef Heart Sanctuary restored! Why is quiet stewardship when nobody is clapping such a powerful mark of maturity?',
            c: Object.freeze(['It proves care comes from the heart', 'It inspires others without lecturing', 'It keeps shared spaces thriving for all', 'It builds habits that last a lifetime'])
        })
    ]),
    21: Object.freeze([
        Object.freeze({
            q: 'You crossed the moving reef ferry bridge to sync the first Co-Op Citadel switch! When pressure hits a team, what is your best first reaction?',
            c: Object.freeze(['Stay calm and check on my partner', 'Clarify the shared goal together', 'Look for the next workable step', 'Encourage everyone before troubleshooting'])
        }),
        Object.freeze({
            q: 'Both dual-switch reef beacons are humming in harmony! How do you help a teammate feel safe speaking up when something feels off?',
            c: Object.freeze(['Thank them for flagging it early', 'Listen without interrupting or blaming', 'Solve the hurdle side by side', 'Invite their honest thoughts before deciding'])
        }),
        Object.freeze({
            q: 'Summit Bell-Sanctuary Citadel rings out across Week 3! What calm-under-pressure habit will you carry into Week 4’s finale?',
            c: Object.freeze(['Bringing steady peace into tense moments', 'Encouraging teammates along steep climbs', 'Serving gladly alongside my crew', 'Listening well before jumping in'])
        })
    ]),
    22: Object.freeze([
        Object.freeze({
            q: 'You arrived at the West Nipa Resting Hut across the sandbar causeway! As a Peacemaker, what helps two teammates hear each other when they disagree?',
            c: Object.freeze(['Listening calmly to both sides first', 'Naming what both people care about', 'Suggesting a respectful next step', 'Giving everyone a cool-down breather'])
        }),
        Object.freeze({
            q: 'Tidal bridges link separate sandbars into one lively lagoon. What small gesture bridges distance between different friend circles?',
            c: Object.freeze(['Inviting someone new to sit together', 'Learning people’s names and stories', 'Sharing credit generously across groups', 'Connecting two friends with shared interests'])
        }),
        Object.freeze({
            q: 'North Lagoon Peace Causeway is glowing bright! Why does true peacemaking take courage rather than just avoiding tough topics?',
            c: Object.freeze(['Honest kindness heals deeper than silence', 'It protects trust before hurt grows', 'It keeps the whole crew walking in unity', 'It turns tension into stronger understanding'])
        })
    ]),
    23: Object.freeze([
        Object.freeze({
            q: 'You glided by bamboo ferry raft to the West Outrigger Headland! How can you notice when a quieter teammate has a great idea to share?',
            c: Object.freeze(['Pause and ask for their perspective', 'Give them space without interrupting', 'Affirm their insight in front of the group', 'Check in one-on-one after the huddle'])
        }),
        Object.freeze({
            q: 'Star-lanterns glow brightest when strung together along the cove pier. What makes a community space feel genuinely welcoming from the moment someone arrives?',
            c: Object.freeze(['A warm greeting and eye contact', 'Making room at the table right away', 'Explaining what is happening clearly', 'Introducing them to a friendly buddy'])
        }),
        Object.freeze({
            q: 'North Lantern Cove Sanctuary lit! Who is one person in your week who could use an encouraging check-in message today?',
            c: Object.freeze(['A friend carrying a heavy workload', 'Someone who has been quiet lately', 'A mentor or helper I want to thank', 'A newcomer finding their footing'])
        })
    ]),
    24: Object.freeze([
        Object.freeze({
            q: 'You vaulted onto the West Coral Arch Terrace! Showing up faithfully for 24 days takes steady grit. Which daily habit has helped you grow most recently?',
            c: Object.freeze(['Starting tasks early instead of rushing', 'Keeping promises even when tired', 'Taking a calm pause before reacting', 'Showing gratitude at the end of each day'])
        }),
        Object.freeze({
            q: 'Crumbling bamboo catwalks reward nimble, focused footing. How do you stay committed to a long goal when initial excitement wears off?',
            c: Object.freeze(['Break big milestones into small steps', 'Check in with an encouraging friend', 'Remember why the goal matters to others', 'Celebrate showing up on ordinary days'])
        }),
        Object.freeze({
            q: 'North Tidepool Sanctuary Terrace gleams in golden sunrise! What makes a good reputation worth far more than quick applause?',
            c: Object.freeze(['People feel safe counting on you', 'It lasts long after one event ends', 'It reflects steady character in private', 'It opens doors to serve more people'])
        })
    ]),
    25: Object.freeze([
        Object.freeze({
            q: 'You climbed the coral-stone switchbacks to the West Heritage Terrace! Who on your team or in your circle deserves a genuine shout-out this week?',
            c: Object.freeze(['Someone serving quietly behind the scenes', 'A friend who kept spirits light and joyful', 'A teammate who stepped up in a pinch', 'A leader who made everyone feel seen'])
        }),
        Object.freeze({
            q: 'Twin quarry lifts raise heavy stones smoothly together. Why does celebrating a teammate’s win make the whole community stronger?',
            c: Object.freeze(['Joy multiplies when nobody competes for credit', 'It shows people their effort is truly seen', 'It builds trust for bigger projects ahead', 'It inspires newer members to step forward'])
        }),
        Object.freeze({
            q: 'Upper Heritage Overlook unlocked beneath the coconut palms! What favorite memory from walking with friends has encouraged you lately?',
            c: Object.freeze(['Laughing through an unexpected hiccup', 'Finishing a tricky project side by side', 'Sharing a simple meal after hard work', 'Having an honest talk that lifted my heart'])
        })
    ]),
    26: Object.freeze([
        Object.freeze({
            q: 'You crossed the windward gust corridor to the West Shelter Bastion! What turns a busy setup day into warm hospitality for guests?',
            c: Object.freeze(['Preparing details before people arrive', 'Welcoming newcomers with relaxed warmth', 'Sharing tasks cheerfully so nobody burns out', 'Keeping smiles brighter than the stress'])
        }),
        Object.freeze({
            q: 'Carved coral-stone shelters keep star-lanterns burning steady in coastal breezes. What healthy boundary protects your energy so you can serve gladly?',
            c: Object.freeze(['Asking for help when a load gets heavy', 'Protecting real rest and sleep', 'Focusing on one clear task at a time', 'Taking quiet pauses to recharge'])
        }),
        Object.freeze({
            q: 'North Windward Belfry Plaza shines across Sunspire Town! What is your favorite way to make guests feel right at home?',
            c: Object.freeze(['Sharing good food and warm conversation', 'Introducing them to friendly faces', 'Listening curiously to their story', 'Remembering their name next time we meet'])
        })
    ]),
    27: Object.freeze([
        Object.freeze({
            q: 'You crossed the aqueduct spillway beside the foaming twin waterfalls! How does a joyful attitude shift the atmosphere during routine chores?',
            c: Object.freeze(['It lifts energy for everyone nearby', 'It turns tedious work into fellowship', 'It reminds us we are building something good', 'It helps time fly with real laughter'])
        }),
        Object.freeze({
            q: 'Timing the sliding floodgate bridge takes patient rhythm. When plans run behind schedule, what helps you stay upbeat and helpful?',
            c: Object.freeze(['Focus on what we can still do well', 'Offer a calm smile instead of panic', 'Jump in where the bottleneck is', 'Keep everyone updated clearly and kindly'])
        }),
        Object.freeze({
            q: 'Twin Falls Summit Chimes ring across the coast! What simple thing instantly brings gratitude and gladness to your day?',
            c: Object.freeze(['Good music and fresh coastal air', 'Encouraging moments with close friends', 'Seeing someone else smile because I helped', 'A warm drink and a peaceful morning'])
        })
    ]),
    28: Object.freeze([
        Object.freeze({
            q: 'You reached the West Nipa Market Pavilion along the Fiesta Promenade! Which of the four crew roles feels most natural to how you serve others?',
            c: Object.freeze(['Navigator — mapping clear paths ahead', 'Builder — organizing and getting things done', 'Light-Bearer — bringing calm clarity and warmth', 'Peacemaker — uniting hearts and cheering everyone on'])
        }),
        Object.freeze({
            q: 'Multi-tier pavilions and fiesta bunting shine because many hands pitch in. How do you appreciate teammates whose strengths differ from yours?',
            c: Object.freeze(['Ask to learn from what they do best', 'Trust them to lead in their sweet spot', 'Thank them specifically for their unique gift', 'Pair up so our strengths cover each other'])
        }),
        Object.freeze({
            q: 'Upper Promenade Bell-Post is lit for the festival! Why is accountability sweeter when shared among trusted friends?',
            c: Object.freeze(['Friends remind us gently of our best self', 'We celebrate honest progress together', 'Nobody has to carry growth all alone', 'Grace and truth grow stronger side by side'])
        })
    ]),
    29: Object.freeze([
        Object.freeze({
            q: 'From the West Panoramic Coconut Ridge you can see the whole journey behind you! What highlight from these 29 days are you most grateful for?',
            c: Object.freeze(['Growing steadier through small daily steps', 'Deepening trust and friendship with others', 'Learning to stay calm when winds pick up', 'Discovering joy in serving side by side'])
        }),
        Object.freeze({
            q: 'You cleared the crumbling cliff bridges to the East Terrace! What kind of servant leader do you hope to keep becoming next month?',
            c: Object.freeze(['Humble, dependable, and quick to help', 'Courageous in bringing peace and unity', 'Consistent in both tiny and big commitments', 'Generous with encouragement and time'])
        }),
        Object.freeze({
            q: 'Sunspire Amphitheater Crest glows in golden light! Before tomorrow’s Grand Finale, who is one person you want to thank for walking alongside you?',
            c: Object.freeze(['A friend who always shows up kindly', 'A leader or family member who cheers me on', 'A teammate who made hard work lighter', 'Someone whose quiet example inspired me'])
        })
    ]),
    30: Object.freeze([
        Object.freeze({
            q: 'You synced the West Star-Lantern Co-Op Switch on the fiesta-lit causeway! What teamwork lesson from Dawnbreak stands out most to you?',
            c: Object.freeze(['Two working together accomplish far more', 'Kindness and trust outlast any storm', 'Everyone’s steady contribution matters', 'Shared joy turns hard climbs into memories'])
        }),
        Object.freeze({
            q: 'Both Grand Finale Co-Op Switches are blazing across the citadel! How will you bring this same crew spirit into real-life community this week?',
            c: Object.freeze(['Show up reliably for my small group', 'Encourage someone who feels overlooked', 'Serve gladly without waiting to be asked', 'Invite a friend to experience welcoming fellowship'])
        }),
        Object.freeze({
            q: 'THE SUNSPIRE GRAND SANCTUARY IS LIT — Happy Day 30! What friendship or character habit from this journey will you keep shining forward?',
            c: Object.freeze(['Leading with warm gratitude every day', 'Building people up with honest encouragement', 'Walking faithfully alongside my community', 'Keeping my word in big and small moments'])
        })
    ])
});

function getDawnbreakPulsePrompt(dayNum, stepIndex) {
    const d = Math.floor(Number(dayNum));
    const s = Math.floor(Number(stepIndex));
    const dayArr = DAWNBREAK_PULSE_PROMPTS[d];
    if (!Array.isArray(dayArr) || s < 0 || s >= dayArr.length) return null;
    return dayArr[s];
}

function computePulseBaselineCounts(dayNum, stepIndex) {
    const d = Math.max(1, Math.min(SEASON_TOTAL_DAYS, Math.floor(Number(dayNum) || 1)));
    const s = Math.max(0, Math.min(2, Math.floor(Number(stepIndex) || 0)));
    const shift = ((d * 3) + (s * 5)) % 4;
    return [0, 1, 2, 3].map((slot) => PULSE_BASELINE_COUNTS[(slot + shift) % 4]);
}

function computePulseSurveyBoard(dayNum, stepIndex, liveCountsInput = null, playerChoiceIndex = null) {
    const baseline = computePulseBaselineCounts(dayNum, stepIndex);
    const live = [0, 0, 0, 0];
    if (Array.isArray(liveCountsInput)) {
        for (let i = 0; i < 4; i += 1) live[i] = Math.max(0, Math.floor(Number(liveCountsInput[i]) || 0));
    } else if (liveCountsInput && typeof liveCountsInput === 'object') {
        for (let i = 0; i < 4; i += 1) live[i] = Math.max(0, Math.floor(Number(liveCountsInput[i]) || 0));
    }
    const prompt = getDawnbreakPulsePrompt(dayNum, stepIndex);
    const choices = prompt ? prompt.c : ['Option 1', 'Option 2', 'Option 3', 'Option 4'];

    const combined = [0, 1, 2, 3].map((choiceIdx) => ({
        choiceIndex: choiceIdx,
        label: choices[choiceIdx] || `Option ${choiceIdx + 1}`,
        baselineVotes: baseline[choiceIdx],
        liveVotes: live[choiceIdx],
        votes: baseline[choiceIdx] + live[choiceIdx]
    }));

    const totalVotes = combined.reduce((sum, r) => sum + r.votes, 0);
    const ranked = combined.slice().sort((a, b) => {
        if (b.votes !== a.votes) return b.votes - a.votes;
        if (b.baselineVotes !== a.baselineVotes) return b.baselineVotes - a.baselineVotes;
        return a.choiceIndex - b.choiceIndex;
    });

    const pctRaw = ranked.map((r) => (totalVotes > 0 ? Math.round((r.votes / totalVotes) * 100) : 25));
    const pctSum = pctRaw.reduce((s, n) => s + n, 0);
    if (pctSum !== 100 && pctRaw.length > 0) {
        pctRaw[0] = Math.max(0, pctRaw[0] + (100 - pctSum));
    }

    const pickIdx = (playerChoiceIndex !== null && playerChoiceIndex !== undefined && Number.isInteger(Number(playerChoiceIndex)))
        ? Number(playerChoiceIndex)
        : -1;

    const board = ranked.map((row, idx) => ({
        choiceIndex: row.choiceIndex,
        label: row.label,
        rank: idx + 1,
        points: PULSE_RANK_POINTS[idx] || 10,
        pct: pctRaw[idx],
        votes: row.votes,
        isPlayerPick: row.choiceIndex === pickIdx
    }));

    const playerRow = board.find((b) => b.choiceIndex === pickIdx) || null;
    return {
        totalVotes,
        board,
        rankMatched: playerRow ? playerRow.rank : null,
        pointsEarned: playerRow ? playerRow.points : null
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
    SEASON_REGIONS,
    SEASON_REGION_KEYS,
    SEASON_ROLES,
    SEASON_ROLE_KEYS,
    SEASON_SKY_PHASES,
    SEASON_WEEKS,
    SEASON_DAYS,
    SEASON_DAY_BY_NUM,
    PULSE_BASELINE_COUNTS,
    PULSE_RANK_POINTS,
    PULSE_PASTORAL_NOTE,
    DAWNBREAK_PULSE_PROMPTS,
    getDawnbreakPulsePrompt,
    computePulseBaselineCounts,
    computePulseSurveyBoard,
    getSeasonDay,
    getSkyPhaseForDay,
    computeUnlockedRolesForProgress,
    diffManilaDateDays,
    computeDailyUnlockedCap,
    buildKeepsakeCard
};
