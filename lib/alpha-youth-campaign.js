'use strict';

/**
 * FOG Portal v164 — Alpha Youth 10-Session 3D Companion Catalog (Wave A)
 * lib/alpha-youth-campaign.js
 *
 * 100% International English catalog of original FOG 3D worlds, procedural relics,
 * plain-English Bible verses (NIrV/NIV style), and pressure-free small-group
 * conversation prompts designed to pair seamlessly with the 10-session Alpha Youth Series.
 *
 * Wave A unlocks playable 3D stages for Sessions 1–5 while displaying the complete
 * 10-session / 8-week arc (Sessions 6–10 unlock in Wave B v165).
 */

const TOTAL_ALPHA_SESSIONS = 10;
const PLAYABLE_WAVE_A_MAX = 5;

const ALPHA_YOUTH_CHAPTERS = Object.freeze([
    Object.freeze({
        sessionNumber: 1,
        weekLabel: 'Week 1',
        playable: true,
        comingInWaveB: false,
        title: 'Welcome to the Conversation',
        sessionTag: 'Launch Party',
        subtitle: 'The 24-Hour Island',
        relicKey: 'welcome_lantern_table',
        relicName: 'Welcome Lantern Table',
        keyVerseRef: 'John 10:10',
        keyVerseText: 'I have come so they may have life. I want them to have it in the fullest possible way.',
        beforePrompt: 'If you had 24 hours with zero limits and a plane ticket anywhere in the world, what would top your bucket list?',
        afterPrompt: 'Which big question about happiness, purpose, or truth sparked the most curiosity for you today?',
        discussionSparks: Object.freeze([
            'What makes a day feel genuinely memorable and full of life to you?',
            'If you could ask one honest question about life and get a clear answer, what would you ask?',
            'What are you hoping to explore or hear from others over the next few weeks?'
        ]),
        facilitatorBridge: 'Ask everyone which of the five island lanterns—Happiness, Bucket List, Purpose, Dreams, or Truth—caught their attention first.',
        keepInMindNote: 'Every honest thought is welcome here. You never have to pretend, agree, or speak before you feel ready—just bring your curiosity.',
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
        title: 'Jesus Is...?',
        sessionTag: 'Exploring the Story',
        subtitle: 'Quiet! Be Still!',
        relicKey: 'still_waters_boat',
        relicName: 'Still-Waters Boat',
        keyVerseRef: 'Mark 4:39–41',
        keyVerseText: 'He got up and ordered the wind to stop. He said to the waves, "Quiet! Be still!" Then the wind died down, and it was completely calm.',
        beforePrompt: 'When you hear the name Jesus—from history, culture, or people you know—what single word or image comes to mind first?',
        afterPrompt: 'Out of the four beacons on the lake (History, Goodness, Teaching, Resurrection), which part of Jesus’ story surprises or intrigues you most?',
        discussionSparks: Object.freeze([
            'Why do you think people across so many centuries and cultures are still talking about Jesus?',
            'If someone really could speak peace into life’s storms, what kind of person would they be?',
            'Which question about Jesus would you most like to look into more closely?'
        ]),
        facilitatorBridge: 'Invite the group to share how it felt to calm the storm on the 3D lake and which of the four story beacons stood out to them.',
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
        playable: false,
        comingInWaveB: true,
        title: 'Who Is the Holy Spirit?',
        sessionTag: 'Alpha Youth Day · Part 1',
        subtitle: 'Wind Over the Ridge',
        relicKey: 'living_wind_banner',
        relicName: 'Living Wind Banner',
        keyVerseRef: 'John 14:16–17',
        keyVerseText: 'I will ask the Father, and he will give you another Friend to help you and to be with you forever—the Spirit of truth.',
        beforePrompt: 'What comes to mind when you hear the phrase "Holy Spirit"—mystery, energy, peace, or mostly question marks?',
        afterPrompt: 'How does thinking of the Holy Spirit as a personal Helper and Friend change the way you picture God working in daily life?',
        discussionSparks: Object.freeze([
            'Like the wind, you cannot see it directly, yet you see its effect—where have you sensed unexpected peace or courage?',
            'What questions come up for you when people talk about the Holy Spirit?',
            'Which quality—love, joy, peace, patience, or kindness—would you love to grow in most?'
        ]),
        facilitatorBridge: 'Use the image of invisible wind filling sails to invite relaxed, open questions about who the Holy Spirit is.',
        keepInMindNote: 'This 3D chapter unlocks in Wave B. Meanwhile, enjoy the conversation prompts freely with your group—zero pressure, always open.',
        stageConfig: Object.freeze({
            skyTop: '#0F172A',
            skyMid: '#0284C7',
            skyBottom: '#BAE6FD',
            fogColor: '#1E3A5F',
            fogDensity: 0.015,
            mechanicType: 'wind_sails',
            actionLabel: 'Catch Wind',
            objectiveCount: 4,
            objectiveVerb: 'Unfurl the Four Wind Banners',
            objectiveLabels: Object.freeze(['Helper', 'Comforter', 'Guide', 'Empowerer']),
            objectivePrompts: Object.freeze([]),
            spriteCoord: Object.freeze({ x: 9.5, y: 1.3, z: -8.0 })
        })
    }),
    Object.freeze({
        sessionNumber: 7,
        weekLabel: 'Alpha Youth Day · Week 5',
        playable: false,
        comingInWaveB: true,
        title: 'How Can I Be Filled With the Holy Spirit?',
        sessionTag: 'Alpha Youth Day · Part 2',
        subtitle: 'The Overflowing Spring',
        relicKey: 'overflowing_vessel',
        relicName: 'Overflowing Vessel',
        keyVerseRef: 'Galatians 5:22–23',
        keyVerseText: 'The fruit the Holy Spirit produces is love, joy and peace. It is being patient, kind and good, faithful, gentle and having self-control.',
        beforePrompt: 'What helps you feel genuinely refreshed and renewed when you have been running on empty?',
        afterPrompt: 'What stood out to you about welcoming God’s Spirit in a calm, respectful, and personal way?',
        discussionSparks: Object.freeze([
            'Why do you think different people experience God’s presence in different, personal ways?',
            'What would a healthy, grounded spiritual life look like at school, home, or work?',
            'What helps you feel safe and unpressured when exploring prayer?'
        ]),
        facilitatorBridge: 'Remind everyone that being filled with peace and purpose is a gentle invitation, never a performance.',
        keepInMindNote: 'There is never any pressure to feel a specific emotion or pray out loud. Everyone’s journey is respected here.',
        stageConfig: Object.freeze({
            skyTop: '#1E3A8A',
            skyMid: '#EA580C',
            skyBottom: '#FEF3C7',
            fogColor: '#2B2440',
            fogDensity: 0.014,
            mechanicType: 'ember_vessel',
            actionLabel: 'Pour Out',
            objectiveCount: 4,
            objectiveVerb: 'Fill the Courtyard Springs',
            objectiveLabels: Object.freeze(['Love', 'Joy', 'Peace', 'Kindness']),
            objectivePrompts: Object.freeze([]),
            spriteCoord: Object.freeze({ x: -9.2, y: 1.2, z: 9.4 })
        })
    }),
    Object.freeze({
        sessionNumber: 8,
        weekLabel: 'Week 6',
        playable: false,
        comingInWaveB: true,
        title: 'How Does God Help Us Overcome Evil?',
        sessionTag: 'Light in the Shadows',
        subtitle: 'Watchtower of Light',
        relicKey: 'shield_of_light',
        relicName: 'Shield of Light',
        keyVerseRef: 'Romans 12:21 · Ephesians 6:10',
        keyVerseText: 'Do not let evil overcome you. Instead, overcome evil by doing good.',
        beforePrompt: 'When you see injustice, pressure, or negativity in the world around you, what gives you hope that good can still win?',
        afterPrompt: 'What practical habit or truth helps you stay grounded when facing temptation, fear, or tough choices?',
        discussionSparks: Object.freeze([
            'Why does even a small light stand out so clearly in a dark room?',
            'Who are the trusted friends or mentors who help you stay strong when life gets challenging?',
            'What is one practical way to answer negativity with goodness this week?'
        ]),
        facilitatorBridge: 'Talk about how overcoming shadows happens best together in community rather than fighting battles alone.',
        keepInMindNote: 'Struggling with hard days or big questions is completely human. Honest community turns isolation into strength.',
        stageConfig: Object.freeze({
            skyTop: '#0F172A',
            skyMid: '#312E81',
            skyBottom: '#F59E0B',
            fogColor: '#1E1B3A',
            fogDensity: 0.016,
            mechanicType: 'light_citadel',
            actionLabel: 'Shield',
            objectiveCount: 4,
            objectiveVerb: 'Kindle the Four Watchtowers',
            objectiveLabels: Object.freeze(['Truth', 'Peace', 'Courage', 'Goodness']),
            objectivePrompts: Object.freeze([]),
            spriteCoord: Object.freeze({ x: 10.6, y: 1.2, z: 10.2 })
        })
    }),
    Object.freeze({
        sessionNumber: 9,
        weekLabel: 'Week 7',
        playable: false,
        comingInWaveB: true,
        title: 'Does God Heal Today?',
        sessionTag: 'Hope & Wholeness',
        subtitle: 'The Healing Wellspring',
        relicKey: 'healing_wellspring',
        relicName: 'Healing Wellspring',
        keyVerseRef: 'Psalm 147:3 · James 5:16',
        keyVerseText: 'He heals those whose hearts are broken. He bandages their wounds.',
        beforePrompt: 'When someone you care about is hurting—physically or emotionally—what is the kindest way to show up for them?',
        afterPrompt: 'How do you hold onto both genuine hope for healing and honest compassion when answers take time?',
        discussionSparks: Object.freeze([
            'Why do you think healing can include body, mind, emotions, and relationships?',
            'How can we pray or care for one another respectfully without making anyone feel uncomfortable?',
            'What gives you comfort when you do not have easy answers to suffering?'
        ]),
        facilitatorBridge: 'Hold space gently—this topic can touch real personal stories, so lead with empathy and warmth.',
        keepInMindNote: 'Healing conversations can feel personal. Share only what feels safe for you, and remember prayer is always an invitation, never an obligation.',
        stageConfig: Object.freeze({
            skyTop: '#134E4A',
            skyMid: '#0D9488',
            skyBottom: '#CCFBF1',
            fogColor: '#115E59',
            fogDensity: 0.014,
            mechanicType: 'healing_spring',
            actionLabel: 'Restore',
            objectiveCount: 4,
            objectiveVerb: 'Restore the Four Wellspring Pools',
            objectiveLabels: Object.freeze(['Compassion', 'Courage', 'Rest', 'Wholeness']),
            objectivePrompts: Object.freeze([]),
            spriteCoord: Object.freeze({ x: -11.4, y: 1.2, z: -7.6 })
        })
    }),
    Object.freeze({
        sessionNumber: 10,
        weekLabel: 'Week 8',
        playable: false,
        comingInWaveB: true,
        title: 'What Happens Next?',
        sessionTag: 'Community & Celebration',
        subtitle: 'The Campfire Circle',
        relicKey: 'community_campfire_ring',
        relicName: 'Community Campfire Ring',
        keyVerseRef: 'Acts 2:42 · Hebrews 10:24–25',
        keyVerseText: 'Let us think about how we can motivate one another to show love and do good deeds. Let us keep meeting together and encouraging one another.',
        beforePrompt: 'Looking back over the past few weeks, what has been your favorite moment, laugh, or takeaway from this group?',
        afterPrompt: 'Whether you are still exploring or ready for a next step, what kind of community do you want around you moving forward?',
        discussionSparks: Object.freeze([
            'What makes a community feel genuinely welcoming to newcomers and longtime friends alike?',
            'Has any question or perspective shifted for you since Session 1?',
            'How would you love to stay connected with people from this circle after this series?'
        ]),
        facilitatorBridge: 'Celebrate every voice around the table—from skeptics to explorers to believers—and invite everyone to stay connected.',
        keepInMindNote: 'The end of this series is simply the beginning of great friendships. Everyone is welcome to keep exploring at their own pace.',
        stageConfig: Object.freeze({
            skyTop: '#1E1B4B',
            skyMid: '#C2410C',
            skyBottom: '#FDE68A',
            fogColor: '#2A1D35',
            fogDensity: 0.014,
            mechanicType: 'table_circle',
            actionLabel: 'Gather',
            objectiveCount: 5,
            objectiveVerb: 'Light the Campfire Circle Lanterns',
            objectiveLabels: Object.freeze(['Welcome', 'Friendship', 'Service', 'Hope', 'Next Step']),
            objectivePrompts: Object.freeze([]),
            spriteCoord: Object.freeze({ x: 8.8, y: 1.2, z: -11.2 })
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
    ALPHA_YOUTH_CHAPTERS,
    getChapterBySession,
    getChapterByRelicKey
};
