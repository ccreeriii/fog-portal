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

function buildKeepsakeCard({ displayName = 'Friend', unlockedAt = null, completedCount = 0, unlockedRoles = [] } = {}) {
    const unlocked = completedCount >= SEASON_TOTAL_DAYS;
    return {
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
    getSeasonDay,
    getSkyPhaseForDay,
    computeUnlockedRolesForProgress,
    diffManilaDateDays,
    computeDailyUnlockedCap,
    buildKeepsakeCard
};
