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

const ALPHA_SESSION1_OBBY_TARGETS = Object.freeze({
    pre: Object.freeze({
        mode: 'pre',
        title: 'The Leaking Bucket',
        subtitle: 'Spoiler-Free 4-Act Warm-Up',
        goldTargetMs: 420000,
        silverTargetMs: 560000
    }),
    after: Object.freeze({
        mode: 'after',
        title: 'Life to the Full',
        subtitle: 'John 10:10 · 4-Act Remix Gauntlet',
        goldTargetMs: 450000,
        silverTargetMs: 600000
    })
});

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
        obbyModes: Object.freeze(['pre', 'after']),
        obbyTitles: Object.freeze({
            pre: 'The Leaking Bucket',
            after: 'Life to the Full'
        }),
        title: 'Welcome to the Conversation',
        sessionTag: 'Launch Party',
        subtitle: 'The Leaking Bucket & Life to the Full',
        relicKey: 'welcome_lantern_table',
        relicName: 'Welcome Lantern Table',
        keyVerseRef: 'John 10:10',
        keyVerseText: 'I have come so they may have life. I want them to have it in the fullest possible way.',
        beforePrompt: 'If every thrill, view, or bucket-list rush eventually leaks out, what are you still hoping will truly last?',
        afterPrompt: 'Which Big Question Sky-Pad sparked the most curiosity for you, and what stood out in "Life to the Full"?',
        discussionSparks: Object.freeze([
            'In "The Leaking Bucket", why do hype, likes, and wearing a mask to fit in feel exciting at first yet drain so fast?',
            'Which Big Question Sky-Pad did you jump onto at the 24-Hour Summit — and what honest question is on your mind right now?',
            'In "Life to the Full", how does being welcomed at the table differ from trying to perform for approval?'
        ]),
        facilitatorBridge: 'Bridge Saturday’s Fire Circle directly from Session 1’s 3D Action-Obby: ask which moment in "The Leaking Bucket" felt most relatable, which Big Question Sky-Pad caught their eye, or how "Life to the Full" reframed fitting in vs. being known. Remind everyone: nothing is off-limits, and you don’t have to say anything at all.',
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
    ALPHA_SESSION1_BIG_QUESTIONS,
    ALPHA_SESSION1_OBBY_TARGETS,
    ALPHA_YOUTH_CHAPTERS,
    getAlphaSession1BigQuestion,
    getChapterBySession,
    getChapterByRelicKey
};
