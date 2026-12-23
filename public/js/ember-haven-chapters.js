/* ==========================================================================
   FOG Portal v166 — Koinonia 3D: Alpha Youth 10-Session Companion (Chapters 1–10)
   Modular 3D Sanctuary Relics (10/10) & Playable 3D Chapter Stages (Chapters 1–10)
   public/js/ember-haven-chapters.js

   Strict 60 FPS Mobile WebGL & Compliance Contract:
   - Imports Three.js strictly from local /vendor/three/three.module.min.js.
   - 100% International English (zero Taglish, zero church jargon on Session 1).
   - Original procedural 3D art, InstancedMesh props, Hidden Ember Sprite Easter egg
     in every playable chapter, and full GPU dispose() on scene teardown.
   - Zero inline dynamic handlers and zero external CDN requests.
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';

// ============================================================================
// Offline Fallback Catalog (Matches lib/alpha-youth-campaign.js 1:1)
// ============================================================================
export const ALPHA_YOUTH_CHAPTERS_FALLBACK = [
    {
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
        discussionSparks: [
            'What makes a day feel genuinely memorable and full of life to you?',
            'If you could ask one honest question about life and get a clear answer, what would you ask?',
            'What are you hoping to explore or hear from others over the next few weeks?'
        ],
        facilitatorBridge: 'Ask everyone which of the five island lanterns—Happiness, Bucket List, Purpose, Dreams, or Truth—caught their attention first.',
        keepInMindNote: 'Every honest thought is welcome here. You never have to pretend, agree, or speak before you feel ready—just bring your curiosity.',
        stageConfig: {
            skyTop: '#1E1B4B',
            skyMid: '#EA580C',
            skyBottom: '#FDE68A',
            fogColor: '#3B2340',
            fogDensity: 0.015,
            mechanicType: 'lantern_island',
            actionLabel: 'Light',
            objectiveCount: 5,
            objectiveVerb: 'Light Big Question Lanterns',
            objectiveLabels: ['Happiness', 'Bucket List', 'Purpose', 'Dreams', 'Truth'],
            objectivePrompts: [
                'Happiness: What everyday moments bring you genuine joy that lasts?',
                'Bucket List: If you had 24 hours with zero limits, what would you do first?',
                'Purpose: What kind of difference do you hope your life makes for others?',
                'Dreams: What bold dream would you chase if fear were not in the way?',
                'Truth: Where do you usually look when trying to figure out what is really true?'
            ],
            spriteCoord: { x: 11.4, y: 1.15, z: -9.6 }
        }
    },
    {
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
        discussionSparks: [
            'Why do you think people across so many centuries and cultures are still talking about Jesus?',
            'If someone really could speak peace into life’s storms, what kind of person would they be?',
            'Which question about Jesus would you most like to look into more closely?'
        ],
        facilitatorBridge: 'Invite the group to share how it felt to calm the storm on the 3D lake and which of the four story beacons stood out to them.',
        keepInMindNote: 'Exploring who Jesus is takes time and honesty. Tough questions and differing perspectives make the conversation richer.',
        stageConfig: {
            skyTop: '#0B132B',
            skyMid: '#1C2541',
            skyBottom: '#3A506B',
            fogColor: '#13203A',
            fogDensity: 0.017,
            mechanicType: 'storm_boat',
            actionLabel: 'Be Still',
            objectiveCount: 4,
            objectiveVerb: 'Calm Waves & Reach Story Beacons',
            objectiveLabels: ['History', 'Goodness', 'Teaching', 'Resurrection'],
            objectivePrompts: [
                'History: Historians from inside and outside the Bible agree Jesus lived in first-century Galilee.',
                'Goodness: Even critics noticed his compassion for outsiders, the hurting, and the overlooked.',
                'Teaching: Love your neighbor, forgive deeply, and build your life on solid rock.',
                'Resurrection: His earliest friends claimed the tomb was empty—changing history forever.'
            ],
            spriteCoord: { x: -13.2, y: 1.25, z: -12.4 }
        }
    },
    {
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
        discussionSparks: [
            'What separates real, selfless love from the kind of love that keeps score?',
            'Why can accepting grace or forgiveness sometimes feel harder than earning approval?',
            'What part of the Road Home story felt most relatable to everyday life?'
        ],
        facilitatorBridge: 'Connect the glowing Bridge of Grace in the game to the idea that love takes the first step toward us across the distance.',
        keepInMindNote: 'No pressure at all to respond, pray, or decide anything today. You are completely welcome to simply listen, reflect at your own pace, and share only what you want to share.',
        stageConfig: {
            skyTop: '#1E1B3A',
            skyMid: '#7C2D12',
            skyBottom: '#FDBA74',
            fogColor: '#2B1D36',
            fogDensity: 0.0155,
            mechanicType: 'grace_bridge',
            actionLabel: 'Shine',
            objectiveCount: 4,
            objectiveVerb: 'Build the Bridge of Grace & Reach the Lighthouse',
            objectiveLabels: ['First Span', 'Second Span', 'Third Span', 'Father’s Lighthouse'],
            objectivePrompts: [
                'First Span: Real love notices you even when you feel far from home.',
                'Second Span: Grace builds a bridge where distance and regret once stood.',
                'Third Span: Forgiveness is a gift offered freely, never a debt you have to earn.',
                'Welcome Home: The lighthouse stays lit—you are seen, valued, and welcomed with open arms.'
            ],
            spriteCoord: { x: -11.0, y: 1.15, z: 7.2 }
        }
    },
    {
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
        discussionSparks: [
            'What makes a friendship feel life-giving rather than draining or one-sided?',
            'When life feels muted or grey, what helps bring color, hope, and meaning back?',
            'What questions do you still have about what trusting God looks like in real life?'
        ],
        facilitatorBridge: 'Ask the group what it was like watching the grey valley turn into color beacon by beacon, and what brings real color to their week.',
        keepInMindNote: 'Trust and friendship always grow freely—never forced. Feel free to be completely honest about doubts, hopes, or mixed feelings.',
        stageConfig: {
            skyTop: '#334155',
            skyMid: '#64748B',
            skyBottom: '#CBD5E1',
            fogColor: '#475569',
            fogDensity: 0.016,
            mechanicType: 'color_valley',
            actionLabel: 'Bloom',
            objectiveCount: 5,
            objectiveVerb: 'Awaken Friendship Beacons & Restore Color',
            objectiveLabels: ['Honesty', 'Trust', 'Forgiveness', 'Presence', 'New Life'],
            objectivePrompts: [
                'Honesty: Real friendship starts when you can drop every mask and be yourself.',
                'Trust: Step by step, trust grows through presence—not perfection.',
                'Forgiveness: Grace clears away yesterday’s weight so today can breathe.',
                'Presence: You were never meant to walk through the valley alone.',
                'New Life: Friendship with God brings fresh warmth, purpose, and color.'
            ],
            spriteCoord: { x: 12.2, y: 1.15, z: 6.8 }
        }
    },
    {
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
        discussionSparks: [
            'Why do you think prayer can sometimes feel awkward at first, and what makes it feel more natural?',
            'If you opened the Bible for five minutes a day, where would you even want to start?',
            'Beyond music, what are creative everyday ways people express gratitude and wonder?'
        ],
        facilitatorBridge: 'Invite each person to share which of the three sunrise shrines—Talk, Discover, or Express—resonated most with them.',
        keepInMindNote: 'Small, honest steps beat perfection every time. Nobody expects you to have all the rhythms figured out—start right where you are.',
        stageConfig: {
            skyTop: '#1E1B4B',
            skyMid: '#9A3412',
            skyBottom: '#FDE68A',
            fogColor: '#2E1F3A',
            fogDensity: 0.014,
            mechanicType: 'three_rhythms',
            actionLabel: 'Awaken',
            objectiveCount: 3,
            objectiveVerb: 'Awaken the Three Sanctuary Shrines',
            objectiveLabels: ['Talk · Prayer Chimes', 'Discover · Scripture Scrolls', 'Express · Worship Lanterns'],
            objectivePrompts: [
                'Talk (Prayer): Honest, unscripted conversation with a God who loves to listen.',
                'Discover (Scripture): Ancient words that still bring clarity, courage, and wisdom today.',
                'Express (Worship): Lifting gratitude, music, and everyday life as a joyful thank-you.'
            ],
            spriteCoord: { x: -10.8, y: 1.2, z: -8.6 }
        }
    },
    {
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
        discussionSparks: [
            'Like a golden wind filling sails, you cannot see the Spirit directly, yet you see the difference—where have you noticed unexpected peace or courage?',
            'Which of the 9 Fruit of the Spirit orbs stood out most to you while gliding through the valley, and why?',
            'What honest questions come up for you when people talk about the Holy Spirit as a personal Helper and Friend?'
        ],
        facilitatorBridge: 'Ask everyone which of the 9 Fruit of the Spirit orbs they tapped as what our world needs most right now after riding the golden wind currents.',
        keepInMindNote: 'Exploring who the Holy Spirit is can feel brand new or mysterious—and that is completely okay. Bring your curiosity and honest questions with zero pressure.',
        stageConfig: {
            skyTop: '#0F172A',
            skyMid: '#0284C7',
            skyBottom: '#FEF3C7',
            fogColor: '#1E3A5F',
            fogDensity: 0.0135,
            mechanicType: 'winds_of_fruits',
            actionLabel: 'Catch Wind',
            objectiveCount: 9,
            objectiveVerb: 'Ride Golden Wind Currents & Gather 9 Fruit Orbs',
            objectiveLabels: ['Love', 'Joy', 'Peace', 'Patience', 'Kindness', 'Goodness', 'Faithfulness', 'Gentleness', 'Self-Control'],
            objectivePrompts: [
                'Love: Choosing the good of others freely—even when it is not easy.',
                'Joy: A deep gladness that holds steady even when circumstances shift.',
                'Peace: Calm wholeness in the middle of a noisy, hurried world.',
                'Patience: Steady grace for others and for yourself while growth takes time.',
                'Kindness: Small, unexpected acts of warmth that brighten someone’s day.',
                'Goodness: Integrity and generosity that show up when nobody is watching.',
                'Faithfulness: Showing up loyally for the people and promises that matter.',
                'Gentleness: Real strength wrapped in tenderness, humility, and care.',
                'Self-Control: Choosing what gives life over whatever pulls you off course.'
            ],
            spriteCoord: { x: 12.6, y: 1.4, z: -11.4 }
        }
    },
    {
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
        discussionSparks: [
            'Between Fear, Doubt, and Distraction, which misty barrier feels loudest in everyday life right now?',
            'Why do you think different people experience God’s presence in quiet, personal, and unique ways?',
            'What helps prayer feel genuinely safe, unpressured, and honest for you?'
        ],
        facilitatorBridge: 'Invite the group to share which of the three misty waterfall barriers—Fear, Doubt, or Distraction—felt most relatable, and remind everyone there is zero pressure to pray out loud.',
        keepInMindNote: 'Zero pressure, always: you never have to feel a specific emotion or pray out loud. Anyone is welcome to simply pray "Come, Holy Spirit" anytime, anywhere—at your own pace.',
        stageConfig: {
            skyTop: '#1E3A8A',
            skyMid: '#D97706',
            skyBottom: '#FEF3C7',
            fogColor: '#2B2440',
            fogDensity: 0.014,
            mechanicType: 'ask_search_knock',
            actionLabel: 'Dissolve',
            objectiveCount: 3,
            objectiveVerb: 'Dissolve 3 Misty Barriers Blocking the Golden Waterfall',
            objectiveLabels: ['Fear', 'Doubt', 'Distraction'],
            objectivePrompts: [
                'Ask · Fear Dissolved: You never have to perform or pretend—God meets honest hearts with love.',
                'Search · Doubt Dissolved: Honest questions never push God away; seeking truth opens the door to peace.',
                'Knock · Distraction Dissolved: Quiet the noise and watch Living Water overflow the Sanctuary basin.'
            ],
            spriteCoord: { x: -11.6, y: 1.25, z: 9.8 }
        }
    },
    {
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
        discussionSparks: [
            'Why is standing strong together in honest community so much more resilient than trying to deflect life’s arrows alone?',
            'Which "flaming arrow" of worry, comparison, or discouragement do teens face most often today?',
            'What is one practical way to answer negativity with truth and goodness this week?'
        ],
        facilitatorBridge: 'Ask everyone which piece of armor stood out while using Shield Pulse to deflect flaming arrows of lies in Stand Strong (Solo or 2–4P Co-Op).',
        keepInMindNote: 'Struggling with hard days, doubts, or pressure is completely human. Honest friendship and shared courage turn isolation into strength.',
        stageConfig: {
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
            objectiveLabels: ['Belt of Truth', 'Breastplate of Godliness', 'Gospel of Peace', 'Shield of Faith', 'Helmet of Salvation', 'Sword of the Spirit'],
            objectivePrompts: [
                'Belt of Truth: Anchoring your identity in what is real instead of noisy lies.',
                'Breastplate of Godliness: Guarding your heart with integrity, honesty, and care.',
                'Gospel of Peace: Stepping into every room grounded in steady, reconciling peace.',
                'Shield of Faith: Lifting trust together to extinguish flaming arrows of fear and discouragement.',
                'Helmet of Salvation: Protecting your mind with the unshakable hope that you are loved and rescued.',
                'Sword of the Spirit: Carrying living truth and encouraging words that bring light in dark moments.'
            ],
            spriteCoord: { x: 12.2, y: 1.25, z: 10.6 }
        }
    },
    {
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
        discussionSparks: [
            'Why does wholeness matter across all three areas—body, mind, and heart—and not just one?',
            'How can we pray or care for one another warmly while respecting personal comfort and boundaries?',
            'When answers take time or feel hard to understand, who are the trusted people you can talk openly with?'
        ],
        facilitatorBridge: 'Hold space with extra warmth around the twilight village story—ask what it looks like to bring gentle healing light to weary hearts in body, mind, and spirit.',
        keepInMindNote: 'Honest questions about unanswered prayer are completely welcome and respected here. Healing topics can feel deeply personal—if you are carrying hurt or unanswered prayers, please feel safe reaching out directly to your group leader or a trusted mentor.',
        stageConfig: {
            skyTop: '#1E1B4B',
            skyMid: '#9A3412',
            skyBottom: '#FDE68A',
            fogColor: '#2E1F32',
            fogDensity: 0.014,
            mechanicType: 'at_sunset_village',
            actionLabel: 'Shine Light',
            objectiveCount: 6,
            objectiveVerb: 'Bring Golden Healing Light to 6 Cracked Stones & Weary Lanterns',
            objectiveLabels: ['Body · Cracked Courtyard', 'Body · Weary Lantern', 'Mind · Anxious Stone', 'Mind · Peace Lantern', 'Heart · Broken Arch', 'Heart · Hope Lantern'],
            objectivePrompts: [
                'Body · Cracked Courtyard: Gentle light meets physical weariness with compassion and care.',
                'Body · Weary Lantern: Rest and renewed strength begin when no one has to carry pain alone.',
                'Mind · Anxious Stone: Golden calm threads through racing thoughts and heavy stress.',
                'Mind · Peace Lantern: You are allowed to breathe, ask for help, and speak honestly about how you feel.',
                'Heart · Broken Arch: Tender scars can be stitched with gold rather than hidden in the dark.',
                'Heart · Hope Lantern: Even when tough questions about unanswered prayer remain, love stays close beside you.'
            ],
            spriteCoord: { x: -12.4, y: 1.25, z: -8.6 }
        }
    },
    {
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
        discussionSparks: [
            'What made this circle feel genuinely welcoming—whether you came full of faith, questions, or curiosity?',
            'Has any question or perspective shifted for you since lighting the first lanterns in Session 1?',
            'Which outreach island—Friends, School, Family, Neighborhood, or City—do you feel most excited to carry light into next?'
        ],
        facilitatorBridge: 'Celebrate every voice around the circle after launching sky-lanterns across the ocean—invite everyone to share one highlight or next step they are carrying forward.',
        keepInMindNote: 'Completing all 10 sessions is just the beginning of real friendships and shared purpose. Whether you are still exploring or taking a next step, you always have a seat in this community.',
        stageConfig: {
            skyTop: '#0F172A',
            skyMid: '#1E3A5F',
            skyBottom: '#F59E0B',
            fogColor: '#162442',
            fogDensity: 0.0125,
            mechanicType: 'people_not_building',
            actionLabel: 'Launch Lantern',
            objectiveCount: 5,
            objectiveVerb: 'Gather the Circle & Launch 5 Sky-Lanterns to Outreach Islands',
            objectiveLabels: ['Friends Island', 'School Island', 'Family Island', 'Neighborhood Island', 'City Outreach Island'],
            objectivePrompts: [
                'Friends Island: Church is not empty stone walls—it is friends walking together in love and honesty.',
                'School Island: One warm sky-lantern of kindness can change the whole atmosphere of a hallway or classroom.',
                'Family Island: Carrying patience, grace, and encouragement back to the people closest to home.',
                'Neighborhood Island: Showing up with practical goodness for the community right outside your door.',
                'City Outreach Island: Together, a circle of lantern-bearers lights up the horizon!'
            ],
            spriteCoord: { x: 9.8, y: 1.35, z: -11.4 }
        }
    }
];

// ============================================================================
// GPU Resource Disposal & Shared 3D Helpers
// ============================================================================
function getKoinoniaAvatarApi() {
    if (typeof window !== 'undefined' && window.KoinoniaAvatar && typeof window.KoinoniaAvatar === 'object') {
        return window.KoinoniaAvatar;
    }
    if (typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar && typeof globalThis.KoinoniaAvatar === 'object') {
        return globalThis.KoinoniaAvatar;
    }
    return null;
}

function canUseKoinoniaAvatarBuilder(avatarApi) {
    return Boolean(
        avatarApi
        && typeof avatarApi.buildAvatarParts === 'function'
        && typeof avatarApi.applyAvatarAppearance === 'function'
        && THREE
        && typeof THREE.Group === 'function'
        && typeof THREE.BoxGeometry === 'function'
        && typeof THREE.DodecahedronGeometry === 'function'
    );
}

function disposeMaterialSafe(mat, seenMats) {
    if (!mat) return;
    if (Array.isArray(mat)) {
        mat.forEach((m) => disposeMaterialSafe(m, seenMats));
        return;
    }
    if (seenMats) {
        if (seenMats.has(mat)) return;
        seenMats.add(mat);
    }
    const maps = ['map', 'alphaMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap'];
    for (let i = 0; i < maps.length; i += 1) {
        const tex = mat[maps[i]];
        if (tex && typeof tex.dispose === 'function') tex.dispose();
    }
    if (typeof mat.dispose === 'function') mat.dispose();
}

export function disposeChapterObjectTree(root) {
    if (!root) return;
    const avatarApi = getKoinoniaAvatarApi();
    const avatarNodes = [];
    root.traverse((obj) => {
        if (obj && obj.userData && obj.userData.koinoniaAvatar) {
            avatarNodes.push(obj);
        }
    });
    for (let i = 0; i < avatarNodes.length; i += 1) {
        const node = avatarNodes[i];
        if (node.parent) node.parent.remove(node);
        if (avatarApi && typeof avatarApi.disposeAvatarParts === 'function') {
            avatarApi.disposeAvatarParts(node);
        }
    }
    const seenGeos = new Set();
    const seenMats = new Set();
    root.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function' && !seenGeos.has(obj.geometry)) {
            seenGeos.add(obj.geometry);
            obj.geometry.dispose();
        }
        if (obj.material) {
            disposeMaterialSafe(obj.material, seenMats);
        }
    });
}

function createSkyDome(topHex, midHex, bottomHex, radius = 145) {
    const geom = new THREE.SphereGeometry(radius, 24, 16);
    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topC = new THREE.Color(topHex);
    const midC = new THREE.Color(midHex);
    const botC = new THREE.Color(bottomHex);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
        const y = pos.getY(i) / radius;
        if (y >= 0) {
            tmp.copy(midC).lerp(topC, Math.pow(y, 0.72));
        } else {
            tmp.copy(midC).lerp(botC, Math.min(1, Math.abs(y) * 1.4));
        }
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
    });
    return new THREE.Mesh(geom, mat);
}

function recolorSkyDome(skyMesh, topHex, midHex, bottomHex, radius = 145) {
    if (!skyMesh || !skyMesh.geometry) return;
    const pos = skyMesh.geometry.attributes.position;
    const colAttr = skyMesh.geometry.attributes.color;
    if (!pos || !colAttr) return;
    const topC = new THREE.Color(topHex);
    const midC = new THREE.Color(midHex);
    const botC = new THREE.Color(bottomHex);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
        const y = pos.getY(i) / radius;
        if (y >= 0) {
            tmp.copy(midC).lerp(topC, Math.pow(y, 0.72));
        } else {
            tmp.copy(midC).lerp(botC, Math.min(1, Math.abs(y) * 1.4));
        }
        colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;
}

function createFloatingLabel(text, accentHex = '#EA580C') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, 256, 64);
        ctx.fillStyle = 'rgba(28, 25, 23, 0.84)';
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 4;
        const r = 18;
        ctx.beginPath();
        ctx.moveTo(10 + r, 10);
        ctx.lineTo(246 - r, 10);
        ctx.quadraticCurveTo(246, 10, 246, 10 + r);
        ctx.lineTo(246, 54 - r);
        ctx.quadraticCurveTo(246, 54, 246 - r, 54);
        ctx.lineTo(10 + r, 54);
        ctx.quadraticCurveTo(10, 54, 10, 54 - r);
        ctx.lineTo(10, 10 + r);
        ctx.quadraticCurveTo(10, 10, 10 + r, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 22px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#FFF7ED';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(text || '').slice(0, 20), 128, 33);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.8, 0.7, 1);
    return sprite;
}

function createTravelerAvatar(lanternIntensity = 1.6, avatarConfig = null) {
    const group = new THREE.Group();
    const avatarApi = getKoinoniaAvatarApi();
    let avatarParts = null;
    let cleanConfig = null;
    let cloak = null;

    if (canUseKoinoniaAvatarBuilder(avatarApi)) {
        cleanConfig = typeof avatarApi.sanitize === 'function' ? avatarApi.sanitize(avatarConfig) : avatarConfig;
        avatarParts = avatarApi.buildAvatarParts(THREE, cleanConfig, {
            castShadow: true,
            receiveShadow: false,
            scale: 1.72
        });
        avatarParts.position.set(0, 0.02, 0);
        group.add(avatarParts);
        cloak = avatarParts;
    } else {
        cloak = new THREE.Mesh(
            new THREE.ConeGeometry(0.46, 1.2, 8),
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.75, flatShading: true })
        );
        cloak.position.y = 0.65;
        cloak.castShadow = true;
        group.add(cloak);

        const scarf = new THREE.Mesh(
            new THREE.TorusGeometry(0.28, 0.08, 6, 12),
            new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 })
        );
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 1.15;
        group.add(scarf);

        const head = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.27, 1),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65, flatShading: true })
        );
        head.position.y = 1.44;
        head.castShadow = true;
        group.add(head);
    }

    const positionLanternSide = (cfg) => {
        const rightHandProp = Boolean(
            avatarParts
            && cfg
            && (cfg.accessory === 'pilgrim-staff' || cfg.accessory === 'lantern' || cfg.accessory === 'compass')
        );
        const side = rightHandProp ? -1 : 1;
        staff.position.set(side * (avatarParts ? 0.46 : 0.42), 0.82, 0.14);
        staff.rotation.z = side * -0.14;
        lantern.position.set(side * (avatarParts ? 0.58 : 0.54), 1.46, 0.18);
        light.position.set(side * (avatarParts ? 0.58 : 0.54), 1.65, 0.18);
    };

    const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 1.55, 6),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    group.add(staff);

    const lantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfff7ed,
            emissive: 0xf97316,
            emissiveIntensity: 2.0,
            roughness: 0.2
        })
    );
    group.add(lantern);

    const light = new THREE.PointLight(0xffb454, lanternIntensity, 13);
    group.add(light);
    positionLanternSide(cleanConfig);

    const handle = {
        group,
        cloak,
        lantern,
        light,
        avatarParts,
        avatarConfig: cleanConfig,
        applyAppearance(nextConfig) {
            const api = getKoinoniaAvatarApi();
            if (!handle.avatarParts || !api || typeof api.applyAvatarAppearance !== 'function') {
                return null;
            }
            const applied = api.applyAvatarAppearance(handle.avatarParts, THREE, nextConfig);
            handle.avatarConfig = applied ? { ...applied } : handle.avatarConfig;
            positionLanternSide(handle.avatarConfig);
            return applied;
        }
    };
    return handle;
}

function createHiddenEmberSprite(coord) {
    const group = new THREE.Group();
    group.position.set(coord.x, coord.y, coord.z);

    const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xf59e0b,
            emissiveIntensity: 2.3,
            roughness: 0.15
        })
    );
    core.scale.set(0.9, 1.35, 0.9);
    group.add(core);

    const wingGeo = new THREE.ConeGeometry(0.12, 0.42, 4);
    const wingMat = new THREE.MeshBasicMaterial({
        color: 0xfff7ed,
        transparent: true,
        opacity: 0.85
    });
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.set(-0.24, 0.08, 0);
    wingL.rotation.z = 1.05;
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.position.set(0.24, 0.08, 0);
    wingR.rotation.z = -1.05;
    group.add(wingL, wingR);

    const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.5, 20),
        new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.35;
    group.add(halo);

    const glow = new THREE.PointLight(0xfde047, 1.4, 6.5);
    group.add(glow);

    return {
        group,
        core,
        wingL,
        wingR,
        halo,
        baseY: coord.y,
        found: false,
        collectAnim: 0
    };
}

function spawnShockwaveRing(vfxGroup, activeVfx, x, y, z, colorHex = 0xfdba74, maxScale = 7.5) {
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.78, 28),
        new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y, z);
    vfxGroup.add(ring);
    activeVfx.push({ kind: 'ring', mesh: ring, age: 0, duration: 0.75, maxScale });
}

function spawnSparkleBurst(vfxGroup, activeVfx, x, y, z, colorHex = 0xfde047, count = 10) {
    for (let i = 0; i < count; i += 1) {
        const ang = (i / count) * Math.PI * 2;
        const speed = 2.0 + (i % 3) * 1.1;
        const spark = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? colorHex : 0xfff7ed,
                transparent: true,
                opacity: 0.95
            })
        );
        spark.position.set(x, y, z);
        vfxGroup.add(spark);
        activeVfx.push({
            kind: 'spark',
            mesh: spark,
            age: 0,
            duration: 0.85,
            vx: Math.cos(ang) * speed,
            vy: 2.2 + (i % 4) * 0.65,
            vz: Math.sin(ang) * speed
        });
    }
}

function updateActiveVfx(vfxGroup, activeVfx, dt) {
    for (let i = activeVfx.length - 1; i >= 0; i -= 1) {
        const fx = activeVfx[i];
        fx.age += dt;
        const p = fx.age / fx.duration;
        if (p >= 1) {
            vfxGroup.remove(fx.mesh);
            disposeChapterObjectTree(fx.mesh);
            activeVfx.splice(i, 1);
            continue;
        }
        if (fx.kind === 'ring') {
            const sc = 1 + p * fx.maxScale;
            fx.mesh.scale.set(sc, sc, 1);
            fx.mesh.material.opacity = (1 - p) * 0.88;
        } else if (fx.kind === 'spark') {
            fx.mesh.position.x += fx.vx * dt;
            fx.mesh.position.y += fx.vy * dt;
            fx.mesh.position.z += fx.vz * dt;
            fx.vy -= 4.2 * dt;
            fx.mesh.rotation.y += dt * 5;
            fx.mesh.scale.setScalar(Math.max(0.1, 1 - p));
            fx.mesh.material.opacity = 1 - p;
        }
    }
}

// ============================================================================
// 3D SANCTUARY RELICS RING (Scene 1 — Living Vine Sanctuary Island)
// ============================================================================
const SANCTUARY_RELIC_SLOTS = [
    { sessionNumber: 1, relicKey: 'welcome_lantern_table', name: 'Welcome Lantern Table', x: -3.85, z: -1.55, rotY: 0.45 },
    { sessionNumber: 2, relicKey: 'still_waters_boat', name: 'Still-Waters Boat', x: 3.85, z: -1.45, rotY: -0.55 },
    { sessionNumber: 3, relicKey: 'bridge_of_grace', name: 'Bridge of Grace', x: -3.75, z: 1.65, rotY: 0.9 },
    { sessionNumber: 4, relicKey: 'friendship_hearth', name: 'Friendship Hearth', x: 3.65, z: 1.55, rotY: -0.8 },
    { sessionNumber: 5, relicKey: 'dawn_chime_arch', name: 'Dawn Chime Arch', x: -0.15, z: 4.55, rotY: 0 },
    { sessionNumber: 6, relicKey: 'wind_sail_spire', name: 'Wind-Sail Spire', x: -4.85, z: 0.05, rotY: 1.55 },
    { sessionNumber: 7, relicKey: 'overflowing_spring', name: 'Overflowing Spring', x: 4.75, z: 0.05, rotY: -1.55 },
    { sessionNumber: 8, relicKey: 'shield_of_faith_brazier', name: 'Shield of Faith Brazier', x: -2.45, z: 3.85, rotY: 0.55 },
    { sessionNumber: 9, relicKey: 'sunset_olive_tree', name: 'Sunset Olive Tree', x: 2.15, z: 4.75, rotY: -0.45 },
    { sessionNumber: 10, relicKey: 'community_lighthouse', name: 'Community Lighthouse', x: -2.55, z: -4.15, rotY: 0.35 }
];

function buildRelicSculptureMesh(relicKey) {
    const g = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xea580c,
        emissiveIntensity: 1.15,
        roughness: 0.28,
        flatShading: true
    });
    const woodMat = new THREE.MeshStandardMaterial({
        color: 0x92400e,
        roughness: 0.82,
        flatShading: true
    });
    const tealMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        flatShading: true
    });

    if (relicKey === 'welcome_lantern_table') {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.44, 0.1, 10), woodMat);
        top.position.y = 0.46;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.42, 7), woodMat);
        leg.position.y = 0.22;
        const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldMat);
        lantern.position.y = 0.72;
        lantern.scale.set(0.95, 1.3, 0.95);
        g.add(top, leg, lantern);
        for (let i = 0; i < 4; i += 1) {
            const ang = (i / 4) * Math.PI * 2;
            const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 6), woodMat);
            stool.position.set(Math.cos(ang) * 0.54, 0.14, Math.sin(ang) * 0.54);
            g.add(stool);
        }
        g.userData.floatPart = lantern;
    } else if (relicKey === 'still_waters_boat') {
        const ripple = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.08, 16), tealMat);
        ripple.position.y = 0.06;
        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.38), woodMat);
        hull.position.y = 0.24;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.85, 6), woodMat);
        mast.position.set(0, 0.65, 0);
        const sail = new THREE.Mesh(
            new THREE.ConeGeometry(0.28, 0.62, 4),
            new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: 0xfdba74, emissiveIntensity: 0.45, roughness: 0.5 })
        );
        sail.position.set(0.08, 0.72, 0);
        sail.scale.set(0.4, 1, 1.15);
        const prow = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
        prow.position.set(0.45, 0.42, 0);
        g.add(ripple, hull, mast, sail, prow);
        g.userData.floatPart = prow;
    } else if (relicKey === 'bridge_of_grace') {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 7, 16, Math.PI), goldMat);
        arch.position.y = 0.12;
        const tower = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.16, 0.76, 8),
            new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.55, flatShading: true })
        );
        tower.position.set(0.46, 0.42, 0);
        const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
        beacon.position.set(0.46, 0.92, 0);
        g.add(arch, tower, beacon);
        g.userData.floatPart = beacon;
    } else if (relicKey === 'friendship_hearth') {
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.42, 0.11, 6, 12),
            new THREE.MeshStandardMaterial({ color: 0x8c7b6e, roughness: 0.88, flatShading: true })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.14;
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 6), goldMat);
        flame.position.y = 0.44;
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.35, flatShading: true });
        for (let i = 0; i < 4; i += 1) {
            const ang = (i / 4) * Math.PI * 2 + 0.4;
            const bud = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), leafMat);
            bud.position.set(Math.cos(ang) * 0.44, 0.28, Math.sin(ang) * 0.44);
            g.add(bud);
        }
        g.add(ring, flame);
        g.userData.floatPart = flame;
    } else if (relicKey === 'dawn_chime_arch') {
        const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.96, 6), woodMat);
        pillarL.position.set(-0.38, 0.48, 0);
        const pillarR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.96, 6), woodMat);
        pillarR.position.set(0.38, 0.48, 0);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.12), goldMat);
        bar.position.y = 0.96;
        const chimeGroup = new THREE.Group();
        chimeGroup.position.y = 0.72;
        for (let i = -1; i <= 1; i += 1) {
            const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.38 - Math.abs(i) * 0.07, 6), goldMat);
            tube.position.set(i * 0.16, 0, 0);
            chimeGroup.add(tube);
        }
        g.add(pillarL, pillarR, bar, chimeGroup);
        g.userData.floatPart = chimeGroup;
    } else if (relicKey === 'wind_sail_spire') {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 1.05, 7), woodMat);
        mast.position.y = 0.52;
        const sailMat = new THREE.MeshStandardMaterial({
            color: 0xfffbeb,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.65,
            roughness: 0.35,
            flatShading: true
        });
        const rotor = new THREE.Group();
        rotor.position.y = 0.74;
        for (let i = 0; i < 3; i += 1) {
            const ang = (i / 3) * Math.PI * 2;
            const sail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.56, 3), sailMat);
            sail.position.set(Math.cos(ang) * 0.24, 0, Math.sin(ang) * 0.24);
            sail.rotation.y = -ang;
            sail.rotation.z = 0.38;
            sail.scale.set(0.42, 1, 1.15);
            rotor.add(sail);
        }
        const apex = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), goldMat);
        apex.position.y = 0.4;
        rotor.add(apex);
        g.add(mast, rotor);
        g.userData.floatPart = rotor;
    } else if (relicKey === 'overflowing_spring') {
        const basin = new THREE.Mesh(
            new THREE.CylinderGeometry(0.48, 0.38, 0.28, 10),
            new THREE.MeshStandardMaterial({ color: 0xd6cfc7, roughness: 0.8, flatShading: true })
        );
        basin.position.y = 0.16;
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), tealMat);
        pool.position.y = 0.3;
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.54, 8), tealMat);
        jet.position.y = 0.56;
        const crownDrop = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
        crownDrop.position.y = 0.92;
        crownDrop.scale.set(0.85, 1.35, 0.85);
        g.add(basin, pool, jet, crownDrop);
        g.userData.floatPart = crownDrop;
    } else if (relicKey === 'shield_of_faith_brazier') {
        const bowl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.22, 0.36, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65, metalness: 0.35, flatShading: true })
        );
        bowl.position.y = 0.24;
        const shield = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.08, 0.56, 6),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xd97706, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.4, flatShading: true })
        );
        shield.position.set(0, 0.62, 0.16);
        shield.scale.set(1.0, 1.0, 0.28);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), goldMat);
        flame.position.set(0, 0.86, -0.04);
        flame.scale.set(0.9, 1.45, 0.9);
        g.add(bowl, shield, flame);
        g.userData.floatPart = flame;
    } else if (relicKey === 'sunset_olive_tree') {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 0.62, 6), woodMat);
        trunk.position.y = 0.32;
        trunk.rotation.z = 0.08;
        const oliveMat = new THREE.MeshStandardMaterial({
            color: 0x4d7c0f,
            emissive: 0x365314,
            emissiveIntensity: 0.35,
            roughness: 0.78,
            flatShading: true
        });
        const canopyA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), oliveMat);
        canopyA.position.set(-0.1, 0.74, 0);
        const canopyB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), oliveMat);
        canopyB.position.set(0.22, 0.68, 0.12);
        const blossom = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
        blossom.position.set(0, 1.08, 0);
        g.add(trunk, canopyA, canopyB, blossom);
        g.userData.floatPart = blossom;
    } else {
        // community_lighthouse
        const tower = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.3, 0.86, 10),
            new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.55, flatShading: true })
        );
        tower.position.y = 0.44;
        const stripe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.26, 0.2, 10),
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 })
        );
        stripe.position.y = 0.54;
        const roof = new THREE.Mesh(
            new THREE.ConeGeometry(0.24, 0.24, 8),
            new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.65, flatShading: true })
        );
        roof.position.y = 1.15;
        const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), goldMat);
        lamp.position.y = 0.96;
        g.add(tower, stripe, roof, lamp);
        g.userData.floatPart = lamp;
    }
    return g;
}

export function buildSanctuaryRelicsGroup(unlockedRelicKeys) {
    const unlockedSet = new Set(Array.isArray(unlockedRelicKeys) ? unlockedRelicKeys : []);
    const rootGroup = new THREE.Group();
    const animatedRelics = [];

    const stonePlinthMat = new THREE.MeshStandardMaterial({
        color: 0xa8a29e,
        roughness: 0.9,
        flatShading: true
    });
    const litPlinthMat = new THREE.MeshStandardMaterial({
        color: 0xd6d3d1,
        emissive: 0xea580c,
        emissiveIntensity: 0.22,
        roughness: 0.72,
        flatShading: true
    });

    SANCTUARY_RELIC_SLOTS.forEach((slot, idx) => {
        const isUnlocked = unlockedSet.has(slot.relicKey);
        const slotGroup = new THREE.Group();
        slotGroup.position.set(slot.x, 0.48, slot.z);
        slotGroup.rotation.y = slot.rotY;
        slotGroup.userData = {
            isSanctuaryRelic: true,
            sessionNumber: slot.sessionNumber,
            relicKey: slot.relicKey,
            relicName: slot.name,
            unlocked: isUnlocked
        };

        const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(0.58, 0.68, 0.2, 8),
            isUnlocked ? litPlinthMat : stonePlinthMat
        );
        plinth.position.y = 0.1;
        plinth.receiveShadow = true;
        slotGroup.add(plinth);

        if (isUnlocked) {
            const sculpture = buildRelicSculptureMesh(slot.relicKey);
            sculpture.position.y = 0.2;
            slotGroup.add(sculpture);

            const halo = new THREE.Mesh(
                new THREE.RingGeometry(0.64, 0.78, 24),
                new THREE.MeshBasicMaterial({
                    color: 0xfdba74,
                    transparent: true,
                    opacity: 0.72,
                    side: THREE.DoubleSide,
                    depthWrite: false
                })
            );
            halo.rotation.x = -Math.PI / 2;
            halo.position.y = 0.05;
            slotGroup.add(halo);

            animatedRelics.push({
                slotGroup,
                sculpture,
                floatPart: sculpture.userData.floatPart || null,
                baseFloatY: sculpture.userData.floatPart ? sculpture.userData.floatPart.position.y : 0.6,
                halo,
                phase: idx * 1.25
            });
        } else {
            // Subtle dormant rune stone on empty pedestal so players know relics can be earned
            const rune = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.14, 0),
                new THREE.MeshStandardMaterial({
                    color: 0x78716c,
                    roughness: 0.85,
                    flatShading: true
                })
            );
            rune.position.y = 0.32;
            slotGroup.add(rune);
        }

        rootGroup.add(slotGroup);
    });

    // Radiant 10-Relic Celebration Crown when all 10/10 Alpha Youth relics are unlocked!
    let celebrationCrown = null;
    if (animatedRelics.length >= SANCTUARY_RELIC_SLOTS.length) {
        celebrationCrown = new THREE.Group();
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const outerRing = new THREE.Mesh(new THREE.RingGeometry(4.65, 4.95, 48), ringMat);
        outerRing.rotation.x = -Math.PI / 2;
        outerRing.position.y = 0.56;
        celebrationCrown.add(outerRing);

        const starInst = new THREE.InstancedMesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshBasicMaterial({ color: 0xfef08a }),
            10
        );
        const starDummy = new THREE.Object3D();
        for (let s = 0; s < 10; s += 1) {
            const ang = (s / 10) * Math.PI * 2;
            starDummy.position.set(Math.cos(ang) * 4.8, 2.35 + (s % 2) * 0.35, Math.sin(ang) * 4.8);
            starDummy.rotation.set(0, ang, 0);
            starDummy.updateMatrix();
            starInst.setMatrixAt(s, starDummy.matrix);
        }
        starInst.instanceMatrix.needsUpdate = true;
        celebrationCrown.add(starInst);
        rootGroup.add(celebrationCrown);
    }

    return {
        group: rootGroup,
        animatedRelics,
        celebrationCrown,
        unlockedCount: animatedRelics.length,
        allTenUnlocked: animatedRelics.length >= SANCTUARY_RELIC_SLOTS.length
    };
}

export function updateSanctuaryRelics(relicsHandle, dt, t) {
    if (!relicsHandle || !Array.isArray(relicsHandle.animatedRelics)) return;
    for (let i = 0; i < relicsHandle.animatedRelics.length; i += 1) {
        const item = relicsHandle.animatedRelics[i];
        if (item.floatPart) {
            item.floatPart.position.y = item.baseFloatY + Math.sin(t * 2.2 + item.phase) * 0.06;
            item.floatPart.rotation.y += dt * 0.75;
        }
        if (item.halo) {
            const sc = 1 + Math.sin(t * 2.6 + item.phase) * 0.08;
            item.halo.scale.set(sc, sc, 1);
            item.halo.material.opacity = 0.52 + Math.sin(t * 2.6 + item.phase) * 0.2;
        }
    }
    if (relicsHandle.celebrationCrown) {
        relicsHandle.celebrationCrown.rotation.y += dt * 0.22;
    }
}

// ============================================================================
// PLAYABLE 3D CHAPTER STAGE BUILDERS (Sessions 1–10)
// ============================================================================
export function createChapterStage(sessionNumber, options = {}) {
    const num = Number(sessionNumber);
    const meta = options.chapterMeta
        || ALPHA_YOUTH_CHAPTERS_FALLBACK.find((c) => c.sessionNumber === num)
        || ALPHA_YOUTH_CHAPTERS_FALLBACK[0];
    const stageCfg = meta.stageConfig || {};
    const callbacks = {
        notifyProgress: typeof options.notifyProgress === 'function' ? options.notifyProgress : () => {},
        notifyPrompt: typeof options.notifyPrompt === 'function' ? options.notifyPrompt : () => {},
        notifySpriteFound: typeof options.notifySpriteFound === 'function' ? options.notifySpriteFound : () => {},
        notifyComplete: typeof options.notifyComplete === 'function' ? options.notifyComplete : () => {}
    };
    const audio = options.audio || null;
    const avatarConfig = options.avatarConfig || options.avatar || null;

    if (num === 1) return buildChapter1LanternIsland(meta, stageCfg, callbacks, audio, avatarConfig);
    if (num === 2) return buildChapter2StormBoat(meta, stageCfg, callbacks, audio);
    if (num === 3) return buildChapter3RoadHome(meta, stageCfg, callbacks, audio, avatarConfig);
    if (num === 4) return buildChapter4CalledFriends(meta, stageCfg, callbacks, audio, avatarConfig);
    if (num === 5) return buildChapter5ThreeRhythms(meta, stageCfg, callbacks, audio, avatarConfig);
    if (num === 6) return buildChapter6WindsOfFruits(meta, stageCfg, callbacks, audio, avatarConfig);
    if (num === 7) return buildChapter7AskSearchKnock(meta, stageCfg, callbacks, audio, avatarConfig);
    if (num === 8) return buildChapter8StandStrong(meta, stageCfg, callbacks, audio, options);
    if (num === 9) return buildChapter9AtSunset(meta, stageCfg, callbacks, audio, avatarConfig);
    if (num === 10) return buildChapter10PeopleNotBuilding(meta, stageCfg, callbacks, audio, avatarConfig);
    return buildChapter1LanternIsland(ALPHA_YOUTH_CHAPTERS_FALLBACK[0], ALPHA_YOUTH_CHAPTERS_FALLBACK[0].stageConfig, callbacks, audio, avatarConfig);
}

// ----------------------------------------------------------------------------
// CHAPTER 1 — The 24-Hour Island (Light 5 Big Question Lanterns -> Welcome Table)
// ----------------------------------------------------------------------------
function buildChapter1LanternIsland(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#3B2340', stageCfg.fogDensity || 0.015);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 240);

    scene.add(createSkyDome(stageCfg.skyTop || '#1E1B4B', stageCfg.skyMid || '#EA580C', stageCfg.skyBottom || '#FDE68A'));
    scene.add(new THREE.HemisphereLight(0xffd7a8, 0x2e233b, 0.98));

    const sun = new THREE.DirectionalLight(0xffb86c, 1.9);
    sun.position.set(18, 22, -16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    scene.add(sun);

    // Warm sunset sea + sandy beach + lush island plateau
    const sea = new THREE.Mesh(
        new THREE.CircleGeometry(95, 40),
        new THREE.MeshStandardMaterial({ color: 0x1d4e68, emissive: 0x7c2d12, emissiveIntensity: 0.28, roughness: 0.25, metalness: 0.3 })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.55;
    scene.add(sea);

    const beach = new THREE.Mesh(
        new THREE.CylinderGeometry(18.5, 20.5, 0.7, 32),
        new THREE.MeshStandardMaterial({ color: 0xf6d39c, roughness: 0.9, flatShading: true })
    );
    beach.position.y = -0.35;
    beach.receiveShadow = true;
    scene.add(beach);

    const meadow = new THREE.Mesh(
        new THREE.CylinderGeometry(15.2, 16.4, 0.45, 28),
        new THREE.MeshStandardMaterial({ color: 0x4d9254, roughness: 0.88, flatShading: true })
    );
    meadow.position.y = -0.05;
    meadow.receiveShadow = true;
    scene.add(meadow);

    // Instanced Palm/Island Trees & Seaside Boulders (60 FPS low draw calls)
    const treePos = [
        [-11.5, -6.2], [-12.4, 3.8], [-8.8, 10.6], [10.8, 8.8], [12.5, 1.4],
        [8.4, -10.8], [-4.5, -12.4], [2.4, 12.6], [-10.2, -10.2], [11.8, -6.5]
    ];
    const trunkInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.16, 0.28, 2.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x784c32, roughness: 0.9, flatShading: true }),
        treePos.length
    );
    const crownInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(1.35, 2.2, 7),
        new THREE.MeshStandardMaterial({ color: 0x2f7d4d, roughness: 0.8, flatShading: true }),
        treePos.length
    );
    trunkInst.castShadow = true;
    crownInst.castShadow = true;
    const dummy = new THREE.Object3D();
    treePos.forEach(([tx, tz], idx) => {
        dummy.position.set(tx, 1.3, tz);
        dummy.rotation.set(0.08 * Math.sin(idx), idx * 0.9, 0.08 * Math.cos(idx));
        dummy.scale.setScalar(0.9 + (idx % 3) * 0.14);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(tx, 3.0, tz);
        dummy.updateMatrix();
        crownInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    scene.add(trunkInst, crownInst);

    const boulderCoords = [[10.6, -8.8, 1.1], [-13.2, -1.5, 0.9], [6.2, 11.4, 0.85], [-6.8, -11.2, 0.95]];
    const boulderInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.95, 0),
        new THREE.MeshStandardMaterial({ color: 0xa89f91, roughness: 0.92, flatShading: true }),
        boulderCoords.length
    );
    boulderCoords.forEach(([bx, bz, sc], idx) => {
        dummy.position.set(bx, 0.45 * sc, bz);
        dummy.rotation.set(idx * 0.4, idx * 1.1, 0);
        dummy.scale.set(sc * 1.2, sc * 0.8, sc);
        dummy.updateMatrix();
        boulderInst.setMatrixAt(idx, dummy.matrix);
    });
    boulderInst.instanceMatrix.needsUpdate = true;
    scene.add(boulderInst);

    // Central Welcome Table (lights up radiantly once all 5 lanterns are lit)
    const tableGroup = new THREE.Group();
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.78, flatShading: true });
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.05, 0.25, 14), tableMat);
    tableTop.position.y = 1.02;
    tableTop.castShadow = true;
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.85, 0.95, 10), tableMat);
    tableBase.position.y = 0.48;
    const centerFlame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xea580c,
            emissiveIntensity: 0.35,
            roughness: 0.25
        })
    );
    centerFlame.position.y = 1.62;
    const tableLight = new THREE.PointLight(0xffb454, 0.7, 16);
    tableLight.position.set(0, 2.4, 0);
    tableGroup.add(tableTop, tableBase, centerFlame, tableLight);
    for (let s = 0; s < 5; s += 1) {
        const ang = (s / 5) * Math.PI * 2;
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.56, 8), tableMat);
        stool.position.set(Math.cos(ang) * 2.95, 0.28, Math.sin(ang) * 2.95);
        tableGroup.add(stool);
    }
    scene.add(tableGroup);

    // 5 Big Question Lanterns
    const labels = stageCfg.objectiveLabels || ['Happiness', 'Bucket List', 'Purpose', 'Dreams', 'Truth'];
    const prompts = stageCfg.objectivePrompts || [];
    const lanternPositions = [
        { x: -7.8, z: -5.4 },
        { x: 7.4, z: -6.2 },
        { x: 9.2, z: 4.5 },
        { x: -0.6, z: 9.6 },
        { x: -9.2, z: 3.4 }
    ];
    const lanterns = lanternPositions.map((pos, idx) => {
        const g = new THREE.Group();
        g.position.set(pos.x, 0, pos.z);

        const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.11, 2.35, 6),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
        );
        pole.position.y = 1.18;
        g.add(pole);

        const orbMat = new THREE.MeshStandardMaterial({
            color: 0xd6d3d1,
            emissive: 0x78350f,
            emissiveIntensity: 0.35,
            roughness: 0.32
        });
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), orbMat);
        orb.position.y = 2.45;
        orb.scale.set(0.95, 1.35, 0.95);
        g.add(orb);

        const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.85, 1.1, 22),
            new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.2;
        g.add(halo);

        const tag = createFloatingLabel(labels[idx] || `Lantern ${idx + 1}`, '#EA580C');
        tag.position.set(0, 3.45, 0);
        g.add(tag);

        const light = new THREE.PointLight(0xff9e44, 0.2, 9);
        light.position.set(0, 2.5, 0);
        g.add(light);

        scene.add(g);
        return {
            index: idx,
            label: labels[idx] || `Lantern ${idx + 1}`,
            prompt: prompts[idx] || `${labels[idx]}: Lit with curiosity!`,
            group: g,
            orb,
            orbMat,
            halo,
            light,
            lit: false
        };
    });

    const player = createTravelerAvatar(1.8, avatarConfig);
    player.group.position.set(0, 0.18, 5.2);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: 11.4, y: 1.15, z: -9.6 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let litCount = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function igniteLantern(item) {
        if (item.lit) return;
        item.lit = true;
        litCount += 1;
        item.orbMat.color.setHex(0xfff7ed);
        item.orbMat.emissive.setHex(0xea580c);
        item.orbMat.emissiveIntensity = 2.2;
        item.light.intensity = 2.4;
        item.halo.material.color.setHex(0xfde047);
        item.halo.material.opacity = 0.85;
        spawnShockwaveRing(vfxGroup, activeVfx, item.group.position.x, 0.24, item.group.position.z, 0xfdba74, 6.2);
        spawnSparkleBurst(vfxGroup, activeVfx, item.group.position.x, 2.3, item.group.position.z, 0xfde047, 10);
        if (audio && typeof audio.playBeaconLight === 'function') audio.playBeaconLight();
        callbacks.notifyPrompt(item.prompt);
        callbacks.notifyProgress({
            objectivesCompleted: litCount,
            totalObjectives: lanterns.length,
            spriteFound: sprite.found,
            hintText: litCount < lanterns.length
                ? `${litCount} / ${lanterns.length} lanterns lit — keep exploring the island!`
                : 'All 5 lanterns lit! The Welcome Table is glowing!'
        });
        if (litCount >= lanterns.length) {
            centerFlame.material.emissiveIntensity = 2.6;
            tableLight.intensity = 3.8;
            spawnShockwaveRing(vfxGroup, activeVfx, 0, 0.26, 0, 0xfde047, 11.5);
            spawnSparkleBurst(vfxGroup, activeVfx, 0, 2.2, 0, 0xfdba74, 16);
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.15;
        }
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.6;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.24, pz, 0xfdba74, 5.5);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();
        lanterns.forEach((item) => {
            if (!item.lit && Math.hypot(item.group.position.x - px, item.group.position.z - pz) <= 5.0) {
                igniteLantern(item);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.4) {
            collectSprite();
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.4, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: litCount,
            totalObjectives: lanterns.length,
            spriteFound: true
        });
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Light',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted: litCount,
            totalObjectives: lanterns.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.6,
            badgeIcon: '🏮'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);

            const speed = 7.4;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                const nx = player.group.position.x + mx * speed * dt;
                const nz = player.group.position.z + mz * speed * dt;
                const distFromCenter = Math.hypot(nx, nz);
                if (distFromCenter < 15.8 && distFromCenter > 2.45) {
                    player.group.position.x = nx;
                    player.group.position.z = nz;
                } else if (distFromCenter <= 2.45) {
                    const ang = Math.atan2(nz, nx);
                    player.group.position.x = Math.cos(ang) * 2.5;
                    player.group.position.z = Math.sin(ang) * 2.5;
                }
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.18 + Math.abs(Math.sin(t * 10)) * 0.09;
            } else {
                player.group.position.y = 0.18;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            lanterns.forEach((item, idx) => {
                item.orb.rotation.y = t * (item.lit ? 1.8 : 0.7) + idx;
                item.orb.position.y = 2.45 + Math.sin(t * 2.3 + idx) * 0.12;
                if (!item.lit && Math.hypot(item.group.position.x - px, item.group.position.z - pz) < 2.35) {
                    igniteLantern(item);
                }
            });

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.5) {
                    collectSprite();
                }
            }

            centerFlame.rotation.y = t * 1.4;
            centerFlame.position.y = 1.62 + Math.sin(t * 2.8) * 0.1;

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.85, 11.2, pz + 13.5), 1 - Math.exp(-dt * 6));
            camera.lookAt(px * 0.75, 1.4, pz - 0.8);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: litCount,
                        totalObjectives: lanterns.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 2 — Quiet! Be Still! (3D Storm Lake Boat + Stillness Pulse + 4 Beacons)
// ----------------------------------------------------------------------------
function buildChapter2StormBoat(meta, stageCfg, callbacks, audio) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#13203A', stageCfg.fogDensity || 0.017);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);

    scene.add(createSkyDome(stageCfg.skyTop || '#0B132B', stageCfg.skyMid || '#1C2541', stageCfg.skyBottom || '#3A506B'));
    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.88));

    const moonLight = new THREE.DirectionalLight(0xcbd5e1, 1.35);
    moonLight.position.set(-16, 24, -18);
    moonLight.castShadow = true;
    scene.add(moonLight);

    // Animated Low-Poly Storm Lake Surface
    const lakeGeo = new THREE.PlaneGeometry(76, 76, 26, 26);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a5f,
        emissive: 0x0f172a,
        emissiveIntensity: 0.45,
        roughness: 0.24,
        metalness: 0.38,
        flatShading: true
    });
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.receiveShadow = true;
    scene.add(lakeMesh);

    const lakePosAttr = lakeGeo.attributes.position;
    const lakeBaseXZ = new Float32Array(lakePosAttr.count * 2);
    for (let i = 0; i < lakePosAttr.count; i += 1) {
        lakeBaseXZ[i * 2] = lakePosAttr.getX(i);
        lakeBaseXZ[i * 2 + 1] = lakePosAttr.getZ(i);
    }

    // Instanced Perimeter Rocky Mountains
    const rockCount = 18;
    const rockInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(4.2, 9.5, 6),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92, flatShading: true }),
        rockCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i += 1) {
        const ang = (i / rockCount) * Math.PI * 2;
        const rad = 25 + (i % 3) * 3.5;
        dummy.position.set(Math.cos(ang) * rad, 2.2, Math.sin(ang) * rad);
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(1 + (i % 2) * 0.4, 0.8 + (i % 4) * 0.25, 1);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    scene.add(rockInst);

    // Player Wooden 3D Boat with Glowing Prow Lantern
    const boatGroup = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82, flatShading: true });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 2.2), woodMat);
    hull.position.y = 0.22;
    hull.castShadow = true;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.0, 4), woodMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.25, 1.4);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 6), woodMat);
    mast.position.set(0, 1.25, -0.15);
    const sail = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 1.65, 3),
        new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: 0xfdba74, emissiveIntensity: 0.3, roughness: 0.65 })
    );
    sail.position.set(0, 1.35, 0.2);
    sail.scale.set(0.35, 1, 1.1);
    const prowLantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: 0xf59e0b, emissiveIntensity: 2.2, roughness: 0.2 })
    );
    prowLantern.position.set(0, 0.82, 1.48);
    const boatLight = new THREE.PointLight(0xffb454, 2.4, 15);
    boatLight.position.set(0, 1.3, 1.4);
    boatGroup.add(hull, bow, mast, sail, prowLantern, boatLight);
    boatGroup.position.set(0, 0.15, 10.5);
    scene.add(boatGroup);

    // 4 Story Beacons (History, Goodness, Teaching, Resurrection)
    const labels = stageCfg.objectiveLabels || ['History', 'Goodness', 'Teaching', 'Resurrection'];
    const prompts = stageCfg.objectivePrompts || [];
    const beaconCoords = [
        { x: -10.5, z: 3.5 },
        { x: 10.8, z: 2.4 },
        { x: -9.6, z: -9.8 },
        { x: 9.8, z: -10.4 }
    ];
    const beacons = beaconCoords.map((pos, idx) => {
        const g = new THREE.Group();
        g.position.set(pos.x, 0.15, pos.z);

        const buoy = new THREE.Mesh(
            new THREE.CylinderGeometry(0.95, 1.1, 0.45, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85, flatShading: true })
        );
        g.add(buoy);

        const crystalMat = new THREE.MeshStandardMaterial({
            color: 0x94a3b8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.6,
            roughness: 0.22
        });
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), crystalMat);
        crystal.position.y = 1.45;
        crystal.scale.set(0.9, 1.5, 0.9);
        g.add(crystal);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(1.15, 1.48, 24),
            new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.25;
        g.add(ring);

        const tag = createFloatingLabel(labels[idx] || `Beacon ${idx + 1}`, '#38BDF8');
        tag.position.set(0, 2.75, 0);
        g.add(tag);

        const light = new THREE.PointLight(0x38bdf8, 0.6, 12);
        light.position.set(0, 1.8, 0);
        g.add(light);

        scene.add(g);
        return {
            index: idx,
            label: labels[idx],
            prompt: prompts[idx] || `${labels[idx]} beacon uncovered!`,
            group: g,
            crystal,
            crystalMat,
            ring,
            light,
            lit: false
        };
    });

    // Starlit islet + Hidden Ember Sprite in NW corner
    const spriteCoord = stageCfg.spriteCoord || { x: -13.2, y: 1.25, z: -12.4 };
    const islet = new THREE.Mesh(
        new THREE.CylinderGeometry(1.6, 2.2, 0.85, 8),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, flatShading: true })
    );
    islet.position.set(spriteCoord.x, 0.1, spriteCoord.z);
    scene.add(islet);

    const sprite = createHiddenEmberSprite(spriteCoord);
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let litCount = 0;
    let calmTimer = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function lightBeacon(item) {
        if (item.lit) return;
        item.lit = true;
        litCount += 1;
        item.crystalMat.color.setHex(0xfff7ed);
        item.crystalMat.emissive.setHex(0xf59e0b);
        item.crystalMat.emissiveIntensity = 2.4;
        item.ring.material.color.setHex(0xfde047);
        item.ring.material.opacity = 0.9;
        item.light.color.setHex(0xfdba74);
        item.light.intensity = 2.8;
        spawnShockwaveRing(vfxGroup, activeVfx, item.group.position.x, 0.35, item.group.position.z, 0xfde047, 7.0);
        spawnSparkleBurst(vfxGroup, activeVfx, item.group.position.x, 1.8, item.group.position.z, 0x7dd3fc, 12);
        if (audio && typeof audio.playBeaconLight === 'function') audio.playBeaconLight();
        callbacks.notifyPrompt(item.prompt);
        callbacks.notifyProgress({
            objectivesCompleted: litCount,
            totalObjectives: beacons.length,
            spriteFound: sprite.found,
            hintText: litCount < beacons.length
                ? `${litCount} / ${beacons.length} story beacons lit — tap Be Still to calm storm waves!`
                : 'Quiet! Be still! The storm lake is completely calm!'
        });
        if (litCount >= beacons.length) {
            calmTimer = 99;
            spawnShockwaveRing(vfxGroup, activeVfx, boatGroup.position.x, 0.35, boatGroup.position.z, 0x7dd3fc, 15.0);
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.25;
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.5, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: litCount,
            totalObjectives: beacons.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 3.2;
        calmTimer = 5.4;
        const bx = boatGroup.position.x;
        const bz = boatGroup.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, bx, 0.35, bz, 0x7dd3fc, 13.5);
        spawnShockwaveRing(vfxGroup, activeVfx, bx, 0.42, bz, 0xfdba74, 8.5);
        if (audio && typeof audio.playWaterChime === 'function') audio.playWaterChime();
        callbacks.notifyPrompt('Stillness Pulse: "Quiet! Be still!" — the waves calm beneath your boat.');
        beacons.forEach((b) => {
            if (!b.lit && Math.hypot(b.group.position.x - bx, b.group.position.z - bz) <= 5.2) {
                lightBeacon(b);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - bx, sprite.group.position.z - bz) <= 4.6) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Be Still',
        getHudState: () => ({
            objectivesCompleted: litCount,
            totalObjectives: beacons.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 3.2,
            badgeIcon: '⛵'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);
            if (calmTimer > 0) calmTimer = Math.max(0, calmTimer - dt);

            const baseStorm = Math.max(0.15, 1.0 - litCount * 0.2);
            const stormFactor = calmTimer > 0
                ? 0.08
                : baseStorm * (0.68 + 0.32 * Math.sin(t * 0.9));

            // Animate lake wave vertices smoothly
            for (let i = 0; i < lakePosAttr.count; i += 1) {
                const vx = lakeBaseXZ[i * 2];
                const vz = lakeBaseXZ[i * 2 + 1];
                const waveY = (Math.sin(vx * 0.28 + t * 2.4) + Math.cos(vz * 0.25 - t * 2.0)) * 0.42 * stormFactor;
                lakePosAttr.setY(i, waveY);
            }
            lakePosAttr.needsUpdate = true;

            const speed = calmTimer > 0 ? 8.8 : 6.9;
            const driftX = calmTimer > 0 ? 0 : Math.sin(t * 1.1) * 0.85 * stormFactor;
            const mx = inputVec.x;
            const mz = inputVec.z;
            const nextX = Math.max(-16.5, Math.min(16.5, boatGroup.position.x + (mx * speed + driftX) * dt));
            const nextZ = Math.max(-16.5, Math.min(16.5, boatGroup.position.z + mz * speed * dt));
            boatGroup.position.x = nextX;
            boatGroup.position.z = nextZ;

            if (Math.hypot(mx, mz) > 0.08) {
                const targetYaw = Math.atan2(mx, mz);
                boatGroup.rotation.y = targetYaw;
            }
            boatGroup.position.y = 0.16 + Math.sin(t * 2.8) * 0.22 * stormFactor;
            boatGroup.rotation.z = Math.sin(t * 2.5) * 0.16 * stormFactor;
            boatGroup.rotation.x = Math.cos(t * 2.1) * 0.1 * stormFactor;

            const bx = boatGroup.position.x;
            const bz = boatGroup.position.z;

            beacons.forEach((b, idx) => {
                b.group.position.y = 0.14 + Math.sin(t * 2.2 + idx) * 0.14 * stormFactor;
                b.crystal.rotation.y = t * (b.lit ? 2.1 : 0.9) + idx;
                if (!b.lit && Math.hypot(b.group.position.x - bx, b.group.position.z - bz) < 2.85) {
                    lightBeacon(b);
                }
            });

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.22;
                sprite.core.rotation.y = t * 2.6;
                if (Math.hypot(sprite.group.position.x - bx, sprite.group.position.z - bz) < 3.1) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(bx * 0.82, 11.8, bz + 14.5), 1 - Math.exp(-dt * 5.5));
            camera.lookAt(bx * 0.72, 0.9, bz - 1.2);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: litCount,
                        totalObjectives: beacons.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 3 — The Road Home (3 Ember Shards -> Bridge of Grace -> Lighthouse)
// ----------------------------------------------------------------------------
function buildChapter3RoadHome(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#2B1D36', stageCfg.fogDensity || 0.0155);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);

    scene.add(createSkyDome(stageCfg.skyTop || '#1E1B3A', stageCfg.skyMid || '#7C2D12', stageCfg.skyBottom || '#FDBA74'));
    scene.add(new THREE.HemisphereLight(0xfdba74, 0x1e1b3a, 0.82));

    const duskSun = new THREE.DirectionalLight(0xffb454, 1.55);
    duskSun.position.set(12, 18, -22);
    duskSun.castShadow = true;
    scene.add(duskSun);

    // Chasm Mist Plane Below
    const chasm = new THREE.Mesh(
        new THREE.PlaneGeometry(90, 90),
        new THREE.MeshBasicMaterial({ color: 0x1a1328 })
    );
    chasm.rotation.x = -Math.PI / 2;
    chasm.position.y = -4.2;
    scene.add(chasm);

    // Southern Wasteland Plateau (z: 0 to +16)
    const southPlateau = new THREE.Mesh(
        new THREE.BoxGeometry(30, 3.2, 17),
        new THREE.MeshStandardMaterial({ color: 0x6b584d, roughness: 0.92, flatShading: true })
    );
    southPlateau.position.set(0, -1.6, 8.5);
    southPlateau.receiveShadow = true;
    scene.add(southPlateau);

    // Northern Welcoming Headland (z: -9 to -21)
    const northPlateau = new THREE.Mesh(
        new THREE.BoxGeometry(24, 3.2, 13),
        new THREE.MeshStandardMaterial({ color: 0x5c8056, roughness: 0.86, flatShading: true })
    );
    northPlateau.position.set(0, -1.6, -15.5);
    northPlateau.receiveShadow = true;
    scene.add(northPlateau);

    // Instanced Canyon Boulders
    const mesaCoords = [
        [-11.8, 3.2, 1.4], [11.6, 4.4, 1.3], [-9.2, 13.4, 1.5], [10.2, 13.2, 1.4],
        [-5.2, 2.2, 0.8], [5.8, 2.4, 0.85], [-8.8, -14.2, 1.2], [8.8, -14.0, 1.25]
    ];
    const mesaInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(1.1, 0),
        new THREE.MeshStandardMaterial({ color: 0x786258, roughness: 0.92, flatShading: true }),
        mesaCoords.length
    );
    const dummy = new THREE.Object3D();
    mesaCoords.forEach(([mx, mz, sc], idx) => {
        dummy.position.set(mx, 0.55 * sc, mz);
        dummy.rotation.set(0.2 * idx, idx * 1.1, 0);
        dummy.scale.set(sc * 1.2, sc * 0.95, sc);
        dummy.updateMatrix();
        mesaInst.setMatrixAt(idx, dummy.matrix);
    });
    mesaInst.instanceMatrix.needsUpdate = true;
    scene.add(mesaInst);

    // Father's Lighthouse on Northern Headland (z: -14.6)
    const lighthouseGroup = new THREE.Group();
    lighthouseGroup.position.set(0, 0, -14.6);
    const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.55, 7.6, 12),
        new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.52, flatShading: true })
    );
    tower.position.y = 3.8;
    tower.castShadow = true;
    const band = new THREE.Mesh(
        new THREE.CylinderGeometry(1.22, 1.35, 1.3, 12),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 })
    );
    band.position.y = 4.6;
    const lampCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.82, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: 0xf59e0b, emissiveIntensity: 2.6, roughness: 0.15 })
    );
    lampCore.position.y = 8.1;
    const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.3, 1.35, 10),
        new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.65, flatShading: true })
    );
    roof.position.y = 9.3;
    const beamPivot = new THREE.Group();
    beamPivot.position.y = 8.1;
    const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 14, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    beamCone.rotation.x = Math.PI / 2;
    beamCone.position.z = 7.2;
    beamPivot.add(beamCone);
    const lhLight = new THREE.PointLight(0xffc978, 3.2, 28);
    lhLight.position.y = 8.1;
    const lhHalo = new THREE.Mesh(
        new THREE.RingGeometry(2.2, 2.75, 28),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
    );
    lhHalo.rotation.x = -Math.PI / 2;
    lhHalo.position.y = 0.08;
    const lhTag = createFloatingLabel("Father's Lighthouse", '#EA580C');
    lhTag.position.set(0, 10.7, 0);
    lighthouseGroup.add(tower, band, lampCore, roof, beamPivot, lhLight, lhHalo, lhTag);
    scene.add(lighthouseGroup);

    // 3 Bridge of Grace Spans across the chasm (z: -1.5, -4.5, -7.5)
    const bridgeSpans = [-1.5, -4.5, -7.5].map((zPos) => {
        const g = new THREE.Group();
        g.position.set(0, -1.8, zPos);
        g.visible = false;
        const deck = new THREE.Mesh(
            new THREE.BoxGeometry(3.6, 0.34, 3.05),
            new THREE.MeshStandardMaterial({
                color: 0xfef3c7,
                emissive: 0xea580c,
                emissiveIntensity: 0.85,
                roughness: 0.28
            })
        );
        const railL = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.55, 3.0),
            new THREE.MeshStandardMaterial({ color: 0xfdba74, emissive: 0xea580c, emissiveIntensity: 1.2 })
        );
        railL.position.set(-1.7, 0.35, 0);
        const railR = railL.clone();
        railR.position.x = 1.7;
        g.add(deck, railL, railR);
        scene.add(g);
        return { group: g, targetY: -0.08, active: false };
    });

    // 3 Ember Shards on the Southern Ridge
    const labels = stageCfg.objectiveLabels || ['First Span', 'Second Span', 'Third Span', 'Father’s Lighthouse'];
    const prompts = stageCfg.objectivePrompts || [];
    const shardCoords = [
        { x: -8.6, z: 9.8 },
        { x: 9.0, z: 8.6 },
        { x: 0.2, z: 3.4 }
    ];
    const shards = shardCoords.map((pos, idx) => {
        const g = new THREE.Group();
        g.position.set(pos.x, 0, pos.z);
        const core = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.46, 0),
            new THREE.MeshStandardMaterial({
                color: 0xfff7ed,
                emissive: 0xea580c,
                emissiveIntensity: 2.0,
                roughness: 0.2
            })
        );
        core.position.y = 1.35;
        core.scale.set(0.85, 1.35, 0.85);
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.75, 1.0, 20),
            new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        const tag = createFloatingLabel(labels[idx] || `Shard ${idx + 1}`, '#EA580C');
        tag.position.set(0, 2.35, 0);
        g.add(core, ring, tag);
        scene.add(g);
        return { index: idx, group: g, core, prompt: prompts[idx], collected: false };
    });

    // Player starts carrying a dim lantern on the far edge of the wasteland
    const player = createTravelerAvatar(0.85, avatarConfig);
    player.group.position.set(0, 0.02, 13.8);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: -11.0, y: 1.15, z: 7.2 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let shardsCollected = 0;
    let objectivesCompleted = 0;
    const totalObjectives = 4;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function collectShard(shard) {
        if (shard.collected) return;
        shard.collected = true;
        shard.group.visible = false;
        shardsCollected += 1;
        objectivesCompleted = shardsCollected;

        // Extend the next span of the Bridge of Grace
        const span = bridgeSpans[shardsCollected - 1];
        if (span) {
            span.active = true;
            span.group.visible = true;
        }
        player.light.intensity = 0.9 + shardsCollected * 0.75;
        spawnShockwaveRing(vfxGroup, activeVfx, shard.group.position.x, 0.14, shard.group.position.z, 0xfdba74, 6.2);
        spawnSparkleBurst(vfxGroup, activeVfx, shard.group.position.x, 1.4, shard.group.position.z, 0xfde047, 12);
        if (audio && typeof audio.playBeaconLight === 'function') audio.playBeaconLight();
        callbacks.notifyPrompt(shard.prompt || 'A golden span of the Bridge of Grace rises across the chasm!');
        callbacks.notifyProgress({
            objectivesCompleted,
            totalObjectives,
            spriteFound: sprite.found,
            hintText: shardsCollected < 3
                ? `Bridge of Grace ${shardsCollected}/3 built — gather the remaining ember shards!`
                : 'The Bridge of Grace is complete! Walk across to the Father’s Lighthouse!'
        });
    }

    function reachLighthouse() {
        if (objectivesCompleted >= totalObjectives) return;
        objectivesCompleted = totalObjectives;
        spawnShockwaveRing(vfxGroup, activeVfx, 0, 0.18, -14.6, 0xfde047, 12.0);
        spawnSparkleBurst(vfxGroup, activeVfx, 0, 2.4, -14.6, 0xfdba74, 18);
        if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
        callbacks.notifyPrompt(prompts[3] || 'Welcome Home: You are seen, valued, and welcomed with open arms.');
        callbacks.notifyProgress({
            objectivesCompleted,
            totalObjectives,
            spriteFound: sprite.found,
            hintText: 'Welcome home!'
        });
        celebrateTimer = 1.2;
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.4, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted,
            totalObjectives,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.6;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.14, pz, 0xfdba74, 5.5);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();
        shards.forEach((s) => {
            if (!s.collected && Math.hypot(s.group.position.x - px, s.group.position.z - pz) <= 4.8) {
                collectShard(s);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.4) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Shine',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted,
            totalObjectives,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.6,
            badgeIcon: '🌉'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);

            beamPivot.rotation.y = Math.sin(t * 0.55) * 0.72;

            bridgeSpans.forEach((span) => {
                if (span.active) {
                    span.group.position.y += (span.targetY - span.group.position.y) * (1 - Math.exp(-dt * 5.5));
                }
            });

            const speed = 7.4;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                let nx = Math.max(-13.4, Math.min(13.4, player.group.position.x + mx * speed * dt));
                let nz = Math.max(-19.5, Math.min(15.6, player.group.position.z + mz * speed * dt));

                const bridgeComplete = shardsCollected >= 3;
                // Keep player safely on south plateau, bridge corridor, or north headland
                if (nz < 0.25 && nz > -9.2) {
                    if (!bridgeComplete) {
                        nz = 0.25;
                    } else {
                        nx = Math.max(-1.65, Math.min(1.65, nx));
                    }
                } else if (nz <= -9.2) {
                    nx = Math.max(-10.8, Math.min(10.8, nx));
                }

                player.group.position.x = nx;
                player.group.position.z = nz;
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.02 + Math.abs(Math.sin(t * 10)) * 0.09;
            } else {
                player.group.position.y = 0.02;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            shards.forEach((s, idx) => {
                if (!s.collected) {
                    s.core.rotation.y = t * 1.9 + idx;
                    s.core.position.y = 1.35 + Math.sin(t * 2.6 + idx) * 0.16;
                    if (Math.hypot(s.group.position.x - px, s.group.position.z - pz) < 2.2) {
                        collectShard(s);
                    }
                }
            });

            if (shardsCollected >= 3 && objectivesCompleted < totalObjectives) {
                if (Math.hypot(px, pz - (-14.6)) < 3.4) {
                    reachLighthouse();
                }
            }

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.4) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.78, 10.8, pz + 13.8), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.65, 1.8, pz - 3.5);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted,
                        totalObjectives,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 4 — Called Friends (Grey Valley -> Vibrant Living Color via 5 Beacons)
// ----------------------------------------------------------------------------
function buildChapter4CalledFriends(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    const startFogCol = new THREE.Color('#475569');
    const warmFogCol = new THREE.Color('#3b2838');
    scene.fog = new THREE.FogExp2(startFogCol.getHex(), stageCfg.fogDensity || 0.016);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 240);

    const skyDome = createSkyDome('#334155', '#64748B', '#CBD5E1');
    scene.add(skyDome);

    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x334155, 0.9);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xe2e8f0, 1.45);
    sun.position.set(14, 22, 12);
    sun.castShadow = true;
    scene.add(sun);

    // Ground plane transitions from muted slate to lush warm meadow
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9, flatShading: true });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(24, 36), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // 44 Instanced Grove Trees (per-instance color shifts grey -> vibrant emerald/gold!)
    const treeCount = 44;
    const treeData = [];
    const trunkGeo = new THREE.CylinderGeometry(0.15, 0.24, 1.5, 6);
    const crownGeo = new THREE.ConeGeometry(1.05, 2.5, 7);
    const trunkInst = new THREE.InstancedMesh(
        trunkGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }),
        treeCount
    );
    const crownInst = new THREE.InstancedMesh(
        crownGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true }),
        treeCount
    );
    trunkInst.castShadow = true;
    crownInst.castShadow = true;

    const greyCrown = new THREE.Color(0x78716c);
    const greyTrunk = new THREE.Color(0x57534e);
    const warmTrunk = new THREE.Color(0x784c32);
    const vividPalette = [0x22c55e, 0x16a34a, 0x4ade80, 0xf59e0b, 0xfb923c];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < treeCount; i += 1) {
        const ring = i < 16 ? 7.5 : (i < 32 ? 12.5 : 16.8);
        const ang = (i / (i < 16 ? 16 : 14)) * Math.PI * 2 + (i * 0.37);
        const tx = Math.cos(ang) * (ring + Math.sin(i * 2.1) * 1.6);
        const tz = Math.sin(ang) * (ring + Math.cos(i * 1.9) * 1.6);
        const sc = 0.8 + (i % 4) * 0.16;

        dummy.position.set(tx, 0.72 * sc, tz);
        dummy.rotation.set(0, i * 0.9, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tx, 2.25 * sc, tz);
        dummy.updateMatrix();
        crownInst.setMatrixAt(i, dummy.matrix);

        trunkInst.setColorAt(i, greyTrunk);
        crownInst.setColorAt(i, greyCrown);
        treeData.push({
            x: tx,
            z: tz,
            targetColor: new THREE.Color(vividPalette[i % vividPalette.length]),
            bloom: 0,
            activated: false
        });
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (trunkInst.instanceColor) trunkInst.instanceColor.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    scene.add(trunkInst, crownInst);

    // 5 Friendship Beacons
    const labels = stageCfg.objectiveLabels || ['Honesty', 'Trust', 'Forgiveness', 'Presence', 'New Life'];
    const prompts = stageCfg.objectivePrompts || [];
    const beaconCoords = [
        { x: -8.8, z: 4.5 },
        { x: 8.6, z: 3.8 },
        { x: -7.5, z: -7.4 },
        { x: 8.2, z: -7.8 },
        { x: 0.0, z: -1.4 }
    ];
    const beacons = beaconCoords.map((pos, idx) => {
        const g = new THREE.Group();
        g.position.set(pos.x, 0, pos.z);
        const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(0.65, 0.82, 0.85, 8),
            new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88, flatShading: true })
        );
        plinth.position.y = 0.42;
        const orbMat = new THREE.MeshStandardMaterial({
            color: 0xa8a29e,
            emissive: 0x475569,
            emissiveIntensity: 0.4,
            roughness: 0.25
        });
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), orbMat);
        orb.position.y = 1.55;
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.95, 1.22, 22),
            new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        const tag = createFloatingLabel(labels[idx] || `Beacon ${idx + 1}`, '#F59E0B');
        tag.position.set(0, 2.65, 0);
        const light = new THREE.PointLight(0xf59e0b, 0.2, 12);
        light.position.set(0, 1.8, 0);
        g.add(plinth, orb, ring, tag, light);
        scene.add(g);
        return { index: idx, group: g, orb, orbMat, ring, light, prompt: prompts[idx], lit: false };
    });

    const player = createTravelerAvatar(1.8, avatarConfig);
    player.group.position.set(0, 0.02, 11.2);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: 12.2, y: 1.15, z: 6.8 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let litCount = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;
    const tmpCol = new THREE.Color();
    const greyGround = new THREE.Color(0x6b7280);
    const vividGround = new THREE.Color(0x4d8e53);

    function activateBeacon(item) {
        if (item.lit) return;
        item.lit = true;
        litCount += 1;
        item.orbMat.color.setHex(0xfff7ed);
        item.orbMat.emissive.setHex(0xea580c);
        item.orbMat.emissiveIntensity = 2.2;
        item.ring.material.color.setHex(0x4ade80);
        item.ring.material.opacity = 0.9;
        item.light.intensity = 2.6;

        spawnShockwaveRing(vfxGroup, activeVfx, item.group.position.x, 0.14, item.group.position.z, 0x4ade80, 11.0);
        spawnShockwaveRing(vfxGroup, activeVfx, item.group.position.x, 0.18, item.group.position.z, 0xfdba74, 7.0);
        spawnSparkleBurst(vfxGroup, activeVfx, item.group.position.x, 1.6, item.group.position.z, 0xfde047, 12);
        if (audio && typeof audio.playBeaconLight === 'function') audio.playBeaconLight();

        // Trigger nearby trees (and all remaining trees on final beacon) to bloom into vibrant color!
        const radius = litCount >= beacons.length ? 999 : 11.5;
        treeData.forEach((td) => {
            if (Math.hypot(td.x - item.group.position.x, td.z - item.group.position.z) <= radius) {
                td.activated = true;
            }
        });

        // Warm up global atmosphere progressively
        const ratio = litCount / beacons.length;
        groundMat.color.copy(greyGround).lerp(vividGround, ratio);
        scene.fog.color.copy(startFogCol).lerp(warmFogCol, ratio);
        hemi.color.setHex(ratio >= 0.6 ? 0xffd7a8 : 0xe2e8f0);
        sun.color.setHex(ratio >= 0.4 ? 0xffc98b : 0xe2e8f0);
        sun.intensity = 1.45 + ratio * 0.55;
        if (litCount === 3) {
            recolorSkyDome(skyDome, '#253358', '#9A5B47', '#FDE68A');
        } else if (litCount >= beacons.length) {
            recolorSkyDome(skyDome, '#1E2952', '#EA580C', '#FEF3C7');
        }

        callbacks.notifyPrompt(item.prompt || 'Living color flows through the valley!');
        callbacks.notifyProgress({
            objectivesCompleted: litCount,
            totalObjectives: beacons.length,
            spriteFound: sprite.found,
            hintText: litCount < beacons.length
                ? `${litCount} / ${beacons.length} Friendship Beacons awakened — watch the grove bloom!`
                : 'The entire valley is alive with golden-hour color!'
        });

        if (litCount >= beacons.length) {
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.25;
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.4, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: litCount,
            totalObjectives: beacons.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.6;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.14, pz, 0x4ade80, 6.2);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();
        beacons.forEach((b) => {
            if (!b.lit && Math.hypot(b.group.position.x - px, b.group.position.z - pz) <= 4.9) {
                activateBeacon(b);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.4) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Bloom',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted: litCount,
            totalObjectives: beacons.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.6,
            badgeIcon: '🌿'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);

            const speed = 7.6;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                const nx = player.group.position.x + mx * speed * dt;
                const nz = player.group.position.z + mz * speed * dt;
                if (Math.hypot(nx, nz) < 16.5) {
                    player.group.position.x = nx;
                    player.group.position.z = nz;
                }
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.02 + Math.abs(Math.sin(t * 10)) * 0.09;
            } else {
                player.group.position.y = 0.02;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            // Smoothly animate instanced tree colors from grey to vivid emerald & gold
            let colorsChanged = false;
            for (let i = 0; i < treeData.length; i += 1) {
                const td = treeData[i];
                if (td.activated && td.bloom < 1) {
                    td.bloom = Math.min(1, td.bloom + dt * 1.45);
                    tmpCol.copy(greyCrown).lerp(td.targetColor, td.bloom);
                    crownInst.setColorAt(i, tmpCol);
                    tmpCol.copy(greyTrunk).lerp(warmTrunk, td.bloom);
                    trunkInst.setColorAt(i, tmpCol);
                    colorsChanged = true;
                }
            }
            if (colorsChanged) {
                if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
                if (trunkInst.instanceColor) trunkInst.instanceColor.needsUpdate = true;
            }

            beacons.forEach((b, idx) => {
                b.orb.rotation.y = t * (b.lit ? 2.1 : 0.7) + idx;
                b.orb.position.y = 1.55 + Math.sin(t * 2.5 + idx) * 0.14;
                if (!b.lit && Math.hypot(b.group.position.x - px, b.group.position.z - pz) < 2.35) {
                    activateBeacon(b);
                }
            });

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.4) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.84, 11.4, pz + 13.6), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.74, 1.4, pz - 1.0);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: litCount,
                        totalObjectives: beacons.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 5 — Three Rhythms (Talk / Discover / Express Shrines -> Golden Sunrise)
// ----------------------------------------------------------------------------
function buildChapter5ThreeRhythms(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    const twilightFog = new THREE.Color('#201A36');
    const sunriseFog = new THREE.Color('#7C3F2C');
    scene.fog = new THREE.FogExp2(twilightFog.getHex(), stageCfg.fogDensity || 0.014);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);

    const skyDome = createSkyDome('#14132E', '#4C2A4E', '#7C2D12');
    scene.add(skyDome);

    const hemi = new THREE.HemisphereLight(0xa5b4fc, 0x1e1b4b, 0.85);
    scene.add(hemi);

    const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(3.4, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, fog: false })
    );
    sunOrb.position.set(0, -6.0, -56);
    scene.add(sunOrb);

    const sunLight = new THREE.DirectionalLight(0xffb454, 1.15);
    sunLight.position.set(0, 8, -28);
    sunLight.castShadow = true;
    scene.add(sunLight);

    // Mountain Sanctuary Courtyard Terrace
    const courtyard = new THREE.Mesh(
        new THREE.CylinderGeometry(16.8, 18.2, 0.8, 32),
        new THREE.MeshStandardMaterial({ color: 0x5c7c58, roughness: 0.86, flatShading: true })
    );
    courtyard.position.y = -0.4;
    courtyard.receiveShadow = true;
    scene.add(courtyard);

    const stonePlaza = new THREE.Mesh(
        new THREE.CylinderGeometry(7.2, 7.6, 0.22, 24),
        new THREE.MeshStandardMaterial({ color: 0xd6cfc7, roughness: 0.88, flatShading: true })
    );
    stonePlaza.position.y = 0.04;
    stonePlaza.receiveShadow = true;
    scene.add(stonePlaza);

    // Instanced Perimeter Pines & Stepping Stones
    const pineCount = 16;
    const pineTrunks = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.14, 0.24, 1.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4c3b, roughness: 0.9, flatShading: true }),
        pineCount
    );
    const pineCrowns = new THREE.InstancedMesh(
        new THREE.ConeGeometry(1.15, 2.6, 7),
        new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.82, flatShading: true }),
        pineCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pineCount; i += 1) {
        const ang = (i / pineCount) * Math.PI * 2 + 0.18;
        const rad = 13.8 + (i % 2) * 1.4;
        const px = Math.cos(ang) * rad;
        const pz = Math.sin(ang) * rad;
        dummy.position.set(px, 0.8, pz);
        dummy.scale.setScalar(0.95 + (i % 3) * 0.14);
        dummy.updateMatrix();
        pineTrunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(px, 2.5, pz);
        dummy.updateMatrix();
        pineCrowns.setMatrixAt(i, dummy.matrix);
    }
    pineTrunks.instanceMatrix.needsUpdate = true;
    pineCrowns.instanceMatrix.needsUpdate = true;
    scene.add(pineTrunks, pineCrowns);

    // 3 Ordered Sanctuary Shrines: 1. Talk (Chimes), 2. Discover (Scrolls), 3. Express (Sky Lanterns)
    const labels = stageCfg.objectiveLabels || [
        'Talk · Prayer Chimes',
        'Discover · Scripture Scrolls',
        'Express · Worship Lanterns'
    ];
    const prompts = stageCfg.objectivePrompts || [];

    const shrineConfigs = [
        { x: -8.6, z: 2.2, label: labels[0], prompt: prompts[0], kind: 'chimes' },
        { x: 8.6, z: 1.8, label: labels[1], prompt: prompts[1], kind: 'scrolls' },
        { x: 0.0, z: -9.4, label: labels[2], prompt: prompts[2], kind: 'lanterns' }
    ];

    const shrines = shrineConfigs.map((cfg, idx) => {
        const g = new THREE.Group();
        g.position.set(cfg.x, 0, cfg.z);

        const base = new THREE.Mesh(
            new THREE.CylinderGeometry(1.45, 1.7, 0.42, 10),
            new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.86, flatShading: true })
        );
        base.position.y = 0.21;
        g.add(base);

        const accentMat = new THREE.MeshStandardMaterial({
            color: 0xd6d3d1,
            emissive: 0x78350f,
            emissiveIntensity: 0.35,
            roughness: 0.25
        });

        const animParts = new THREE.Group();
        if (cfg.kind === 'chimes') {
            const frameL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.7, 6), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
            frameL.position.set(-0.9, 1.5, 0);
            const frameR = frameL.clone();
            frameR.position.x = 0.9;
            const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.22), accentMat);
            topBar.position.y = 2.8;
            g.add(frameL, frameR, topBar);
            for (let c = -2; c <= 2; c += 1) {
                const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.15 - Math.abs(c) * 0.14, 6), accentMat);
                tube.position.set(c * 0.34, 2.05, 0);
                animParts.add(tube);
            }
        } else if (cfg.kind === 'scrolls') {
            const lectern = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.75), new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.82 }));
            lectern.position.y = 0.95;
            g.add(lectern);
            const scrollA = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 8, 22), accentMat);
            scrollA.position.y = 2.15;
            const scrollB = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), accentMat);
            scrollB.position.y = 2.15;
            animParts.add(scrollA, scrollB);
        } else {
            const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 0.75, 10), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }));
            brazier.position.y = 0.78;
            g.add(brazier);
            const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), accentMat);
            orb.position.y = 1.95;
            orb.scale.set(0.95, 1.35, 0.95);
            animParts.add(orb);
        }
        g.add(animParts);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(1.75, 2.08, 26),
            new THREE.MeshBasicMaterial({
                color: idx === 0 ? 0xfde047 : 0x94a3b8,
                transparent: true,
                opacity: idx === 0 ? 0.85 : 0.32,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.09;
        g.add(ring);

        const tag = createFloatingLabel(`${idx + 1}. ${cfg.label}`, '#EA580C');
        tag.position.set(0, 3.65, 0);
        g.add(tag);

        const light = new THREE.PointLight(0xffb454, idx === 0 ? 0.9 : 0.15, 13);
        light.position.set(0, 2.4, 0);
        g.add(light);

        scene.add(g);
        return {
            index: idx,
            kind: cfg.kind,
            label: cfg.label,
            prompt: cfg.prompt,
            group: g,
            animParts,
            accentMat,
            ring,
            light,
            awakened: false
        };
    });

    // Rising Worship Sky Lanterns launched when Shrine 3 awakens
    const skyLanterns = [];
    const skyLanternGroup = new THREE.Group();
    scene.add(skyLanternGroup);

    const player = createTravelerAvatar(1.8, avatarConfig);
    player.group.position.set(0, 0.12, 8.6);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: -10.8, y: 1.2, z: -8.6 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let awakenedCount = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;
    let wrongOrderHintTimer = 0;

    function launchWorshipLanterns() {
        for (let i = 0; i < 16; i += 1) {
            const mesh = new THREE.Mesh(
                new THREE.CylinderGeometry(0.24, 0.18, 0.44, 7),
                new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfde68a : 0xfdba74, transparent: true, opacity: 0.95 })
            );
            const ang = (i / 16) * Math.PI * 2;
            const rad = 1.2 + (i % 4) * 1.4;
            mesh.position.set(Math.cos(ang) * rad, 1.4 + (i % 3) * 0.6, -9.4 + Math.sin(ang) * rad);
            skyLanternGroup.add(mesh);
            skyLanterns.push({ mesh, speedY: 1.8 + (i % 5) * 0.45, swayPhase: i * 0.8 });
        }
    }

    function awakenShrine(shrine) {
        if (shrine.awakened) return;
        if (shrine.index !== awakenedCount) {
            if (wrongOrderHintTimer <= 0) {
                wrongOrderHintTimer = 2.4;
                const nextShrine = shrines[awakenedCount];
                callbacks.notifyPrompt(`Awaken Shrine ${awakenedCount + 1} (${nextShrine ? nextShrine.label : ''}) first to follow the sunrise rhythm!`);
            }
            return;
        }
        shrine.awakened = true;
        awakenedCount += 1;

        shrine.accentMat.color.setHex(0xfff7ed);
        shrine.accentMat.emissive.setHex(0xea580c);
        shrine.accentMat.emissiveIntensity = 2.3;
        shrine.light.intensity = 3.0;
        shrine.ring.material.color.setHex(0x4ade80);
        shrine.ring.material.opacity = 0.9;

        // Highlight the next shrine in order
        if (awakenedCount < shrines.length) {
            shrines[awakenedCount].ring.material.color.setHex(0xfde047);
            shrines[awakenedCount].ring.material.opacity = 0.85;
            shrines[awakenedCount].light.intensity = 1.0;
        }

        spawnShockwaveRing(vfxGroup, activeVfx, shrine.group.position.x, 0.18, shrine.group.position.z, 0xfde047, 8.2);
        spawnSparkleBurst(vfxGroup, activeVfx, shrine.group.position.x, 2.2, shrine.group.position.z, 0xfdba74, 14);
        if (audio && typeof audio.playWaterChime === 'function') audio.playWaterChime();

        // Smoothly shift sky from twilight -> rose dawn -> radiant golden sunrise
        if (awakenedCount === 1) {
            recolorSkyDome(skyDome, '#241E4E', '#9A3412', '#FDBA74');
            hemi.color.setHex(0xfdba74);
            sunLight.intensity = 1.55;
        } else if (awakenedCount === 2) {
            recolorSkyDome(skyDome, '#1D4ED8', '#EA580C', '#FDE68A');
            hemi.color.setHex(0xfef3c7);
            sunLight.intensity = 1.95;
        } else {
            recolorSkyDome(skyDome, '#0284C7', '#F97316', '#FEF9C3');
            hemi.color.setHex(0xfffbeb);
            sunLight.intensity = 2.35;
            launchWorshipLanterns();
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.5;
        }

        const ratio = awakenedCount / shrines.length;
        scene.fog.color.copy(twilightFog).lerp(sunriseFog, ratio);

        callbacks.notifyPrompt(shrine.prompt || `${shrine.label} awakened!`);
        callbacks.notifyProgress({
            objectivesCompleted: awakenedCount,
            totalObjectives: shrines.length,
            spriteFound: sprite.found,
            hintText: awakenedCount < shrines.length
                ? `Next rhythm: Shrine ${awakenedCount + 1} — ${shrines[awakenedCount].label}`
                : 'Sunrise complete! Watch the Worship Lanterns rise into the morning sky!'
        });
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.4, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: awakenedCount,
            totalObjectives: shrines.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.6;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.18, pz, 0xfde047, 6.0);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();
        shrines.forEach((sh) => {
            if (!sh.awakened && Math.hypot(sh.group.position.x - px, sh.group.position.z - pz) <= 5.2) {
                awakenShrine(sh);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.5) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Awaken',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted: awakenedCount,
            totalObjectives: shrines.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.6,
            badgeIcon: '🌅'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);
            if (wrongOrderHintTimer > 0) wrongOrderHintTimer = Math.max(0, wrongOrderHintTimer - dt);

            const targetSunY = -4.0 + awakenedCount * 7.8;
            sunOrb.position.y += (targetSunY - sunOrb.position.y) * (1 - Math.exp(-dt * 2.5));

            const speed = 7.6;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                const nx = player.group.position.x + mx * speed * dt;
                const nz = player.group.position.z + mz * speed * dt;
                if (Math.hypot(nx, nz) < 15.2) {
                    player.group.position.x = nx;
                    player.group.position.z = nz;
                }
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.12 + Math.abs(Math.sin(t * 10)) * 0.09;
            } else {
                player.group.position.y = 0.12;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            shrines.forEach((sh, idx) => {
                if (sh.kind === 'chimes') {
                    sh.animParts.rotation.z = Math.sin(t * (sh.awakened ? 4.2 : 1.2)) * (sh.awakened ? 0.16 : 0.04);
                } else {
                    sh.animParts.rotation.y = t * (sh.awakened ? 1.9 : 0.5) + idx;
                }
                if (!sh.awakened && Math.hypot(sh.group.position.x - px, sh.group.position.z - pz) < 2.6) {
                    awakenShrine(sh);
                }
            });

            for (let i = 0; i < skyLanterns.length; i += 1) {
                const sl = skyLanterns[i];
                sl.mesh.position.y += sl.speedY * dt;
                sl.mesh.position.x += Math.sin(t * 1.4 + sl.swayPhase) * 0.35 * dt;
            }

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.4) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.82, 11.0, pz + 13.8), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.72, 1.8, pz - 2.2);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: awakenedCount,
                        totalObjectives: shrines.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}


// ----------------------------------------------------------------------------
// CHAPTER 6 — Winds of the 9 Fruits (Alpha Youth Day Pt. 1 · Golden Wind Currents)
// ----------------------------------------------------------------------------
function buildChapter6WindsOfFruits(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#1E3A5F', stageCfg.fogDensity || 0.0135);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);

    scene.add(createSkyDome(stageCfg.skyTop || '#0F172A', stageCfg.skyMid || '#0284C7', stageCfg.skyBottom || '#FEF3C7'));
    scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e3a5f, 1.0));

    const sun = new THREE.DirectionalLight(0xfde68a, 1.85);
    sun.position.set(16, 26, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    scene.add(sun);

    // Sunlit Breeze Valley plateau surrounded by cloud-blue sky sea
    const skySea = new THREE.Mesh(
        new THREE.CircleGeometry(95, 36),
        new THREE.MeshStandardMaterial({ color: 0x0369a1, emissive: 0x0c4a6e, emissiveIntensity: 0.35, roughness: 0.3 })
    );
    skySea.rotation.x = -Math.PI / 2;
    skySea.position.y = -1.2;
    scene.add(skySea);

    const plateau = new THREE.Mesh(
        new THREE.CylinderGeometry(18.6, 20.4, 1.1, 32),
        new THREE.MeshStandardMaterial({ color: 0x5c9e64, roughness: 0.86, flatShading: true })
    );
    plateau.position.y = -0.55;
    plateau.receiveShadow = true;
    scene.add(plateau);

    const centralCrest = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 5.1, 0.35, 18),
        new THREE.MeshStandardMaterial({ color: 0x76b877, roughness: 0.84, flatShading: true })
    );
    centralCrest.position.y = 0.08;
    centralCrest.receiveShadow = true;
    scene.add(centralCrest);

    // Instanced Cypress Trees & Ridge Stones (60 FPS mobile hygiene)
    const treeCoords = [
        [-14.2, -5.2], [-13.6, 5.6], [-8.8, 12.8], [8.6, 12.6], [14.2, 4.4],
        [13.8, -5.8], [6.4, -14.0], [-6.8, -13.6], [-11.5, -10.8], [11.2, 9.6],
        [-2.2, -14.8], [2.4, 14.5]
    ];
    const trunkInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.14, 0.24, 1.8, 6),
        new THREE.MeshStandardMaterial({ color: 0x784c32, roughness: 0.9, flatShading: true }),
        treeCoords.length
    );
    const crownInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(1.05, 3.1, 7),
        new THREE.MeshStandardMaterial({ color: 0x2d7a53, roughness: 0.8, flatShading: true }),
        treeCoords.length
    );
    trunkInst.castShadow = true;
    crownInst.castShadow = true;
    const dummy = new THREE.Object3D();
    treeCoords.forEach(([tx, tz], idx) => {
        const sc = 0.85 + (idx % 3) * 0.16;
        dummy.position.set(tx, 0.85 * sc, tz);
        dummy.rotation.set(0, idx * 0.9, 0.06);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(tx, 2.75 * sc, tz);
        dummy.updateMatrix();
        crownInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    scene.add(trunkInst, crownInst);

    // 3 Visible Swirling Golden Wind Current Ribbons + Instanced Drifting Wind Motes
    const windRings = [
        { radius: 6.2, y: 1.05, speed: 0.95, color: 0xfde047 },
        { radius: 10.2, y: 1.35, speed: -0.78, color: 0xfdba74 },
        { radius: 13.6, y: 1.65, speed: 0.65, color: 0xfef08a }
    ];
    const windRibbons = windRings.map((cfg) => {
        const g = new THREE.Group();
        for (let seg = 0; seg < 3; seg += 1) {
            const arc = new THREE.Mesh(
                new THREE.TorusGeometry(cfg.radius, 0.11, 6, 26, Math.PI * 0.48),
                new THREE.MeshBasicMaterial({
                    color: cfg.color,
                    transparent: true,
                    opacity: 0.62
                })
            );
            arc.rotation.x = Math.PI / 2;
            arc.rotation.z = (seg / 3) * Math.PI * 2;
            arc.position.y = cfg.y;
            g.add(arc);
        }
        scene.add(g);
        return { group: g, ...cfg };
    });

    const moteCount = 36;
    const moteInst = new THREE.InstancedMesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 }),
        moteCount
    );
    const moteMeta = [];
    for (let i = 0; i < moteCount; i += 1) {
        const ring = windRings[i % windRings.length];
        moteMeta.push({
            radius: ring.radius + ((i % 3) - 1) * 0.45,
            angle: (i / moteCount) * Math.PI * 2,
            y: ring.y + (i % 4) * 0.22,
            speed: ring.speed * (0.9 + (i % 3) * 0.12)
        });
    }
    scene.add(moteInst);

    // 9 Fruit of the Spirit Orbs riding along the golden wind currents
    const labels = stageCfg.objectiveLabels || [
        'Love', 'Joy', 'Peace', 'Patience', 'Kindness', 'Goodness', 'Faithfulness', 'Gentleness', 'Self-Control'
    ];
    const prompts = stageCfg.objectivePrompts || [];
    const fruitPalette = [
        0xf43f5e, 0xf59e0b, 0x38bdf8, 0xa855f7, 0xfb923c,
        0x22c55e, 0xeab308, 0xf472b6, 0x14b8a6
    ];
    const fruitOrbs = labels.slice(0, 9).map((label, idx) => {
        const ringCfg = windRings[idx % 3];
        const baseAngle = (idx / 9) * Math.PI * 2;
        const g = new THREE.Group();
        const x = Math.cos(baseAngle) * ringCfg.radius;
        const z = Math.sin(baseAngle) * ringCfg.radius;
        g.position.set(x, 0, z);

        const colHex = fruitPalette[idx % fruitPalette.length];
        const orbMat = new THREE.MeshStandardMaterial({
            color: 0xfffbeb,
            emissive: colHex,
            emissiveIntensity: 1.9,
            roughness: 0.18
        });
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 0), orbMat);
        orb.position.y = 1.65;
        g.add(orb);

        const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.74, 1.0, 20),
            new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.12;
        g.add(halo);

        const tag = createFloatingLabel(label, '#F59E0B');
        tag.position.set(0, 2.75, 0);
        g.add(tag);

        scene.add(g);
        return {
            index: idx,
            label,
            prompt: prompts[idx] || `${label}: Fruit of the Spirit gathered!`,
            group: g,
            orb,
            ringRadius: ringCfg.radius,
            orbitSpeed: ringCfg.speed * 0.24,
            angle: baseAngle,
            collected: false
        };
    });

    // Central Wind-Sail Spire that glows brighter with each Fruit orb gathered
    const spireMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xea580c,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        flatShading: true
    });
    const spireGroup = new THREE.Group();
    const spirePillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 3.6, 8), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
    spirePillar.position.y = 1.8;
    const spireCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), spireMat);
    spireCrown.position.y = 4.1;
    const spireLight = new THREE.PointLight(0xfde047, 0.8, 18);
    spireLight.position.set(0, 4.1, 0);
    spireGroup.add(spirePillar, spireCrown, spireLight);
    scene.add(spireGroup);

    const player = createTravelerAvatar(1.8, avatarConfig);
    player.group.position.set(0, 0.12, 14.5);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: 12.6, y: 1.4, z: -11.4 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let gatheredCount = 0;
    let windBoostTimer = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function collectFruit(orbItem) {
        if (orbItem.collected) return;
        orbItem.collected = true;
        orbItem.group.visible = false;
        gatheredCount += 1;
        spireMat.emissiveIntensity = 0.45 + (gatheredCount / fruitOrbs.length) * 2.2;
        spireLight.intensity = 0.8 + (gatheredCount / fruitOrbs.length) * 3.0;
        spawnShockwaveRing(vfxGroup, activeVfx, orbItem.group.position.x, 0.25, orbItem.group.position.z, 0xfde047, 6.4);
        spawnSparkleBurst(vfxGroup, activeVfx, orbItem.group.position.x, 1.7, orbItem.group.position.z, 0xfdba74, 10);
        if (audio && typeof audio.playBeaconLight === 'function') audio.playBeaconLight();
        callbacks.notifyPrompt(orbItem.prompt);
        callbacks.notifyProgress({
            objectivesCompleted: gatheredCount,
            totalObjectives: fruitOrbs.length,
            spriteFound: sprite.found,
            hintText: gatheredCount < fruitOrbs.length
                ? `${gatheredCount} / ${fruitOrbs.length} Fruit orbs gathered — ride the golden wind currents!`
                : 'All 9 Fruit of the Spirit gathered! Choose which fruit our world needs most right now!'
        });
        if (gatheredCount >= fruitOrbs.length) {
            spawnShockwaveRing(vfxGroup, activeVfx, 0, 0.35, 0, 0xfde047, 14.0);
            spawnSparkleBurst(vfxGroup, activeVfx, 0, 3.6, 0, 0xfdba74, 18);
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.2;
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.5, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: gatheredCount,
            totalObjectives: fruitOrbs.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 2.0;
        windBoostTimer = 2.6;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.25, pz, 0xfde047, 7.2);
        if (audio && typeof audio.playWaterChime === 'function') audio.playWaterChime();
        fruitOrbs.forEach((f) => {
            if (!f.collected && Math.hypot(f.group.position.x - px, f.group.position.z - pz) <= 5.4) {
                collectFruit(f);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.6) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Catch Wind',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted: gatheredCount,
            totalObjectives: fruitOrbs.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 2.0,
            badgeIcon: '🌬️'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);
            if (windBoostTimer > 0) windBoostTimer = Math.max(0, windBoostTimer - dt);

            // Rotate visible golden wind current ribbons
            for (let r = 0; r < windRibbons.length; r += 1) {
                windRibbons[r].group.rotation.y += windRibbons[r].speed * dt;
            }
            for (let m = 0; m < moteMeta.length; m += 1) {
                const mm = moteMeta[m];
                mm.angle += mm.speed * dt;
                dummy.position.set(Math.cos(mm.angle) * mm.radius, mm.y + Math.sin(t * 3 + m) * 0.22, Math.sin(mm.angle) * mm.radius);
                dummy.rotation.set(t, mm.angle, 0);
                dummy.scale.setScalar(1);
                dummy.updateMatrix();
                moteInst.setMatrixAt(m, dummy.matrix);
            }
            moteInst.instanceMatrix.needsUpdate = true;

            // Check if player is riding a golden wind current ring for extra tailwind glide
            const curRad = Math.hypot(player.group.position.x, player.group.position.z);
            let inCurrent = null;
            for (let r = 0; r < windRings.length; r += 1) {
                if (Math.abs(curRad - windRings[r].radius) < 1.35) {
                    inCurrent = windRings[r];
                    break;
                }
            }

            const baseSpeed = windBoostTimer > 0 ? 11.4 : (inCurrent ? 9.8 : 7.6);
            let vx = inputVec.x * baseSpeed;
            let vz = inputVec.z * baseSpeed;
            if (inCurrent && curRad > 0.5) {
                // Gentle swirling tangential tailwind assist
                const tx = -player.group.position.z / curRad;
                const tz = player.group.position.x / curRad;
                const dir = inCurrent.speed >= 0 ? 1 : -1;
                vx += tx * dir * 2.1;
                vz += tz * dir * 2.1;
            }

            if (Math.hypot(vx, vz) > 0.1) {
                const nx = player.group.position.x + vx * dt;
                const nz = player.group.position.z + vz * dt;
                const nd = Math.hypot(nx, nz);
                if (nd < 16.4 && nd > 1.8) {
                    player.group.position.x = nx;
                    player.group.position.z = nz;
                } else if (nd <= 1.8) {
                    const ang = Math.atan2(nz, nx);
                    player.group.position.x = Math.cos(ang) * 1.9;
                    player.group.position.z = Math.sin(ang) * 1.9;
                }
                player.group.rotation.y = Math.atan2(vx, vz);
                player.group.position.y = (inCurrent || windBoostTimer > 0 ? 0.42 : 0.12) + Math.abs(Math.sin(t * 9)) * 0.1;
            } else {
                player.group.position.y = 0.12;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            fruitOrbs.forEach((f, idx) => {
                if (!f.collected) {
                    f.angle += f.orbitSpeed * dt;
                    f.group.position.x = Math.cos(f.angle) * f.ringRadius;
                    f.group.position.z = Math.sin(f.angle) * f.ringRadius;
                    f.orb.rotation.y = t * 1.9 + idx;
                    f.orb.position.y = 1.65 + Math.sin(t * 2.6 + idx) * 0.16;
                    if (Math.hypot(f.group.position.x - px, f.group.position.z - pz) < 2.35) {
                        collectFruit(f);
                    }
                }
            });

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.5) {
                    collectSprite();
                }
            }

            spireCrown.rotation.y = t * 1.6;
            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.84, 12.2, pz + 14.2), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.72, 1.5, pz - 1.2);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: gatheredCount,
                        totalObjectives: fruitOrbs.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 7 — Ask, Search, Knock (Alpha Youth Day Pt. 2 · Golden Waterfall Basin)
// ----------------------------------------------------------------------------
function buildChapter7AskSearchKnock(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#2B2440', stageCfg.fogDensity || 0.014);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);

    scene.add(createSkyDome(stageCfg.skyTop || '#1E3A8A', stageCfg.skyMid || '#D97706', stageCfg.skyBottom || '#FEF3C7'));
    scene.add(new THREE.HemisphereLight(0xfef3c7, 0x2b2440, 0.94));

    const sun = new THREE.DirectionalLight(0xffb86c, 1.75);
    sun.position.set(14, 24, -18);
    sun.castShadow = true;
    scene.add(sun);

    // Canyon Courtyard + Northern Cliff Face holding the Golden Waterfall
    const ground = new THREE.Mesh(
        new THREE.CylinderGeometry(18.5, 20.0, 0.9, 32),
        new THREE.MeshStandardMaterial({ color: 0x7c6858, roughness: 0.9, flatShading: true })
    );
    ground.position.y = -0.45;
    ground.receiveShadow = true;
    scene.add(ground);

    const cliffWall = new THREE.Mesh(
        new THREE.BoxGeometry(24, 11.5, 5.2),
        new THREE.MeshStandardMaterial({ color: 0x6b5142, roughness: 0.92, flatShading: true })
    );
    cliffWall.position.set(0, 5.2, -13.6);
    cliffWall.receiveShadow = true;
    scene.add(cliffWall);

    // Instanced Canyon Pillars & Shore Stones
    const pillarCoords = [
        [-13.5, -8.5, 1.4], [13.5, -8.5, 1.35], [-14.2, 2.2, 1.15], [14.2, 2.6, 1.2],
        [-11.8, 10.6, 1.0], [11.6, 10.2, 1.05], [-6.8, -10.8, 0.9], [6.8, -10.8, 0.92]
    ];
    const pillarInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.85, 1.35, 5.2, 7),
        new THREE.MeshStandardMaterial({ color: 0x785a47, roughness: 0.9, flatShading: true }),
        pillarCoords.length
    );
    const dummy = new THREE.Object3D();
    pillarCoords.forEach(([cx, cz, sc], idx) => {
        dummy.position.set(cx, 2.2 * sc, cz);
        dummy.rotation.set(0, idx * 0.8, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        pillarInst.setMatrixAt(idx, dummy.matrix);
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    scene.add(pillarInst);

    // Towering Golden Waterfall Cascade on the Cliff
    const waterfallMat = new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.72,
        roughness: 0.15
    });
    const waterfallMesh = new THREE.Mesh(new THREE.BoxGeometry(5.8, 10.2, 0.95), waterfallMat);
    waterfallMesh.position.set(0, 5.2, -10.85);
    scene.add(waterfallMesh);

    const waterfallLight = new THREE.PointLight(0xfde047, 1.4, 24);
    waterfallLight.position.set(0, 6.2, -9.2);
    scene.add(waterfallLight);

    // Central Sanctuary Basin (fills with Living Water & overflows once all 3 barriers dissolve!)
    const basinRim = new THREE.Mesh(
        new THREE.TorusGeometry(4.35, 0.42, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0xd6cfc7, roughness: 0.82, flatShading: true })
    );
    basinRim.rotation.x = Math.PI / 2;
    basinRim.position.set(0, 0.36, 1.8);
    scene.add(basinRim);

    const basinWaterMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.14,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88
    });
    const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 0.24, 28), basinWaterMat);
    basinWater.position.set(0, -0.08, 1.8);
    scene.add(basinWater);

    const overflowRing = new THREE.Mesh(
        new THREE.RingGeometry(4.45, 7.6, 36),
        new THREE.MeshBasicMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    overflowRing.rotation.x = -Math.PI / 2;
    overflowRing.position.set(0, 0.06, 1.8);
    scene.add(overflowRing);

    // 3 Misty Barriers (Fear, Doubt, Distraction) blocking the 3 waterfall channels
    const labels = stageCfg.objectiveLabels || ['Fear', 'Doubt', 'Distraction'];
    const prompts = stageCfg.objectivePrompts || [];
    const barrierDefs = [
        { x: -6.8, z: -5.2, streamRot: -0.45, label: labels[0] || 'Fear', verb: 'Ask' },
        { x: 0.0, z: -6.2, streamRot: 0, label: labels[1] || 'Doubt', verb: 'Search' },
        { x: 6.8, z: -5.2, streamRot: 0.45, label: labels[2] || 'Distraction', verb: 'Knock' }
    ];

    const barriers = barrierDefs.map((def, idx) => {
        const g = new THREE.Group();
        g.position.set(def.x, 0, def.z);

        const mistMat = new THREE.MeshStandardMaterial({
            color: 0x4c1d95,
            emissive: 0x312e81,
            emissiveIntensity: 0.65,
            transparent: true,
            opacity: 0.78,
            roughness: 0.85,
            flatShading: true
        });
        const wall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.1, 1.15), mistMat);
        wall.position.y = 1.55;
        g.add(wall);

        const puffs = [];
        for (let p = -1; p <= 1; p += 1) {
            const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mistMat);
            puff.position.set(p * 1.25, 2.3 + Math.abs(p) * 0.25, 0);
            g.add(puff);
            puffs.push(puff);
        }

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(1.75, 2.08, 24),
            new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.09;
        g.add(ring);

        const tag = createFloatingLabel(`${def.verb} · ${def.label}`, '#EA580C');
        tag.position.set(0, 3.85, 0);
        g.add(tag);

        scene.add(g);

        // Glowing golden-aqua channel stream that lights up once this barrier dissolves
        const channelMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.9,
            transparent: true,
            opacity: 0.0
        });
        const channelMesh = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 7.6), channelMat);
        channelMesh.position.set(def.x * 0.52, 0.07, -2.4);
        channelMesh.rotation.y = def.streamRot;
        scene.add(channelMesh);

        return {
            index: idx,
            label: def.label,
            verb: def.verb,
            prompt: prompts[idx] || `${def.verb} · ${def.label} barrier dissolved!`,
            group: g,
            mistMat,
            puffs,
            ring,
            channelMat,
            dissolved: false,
            fade: 1
        };
    });

    const player = createTravelerAvatar(1.85, avatarConfig);
    player.group.position.set(0, 0.05, 11.2);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: -11.6, y: 1.25, z: 9.8 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let dissolvedCount = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function dissolveBarrier(item) {
        if (item.dissolved) return;
        item.dissolved = true;
        dissolvedCount += 1;
        item.ring.material.color.setHex(0x38bdf8);
        item.channelMat.opacity = 0.88;
        waterfallMat.emissiveIntensity = 0.55 + dissolvedCount * 0.55;
        waterfallLight.intensity = 1.4 + dissolvedCount * 1.1;

        spawnShockwaveRing(vfxGroup, activeVfx, item.group.position.x, 0.25, item.group.position.z, 0xfde047, 8.2);
        spawnShockwaveRing(vfxGroup, activeVfx, item.group.position.x, 0.3, item.group.position.z, 0x38bdf8, 6.2);
        spawnSparkleBurst(vfxGroup, activeVfx, item.group.position.x, 2.0, item.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playWaterChime === 'function') audio.playWaterChime();

        callbacks.notifyPrompt(
            dissolvedCount >= barriers.length
                ? 'Living Water overflows the Sanctuary basin! Zero pressure—anyone is welcome to pray "Come, Holy Spirit" anytime, anywhere.'
                : item.prompt
        );
        callbacks.notifyProgress({
            objectivesCompleted: dissolvedCount,
            totalObjectives: barriers.length,
            spriteFound: sprite.found,
            hintText: dissolvedCount < barriers.length
                ? `${dissolvedCount} / ${barriers.length} barriers dissolved — clear the waterfall channels!`
                : 'Living Water is overflowing the Sanctuary basin!'
        });

        if (dissolvedCount >= barriers.length) {
            basinWaterMat.emissive.setHex(0xf59e0b);
            basinWaterMat.emissiveIntensity = 1.25;
            spawnShockwaveRing(vfxGroup, activeVfx, 0, 0.45, 1.8, 0x7dd3fc, 14.5);
            spawnSparkleBurst(vfxGroup, activeVfx, 0, 1.6, 1.8, 0xfde047, 18);
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.4;
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.5, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: dissolvedCount,
            totalObjectives: barriers.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.7;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.2, pz, 0xfde047, 6.4);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();
        barriers.forEach((b) => {
            if (!b.dissolved && Math.hypot(b.group.position.x - px, b.group.position.z - pz) <= 5.4) {
                dissolveBarrier(b);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.5) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Dissolve',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted: dissolvedCount,
            totalObjectives: barriers.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.7,
            badgeIcon: '💧'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);

            const speed = 7.5;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                let nx = Math.max(-14.5, Math.min(14.5, player.group.position.x + mx * speed * dt));
                let nz = Math.max(-9.2, Math.min(14.5, player.group.position.z + mz * speed * dt));
                const dBasin = Math.hypot(nx, nz - 1.8);
                if (dBasin < 4.8) {
                    const ang = Math.atan2(nz - 1.8, nx);
                    nx = Math.cos(ang) * 4.85;
                    nz = 1.8 + Math.sin(ang) * 4.85;
                }
                player.group.position.x = nx;
                player.group.position.z = nz;
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.05 + Math.abs(Math.sin(t * 10)) * 0.09;
            } else {
                player.group.position.y = 0.05;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            // Animate barriers dissolving & basin filling to overflow
            barriers.forEach((b, idx) => {
                if (!b.dissolved) {
                    b.puffs.forEach((pf, pIdx) => {
                        pf.position.y = 2.3 + Math.sin(t * 2.2 + idx + pIdx) * 0.22;
                    });
                    if (Math.hypot(b.group.position.x - px, b.group.position.z - pz) < 2.95) {
                        dissolveBarrier(b);
                    }
                } else if (b.fade > 0) {
                    b.fade = Math.max(0, b.fade - dt * 1.4);
                    b.mistMat.opacity = b.fade * 0.78;
                    b.group.scale.y = Math.max(0.05, b.fade);
                    if (b.fade <= 0.02) b.group.visible = false;
                }
            });

            const targetWaterY = -0.05 + (dissolvedCount / 3) * 0.56;
            basinWater.position.y += (targetWaterY - basinWater.position.y) * (1 - Math.exp(-dt * 3.5));
            waterfallMesh.scale.x = 0.85 + (dissolvedCount / 3) * 0.45 + Math.sin(t * 6) * 0.04;
            if (dissolvedCount >= 3) {
                const pulse = 1 + Math.sin(t * 3.2) * 0.08;
                overflowRing.scale.set(pulse, pulse, 1);
                overflowRing.material.opacity = 0.55 + Math.sin(t * 3.2) * 0.18;
            }

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.45) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.8, 11.4, pz + 13.8), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.68, 1.8, pz - 2.6);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: dissolvedCount,
                        totalObjectives: barriers.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 8 — Stand Strong (Solo + Optional 2–4P Co-Op Armor Stage · Shield Pulse)
// ----------------------------------------------------------------------------
const ARMOR_COOP_PALETTE = [
    { cloak: 0xd97706, scarf: 0xfde68a, hex: '#D97706' },
    { cloak: 0xea580c, scarf: 0xfdba74, hex: '#EA580C' },
    { cloak: 0x0d9488, scarf: 0x99f6e4, hex: '#0D9488' },
    { cloak: 0x7c3aed, scarf: 0xddd6fe, hex: '#7C3AED' }
];

function buildChapter8StandStrong(meta, stageCfg, callbacks, audio, options = {}) {
    const isCoop = Boolean(options && options.coopRoom);
    const coopHooks = (options && options.coopHooks) || {};
    const myYouthId = Number(options && options.myYouthId) || 0;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#1E1B3A', stageCfg.fogDensity || 0.0155);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);

    scene.add(createSkyDome(stageCfg.skyTop || '#0F172A', stageCfg.skyMid || '#312E81', stageCfg.skyBottom || '#F59E0B'));
    scene.add(new THREE.HemisphereLight(0xfde68a, 0x1e1b4b, 0.9));

    const sun = new THREE.DirectionalLight(0xffb454, 1.55);
    sun.position.set(16, 22, -16);
    sun.castShadow = true;
    scene.add(sun);

    // Citadel Courtyard Platform
    const courtyard = new THREE.Mesh(
        new THREE.CylinderGeometry(18.5, 20.0, 0.85, 32),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, flatShading: true })
    );
    courtyard.position.y = -0.42;
    courtyard.receiveShadow = true;
    scene.add(courtyard);

    const innerSeal = new THREE.Mesh(
        new THREE.RingGeometry(3.2, 4.1, 24),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
    );
    innerSeal.rotation.x = -Math.PI / 2;
    innerSeal.position.y = 0.05;
    scene.add(innerSeal);

    // Instanced Fortress Battlements & Torch Pillars (60 FPS low draw calls)
    const wallCount = 16;
    const wallInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(2.2, 3.2, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9, flatShading: true }),
        wallCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < wallCount; i += 1) {
        const ang = (i / wallCount) * Math.PI * 2;
        dummy.position.set(Math.cos(ang) * 17.6, 1.45, Math.sin(ang) * 17.6);
        dummy.rotation.set(0, -ang + Math.PI / 2, 0);
        dummy.scale.set(1, 0.9 + (i % 2) * 0.35, 1);
        dummy.updateMatrix();
        wallInst.setMatrixAt(i, dummy.matrix);
    }
    wallInst.instanceMatrix.needsUpdate = true;
    scene.add(wallInst);

    // 6 Glowing Pieces of Armor of God (Eph 6:13–17)
    const labels = stageCfg.objectiveLabels || [
        'Belt of Truth',
        'Breastplate of Godliness',
        'Gospel of Peace',
        'Shield of Faith',
        'Helmet of Salvation',
        'Sword of the Spirit'
    ];
    const prompts = stageCfg.objectivePrompts || [];
    const armorPositions = [
        { x: -10.5, z: 4.2 },
        { x: 10.5, z: 4.2 },
        { x: -11.0, z: -5.2 },
        { x: 11.0, z: -5.2 },
        { x: -4.2, z: -11.4 },
        { x: 4.2, z: -11.4 }
    ];

    const armorPieces = armorPositions.map((pos, idx) => {
        const g = new THREE.Group();
        g.position.set(pos.x, 0, pos.z);

        const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(0.75, 0.95, 0.55, 8),
            new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, flatShading: true })
        );
        plinth.position.y = 0.28;
        g.add(plinth);

        const armorMat = new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.85,
            roughness: 0.22,
            metalness: 0.4,
            flatShading: true
        });
        let emblem;
        if (idx === 0) emblem = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.13, 6, 14), armorMat);
        else if (idx === 1) emblem = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.88, 0.32), armorMat);
        else if (idx === 2) emblem = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.82, 6), armorMat);
        else if (idx === 3) emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.14, 0.95, 6), armorMat);
        else if (idx === 4) emblem = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 8), armorMat);
        else emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), armorMat);
        emblem.position.y = 1.65;
        if (idx === 5) emblem.scale.set(0.45, 1.85, 0.45);
        g.add(emblem);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.98, 1.28, 22),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        g.add(ring);

        const tag = createFloatingLabel(labels[idx] || `Armor ${idx + 1}`, '#F59E0B');
        tag.position.set(0, 2.85, 0);
        g.add(tag);

        scene.add(g);
        return {
            index: idx,
            label: labels[idx] || `Armor ${idx + 1}`,
            prompt: prompts[idx] || `${labels[idx]} equipped!`,
            group: g,
            emblem,
            collected: false
        };
    });

    // Player Avatar + Golden Shield Dome (activates on Shield Pulse!)
    const avatarConfig = (options && (options.avatarConfig || options.avatar)) || null;
    const player = createTravelerAvatar(2.0, avatarConfig);
    player.group.position.set(0, 0.04, 10.6);
    if (isCoop && options && options.coopRoom && Array.isArray(options.coopRoom.players)) {
        const myCoopEntry = options.coopRoom.players.find((p) => Number(p.youthId) === myYouthId) || null;
        const myPal = ARMOR_COOP_PALETTE[Math.abs(Number(myCoopEntry && myCoopEntry.colorIndex) || 0) % ARMOR_COOP_PALETTE.length];
        const teamRing = new THREE.Mesh(
            new THREE.RingGeometry(0.62, 0.80, 24),
            new THREE.MeshBasicMaterial({
                color: myPal.cloak,
                transparent: true,
                opacity: 0.65,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        teamRing.rotation.x = -Math.PI / 2;
        teamRing.position.y = 0.08;
        teamRing.name = 'coop-local-team-ring';
        player.group.add(teamRing);
    }
    const shieldDome = new THREE.Mesh(
        new THREE.SphereGeometry(2.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0.34,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    shieldDome.visible = false;
    player.group.add(shieldDome);

    const armorAuraRing = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.05, 22),
        new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    armorAuraRing.rotation.x = -Math.PI / 2;
    armorAuraRing.position.y = 0.14;
    player.group.add(armorAuraRing);
    scene.add(player.group);

    // Remote Co-Op Teammates & Combined Shield Beams (when launched in 2–4P Co-Op Mode!)
    const remoteGroup = new THREE.Group();
    scene.add(remoteGroup);
    const remotePlayers = new Map();

    // Active Flaming Arrows of Lies
    const arrowsGroup = new THREE.Group();
    scene.add(arrowsGroup);
    const arrows = [];
    const arrowShaftGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.65, 5);
    arrowShaftGeo.rotateX(Math.PI / 2);
    const arrowTipGeo = new THREE.ConeGeometry(0.18, 0.42, 5);
    arrowTipGeo.rotateX(Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const arrowTipMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: 12.2, y: 1.25, z: 10.6 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let collectedCount = 0;
    let arrowsDeflected = 0;
    let shieldTimer = 0;
    let lastLocalPulseAt = -10;
    let slowTimer = 0;
    let arrowSpawnTimer = 1.4;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function spawnFlamingArrow() {
        if (arrows.length >= 9 || completed) return;
        const ang = Math.random() * Math.PI * 2;
        const sx = Math.cos(ang) * 17.0;
        const sz = Math.sin(ang) * 17.0;
        const targetX = player.group.position.x + (Math.random() - 0.5) * 4.5;
        const targetZ = player.group.position.z + (Math.random() - 0.5) * 4.5;
        const dx = targetX - sx;
        const dz = targetZ - sz;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        const speed = 7.4 + collectedCount * 0.45;

        const g = new THREE.Group();
        const shaft = new THREE.Mesh(arrowShaftGeo, arrowMat);
        const tip = new THREE.Mesh(arrowTipGeo, arrowTipMat);
        tip.position.z = 0.95;
        g.add(shaft, tip);
        g.position.set(sx, 1.25, sz);
        g.rotation.y = Math.atan2(dx, dz);
        arrowsGroup.add(g);

        arrows.push({
            group: g,
            vx: (dx / len) * speed,
            vz: (dz / len) * speed,
            age: 0
        });
    }

    function spawnCombinedShieldBeam(x1, z1, x2, z2) {
        const dist = Math.max(0.5, Math.hypot(x2 - x1, z2 - z1));
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, dist, 8),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
        );
        beam.position.set((x1 + x2) / 2, 1.35, (z1 + z2) / 2);
        beam.rotation.z = Math.PI / 2;
        beam.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        vfxGroup.add(beam);
        activeVfx.push({ kind: 'ring', mesh: beam, age: 0, duration: 0.95, maxScale: 0.6 });
        spawnShockwaveRing(vfxGroup, activeVfx, (x1 + x2) / 2, 0.3, (z1 + z2) / 2, 0xfef08a, 14.5);
    }

    function deflectArrowsInRadius(cx, cz, radius) {
        let deflectedNow = 0;
        for (let i = arrows.length - 1; i >= 0; i -= 1) {
            const ar = arrows[i];
            if (Math.hypot(ar.group.position.x - cx, ar.group.position.z - cz) <= radius) {
                spawnSparkleBurst(vfxGroup, activeVfx, ar.group.position.x, 1.3, ar.group.position.z, 0xfde047, 7);
                arrowsGroup.remove(ar.group);
                arrows.splice(i, 1);
                deflectedNow += 1;
                arrowsDeflected += 1;
            }
        }
        return deflectedNow;
    }

    function markArmorCollected(idx, byName = null, fromRemote = false) {
        const piece = armorPieces[idx];
        if (!piece || piece.collected) return;
        piece.collected = true;
        piece.group.visible = false;
        collectedCount = armorPieces.filter((p) => p.collected).length;
        armorAuraRing.material.opacity = Math.min(0.9, 0.25 + collectedCount * 0.11);

        spawnShockwaveRing(vfxGroup, activeVfx, piece.group.position.x, 0.22, piece.group.position.z, 0xfde047, 6.8);
        spawnSparkleBurst(vfxGroup, activeVfx, piece.group.position.x, 1.6, piece.group.position.z, 0xfdba74, 12);
        if (audio && typeof audio.playBeaconLight === 'function') audio.playBeaconLight();

        const prefix = byName ? `🤝 ${byName} equipped ` : '';
        callbacks.notifyPrompt(prefix ? `${prefix}${piece.label}!` : piece.prompt);
        callbacks.notifyProgress({
            objectivesCompleted: collectedCount,
            totalObjectives: armorPieces.length,
            spriteFound: sprite.found,
            hintText: collectedCount < armorPieces.length
                ? `${collectedCount} / ${armorPieces.length} Armor pieces equipped — tap Shield Pulse to deflect flaming arrows!`
                : 'Full Armor equipped! You stood strong together!'
        });

        if (isCoop && !fromRemote && typeof coopHooks.onArmorCollect === 'function') {
            coopHooks.onArmorCollect(idx);
        }

        if (collectedCount >= armorPieces.length) {
            deflectArrowsInRadius(0, 0, 99);
            spawnShockwaveRing(vfxGroup, activeVfx, player.group.position.x, 0.3, player.group.position.z, 0xfde047, 15.0);
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.25;
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.5, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: collectedCount,
            totalObjectives: armorPieces.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.85;
        shieldTimer = 2.0;
        lastLocalPulseAt = elapsed;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.25, pz, 0xfde047, 8.8);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();

        const deflectedNow = deflectArrowsInRadius(px, pz, 7.2);
        if (deflectedNow > 0) {
            callbacks.notifyPrompt(`🛡️ Shield Pulse extinguished ${deflectedNow} flaming arrow${deflectedNow > 1 ? 's' : ''} of lies!`);
        }

        // Check if any Co-Op teammate also pulsed recently to combine Shield Pulses visually!
        if (isCoop) {
            let combined = false;
            for (const rp of remotePlayers.values()) {
                if (rp.shieldTimer > 0) {
                    spawnCombinedShieldBeam(px, pz, rp.group.position.x, rp.group.position.z);
                    deflectArrowsInRadius(0, 0, 22);
                    combined = true;
                }
            }
            if (combined) {
                callbacks.notifyPrompt('🤝 Combined Team Shield Pulse! Teammates’ shields linked to extinguish all arrows!');
            }
            if (typeof coopHooks.onShieldPulse === 'function') {
                coopHooks.onShieldPulse(px, pz, deflectedNow);
            }
        }

        armorPieces.forEach((p) => {
            if (!p.collected && Math.hypot(p.group.position.x - px, p.group.position.z - pz) <= 4.4) {
                markArmorCollected(p.index, null, false);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.4) {
            collectSprite();
        }
    }

    function syncRemotePlayers(playersList) {
        if (!isCoop || !Array.isArray(playersList)) return;
        const others = playersList.filter((p) => Number(p.youthId) !== myYouthId);
        const keepIds = new Set(others.map((p) => Number(p.youthId)));
        for (const [id, entry] of remotePlayers.entries()) {
            if (!keepIds.has(id)) {
                remoteGroup.remove(entry.group);
                disposeChapterObjectTree(entry.group);
                remotePlayers.delete(id);
            }
        }
        others.forEach((p) => {
            const id = Number(p.youthId);
            if (!remotePlayers.has(id)) {
                const pal = ARMOR_COOP_PALETTE[Math.abs(Number(p.colorIndex) || 0) % ARMOR_COOP_PALETTE.length];
                const g = new THREE.Group();
                const cloak = new THREE.Mesh(
                    new THREE.ConeGeometry(0.46, 1.2, 8),
                    new THREE.MeshStandardMaterial({ color: pal.cloak, roughness: 0.72, flatShading: true })
                );
                cloak.position.y = 0.65;
                const head = new THREE.Mesh(
                    new THREE.IcosahedronGeometry(0.26, 1),
                    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 })
                );
                head.position.y = 1.42;
                const dome = new THREE.Mesh(
                    new THREE.SphereGeometry(2.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
                    new THREE.MeshBasicMaterial({ color: pal.scarf, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
                );
                dome.visible = false;
                const tag = createFloatingLabel(p.firstName || 'Teammate', pal.hex);
                tag.position.set(0, 2.35, 0);
                g.add(cloak, head, dome, tag);
                const sx = Number(p.x) || 2.5;
                const sz = Number(p.z) || 9.0;
                g.position.set(sx, 0.04, sz);
                remoteGroup.add(g);
                remotePlayers.set(id, {
                    youthId: id,
                    firstName: p.firstName || 'Teammate',
                    group: g,
                    dome,
                    targetX: sx,
                    targetZ: sz,
                    targetRotY: Number(p.rotY) || 0,
                    shieldTimer: 0
                });
            }
        });
    }

    if (isCoop && options.coopRoom && Array.isArray(options.coopRoom.players)) {
        syncRemotePlayers(options.coopRoom.players);
    }

    return {
        scene,
        camera,
        isCoop,
        actionLabel: stageCfg.actionLabel || 'Shield Pulse',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getPlayerPose: () => ({
            x: player.group.position.x,
            z: player.group.position.z,
            rotY: player.group.rotation.y
        }),
        syncRemotePlayers,
        applyRemotePose(pose) {
            if (!isCoop || !pose) return;
            const id = Number(pose.youthId);
            if (!id || id === myYouthId) return;
            const entry = remotePlayers.get(id);
            if (!entry) return;
            if (Number.isFinite(Number(pose.x))) entry.targetX = Number(pose.x);
            if (Number.isFinite(Number(pose.z))) entry.targetZ = Number(pose.z);
            if (Number.isFinite(Number(pose.rotY))) entry.targetRotY = Number(pose.rotY);
            if (pose.pulseActive) {
                entry.shieldTimer = 2.0;
                spawnShockwaveRing(vfxGroup, activeVfx, entry.group.position.x, 0.25, entry.group.position.z, 0x99f6e4, 8.2);
            }
        },
        applyRemoteArmorCollected(idx, byName) {
            markArmorCollected(Number(idx), byName || 'Teammate', true);
        },
        applyRemoteShieldPulse(rx, rz, byName) {
            const x = Number.isFinite(Number(rx)) ? Number(rx) : 0;
            const z = Number.isFinite(Number(rz)) ? Number(rz) : 0;
            spawnShockwaveRing(vfxGroup, activeVfx, x, 0.28, z, 0xfde047, 9.2);
            deflectArrowsInRadius(x, z, 7.8);
            if (shieldTimer > 0 || (elapsed - lastLocalPulseAt) <= 2.4) {
                spawnCombinedShieldBeam(player.group.position.x, player.group.position.z, x, z);
                deflectArrowsInRadius(0, 0, 22);
                callbacks.notifyPrompt(`🤝 Combined Shield Pulse with ${byName || 'Teammate'}! Arrows extinguished across the citadel!`);
            }
        },
        getHudState: () => ({
            objectivesCompleted: collectedCount,
            totalObjectives: armorPieces.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.85,
            arrowsDeflected,
            badgeIcon: '🛡️'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);
            if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
            if (slowTimer > 0) slowTimer = Math.max(0, slowTimer - dt);

            shieldDome.visible = shieldTimer > 0;
            if (shieldTimer > 0) {
                shieldDome.rotation.y = t * 2.2;
                shieldDome.material.opacity = Math.min(0.42, shieldTimer * 0.25);
            }

            const speed = slowTimer > 0 ? 4.8 : 7.8;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                const nx = player.group.position.x + mx * speed * dt;
                const nz = player.group.position.z + mz * speed * dt;
                if (Math.hypot(nx, nz) < 15.6) {
                    player.group.position.x = nx;
                    player.group.position.z = nz;
                }
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.04 + Math.abs(Math.sin(t * 10)) * 0.09;
            } else {
                player.group.position.y = 0.04;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            // Interpolate remote teammates & shields
            for (const rp of remotePlayers.values()) {
                rp.group.position.x += (rp.targetX - rp.group.position.x) * (1 - Math.exp(-dt * 8));
                rp.group.position.z += (rp.targetZ - rp.group.position.z) * (1 - Math.exp(-dt * 8));
                rp.group.rotation.y = rp.targetRotY;
                if (rp.shieldTimer > 0) {
                    rp.shieldTimer = Math.max(0, rp.shieldTimer - dt);
                    rp.dome.visible = true;
                    rp.dome.rotation.y = t * 2.1;
                } else {
                    rp.dome.visible = false;
                }
            }

            // Spawn & update incoming flaming arrows of lies
            arrowSpawnTimer -= dt;
            if (arrowSpawnTimer <= 0 && !completed) {
                spawnFlamingArrow();
                arrowSpawnTimer = Math.max(1.25, 2.4 - collectedCount * 0.14);
            }
            for (let i = arrows.length - 1; i >= 0; i -= 1) {
                const ar = arrows[i];
                ar.age += dt;
                ar.group.position.x += ar.vx * dt;
                ar.group.position.z += ar.vz * dt;
                const dPlayer = Math.hypot(ar.group.position.x - px, ar.group.position.z - pz);
                if (shieldTimer > 0 && dPlayer < 3.1) {
                    spawnSparkleBurst(vfxGroup, activeVfx, ar.group.position.x, 1.3, ar.group.position.z, 0xfde047, 7);
                    arrowsGroup.remove(ar.group);
                    arrows.splice(i, 1);
                    arrowsDeflected += 1;
                    continue;
                }
                if (dPlayer < 1.05) {
                    slowTimer = 1.4;
                    if (audio && typeof audio.playShadowSlow === 'function') audio.playShadowSlow();
                    spawnSparkleBurst(vfxGroup, activeVfx, ar.group.position.x, 1.2, ar.group.position.z, 0xf97316, 6);
                    arrowsGroup.remove(ar.group);
                    arrows.splice(i, 1);
                    continue;
                }
                if (ar.age > 5.0 || Math.hypot(ar.group.position.x, ar.group.position.z) > 20.5) {
                    arrowsGroup.remove(ar.group);
                    arrows.splice(i, 1);
                }
            }

            armorPieces.forEach((p, idx) => {
                if (!p.collected) {
                    p.emblem.rotation.y = t * 1.8 + idx;
                    p.emblem.position.y = 1.65 + Math.sin(t * 2.5 + idx) * 0.14;
                    if (Math.hypot(p.group.position.x - px, p.group.position.z - pz) < 2.2) {
                        markArmorCollected(p.index, null, false);
                    }
                }
            });

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.45) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.84, 12.2, pz + 14.0), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.72, 1.5, pz - 1.2);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: collectedCount,
                        totalObjectives: armorPieces.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found,
                        arrowsDeflected
                    });
                }
            }
        },
        dispose() {
            arrowShaftGeo.dispose();
            arrowTipGeo.dispose();
            arrowMat.dispose();
            arrowTipMat.dispose();
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 9 — At Sunset (Warm Twilight Village · Golden Veins Across the Plaza)
// ----------------------------------------------------------------------------
function buildChapter9AtSunset(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#2E1F32', stageCfg.fogDensity || 0.014);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);

    scene.add(createSkyDome(stageCfg.skyTop || '#1E1B4B', stageCfg.skyMid || '#9A3412', stageCfg.skyBottom || '#FDE68A'));
    scene.add(new THREE.HemisphereLight(0xfdba74, 0x2e1f32, 0.92));

    const sunsetOrb = new THREE.Mesh(
        new THREE.SphereGeometry(4.2, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, fog: false })
    );
    sunsetOrb.position.set(0, 6.2, -58);
    scene.add(sunsetOrb);

    const sun = new THREE.DirectionalLight(0xffb454, 1.65);
    sun.position.set(0, 14, -26);
    sun.castShadow = true;
    scene.add(sun);

    // Warm Cobblestone Village Plaza
    const plaza = new THREE.Mesh(
        new THREE.CylinderGeometry(18.0, 19.6, 0.85, 32),
        new THREE.MeshStandardMaterial({ color: 0x7c6a5e, roughness: 0.9, flatShading: true })
    );
    plaza.position.y = -0.42;
    plaza.receiveShadow = true;
    scene.add(plaza);

    const centerTile = new THREE.Mesh(
        new THREE.CylinderGeometry(4.0, 4.2, 0.14, 20),
        new THREE.MeshStandardMaterial({ color: 0xa89485, roughness: 0.85, flatShading: true })
    );
    centerTile.position.y = 0.04;
    centerTile.receiveShadow = true;
    scene.add(centerTile);

    // Central Sunset Olive Tree in the Village Plaza
    const oliveGroup = new THREE.Group();
    const oliveTrunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.55, 2.8, 7),
        new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9, flatShading: true })
    );
    oliveTrunk.position.y = 1.4;
    const oliveLeafMat = new THREE.MeshStandardMaterial({
        color: 0x4d7c0f,
        emissive: 0x78350f,
        emissiveIntensity: 0.22,
        roughness: 0.8,
        flatShading: true
    });
    const oliveCanopyA = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 0), oliveLeafMat);
    oliveCanopyA.position.set(-0.4, 3.2, 0);
    const oliveCanopyB = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), oliveLeafMat);
    oliveCanopyB.position.set(0.95, 2.95, 0.35);
    const plazaLight = new THREE.PointLight(0xffb454, 1.1, 20);
    plazaLight.position.set(0, 3.6, 0);
    oliveGroup.add(oliveTrunk, oliveCanopyA, oliveCanopyB, plazaLight);
    scene.add(oliveGroup);

    // Instanced Low-Poly Twilight Cottages & Village Olive Trees
    const cottageCoords = [
        [-13.4, -7.2, 0.45], [13.2, -7.4, -0.45], [-14.2, 4.8, 1.15],
        [14.0, 5.2, -1.15], [-7.6, -13.6, 0.15], [7.8, -13.4, -0.15]
    ];
    const houseInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(3.1, 2.5, 2.6),
        new THREE.MeshStandardMaterial({ color: 0xd6c3b3, roughness: 0.88, flatShading: true }),
        cottageCoords.length
    );
    const roofInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(2.3, 1.4, 4),
        new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.82, flatShading: true }),
        cottageCoords.length
    );
    const dummy = new THREE.Object3D();
    cottageCoords.forEach(([hx, hz, rot], idx) => {
        dummy.position.set(hx, 1.25, hz);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        houseInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(hx, 3.15, hz);
        dummy.rotation.set(0, rot + Math.PI / 4, 0);
        dummy.updateMatrix();
        roofInst.setMatrixAt(idx, dummy.matrix);
    });
    houseInst.instanceMatrix.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    scene.add(houseInst, roofInst);

    // 6 Cracked Stones & Weary Lanterns representing Body, Mind & Heart
    const labels = stageCfg.objectiveLabels || [
        'Body · Cracked Courtyard', 'Body · Weary Lantern',
        'Mind · Anxious Stone', 'Mind · Peace Lantern',
        'Heart · Broken Arch', 'Heart · Hope Lantern'
    ];
    const prompts = stageCfg.objectivePrompts || [];
    const stationCoords = [
        { x: -9.2, z: 3.6, kind: 'stone' },
        { x: -8.6, z: -5.8, kind: 'lantern' },
        { x: 0.0, z: -10.2, kind: 'stone' },
        { x: 8.8, z: -5.6, kind: 'lantern' },
        { x: 9.4, z: 3.8, kind: 'stone' },
        { x: 0.2, z: 8.8, kind: 'lantern' }
    ];

    const stations = stationCoords.map((cfg, idx) => {
        const g = new THREE.Group();
        g.position.set(cfg.x, 0, cfg.z);

        const coreMat = new THREE.MeshStandardMaterial({
            color: 0x78716c,
            emissive: 0x44403c,
            emissiveIntensity: 0.3,
            roughness: 0.7,
            flatShading: true
        });
        let mainMesh;
        if (cfg.kind === 'stone') {
            mainMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), coreMat);
            mainMesh.position.y = 0.72;
            mainMesh.scale.set(1.15, 0.85, 1.0);
        } else {
            const post = new THREE.Mesh(
                new THREE.CylinderGeometry(0.08, 0.11, 2.2, 6),
                new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 })
            );
            post.position.y = 1.1;
            g.add(post);
            mainMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
            mainMesh.position.y = 2.35;
            mainMesh.scale.set(0.95, 1.35, 0.95);
        }
        g.add(mainMesh);

        const halo = new THREE.Mesh(
            new THREE.RingGeometry(1.1, 1.38, 22),
            new THREE.MeshBasicMaterial({ color: 0xa8a29e, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.08;
        g.add(halo);

        const tag = createFloatingLabel(labels[idx] || `Lantern ${idx + 1}`, '#F59E0B');
        tag.position.set(0, cfg.kind === 'stone' ? 2.3 : 3.4, 0);
        g.add(tag);

        const light = new THREE.PointLight(0xfdba74, 0.15, 10);
        light.position.set(0, 1.8, 0);
        g.add(light);
        scene.add(g);

        // Golden kintsugi vein stretching across the cobblestone plaza toward the central olive tree!
        const veinLen = Math.hypot(cfg.x, cfg.z);
        const veinMat = new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.8,
            transparent: true,
            opacity: 0.0
        });
        const vein = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, veinLen), veinMat);
        vein.position.set(cfg.x / 2, 0.06, cfg.z / 2);
        vein.rotation.y = Math.atan2(cfg.x, cfg.z);
        scene.add(vein);

        return {
            index: idx,
            kind: cfg.kind,
            label: labels[idx] || `Station ${idx + 1}`,
            prompt: prompts[idx] || `${labels[idx]} restored in warm golden light.`,
            group: g,
            mainMesh,
            coreMat,
            halo,
            light,
            veinMat,
            healed: false
        };
    });

    const player = createTravelerAvatar(1.9, avatarConfig);
    player.group.position.set(0, 0.05, 13.4);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: -12.4, y: 1.25, z: -8.6 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let healedCount = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function healStation(item) {
        if (item.healed) return;
        item.healed = true;
        healedCount += 1;
        item.coreMat.color.setHex(0xfffbeb);
        item.coreMat.emissive.setHex(0xf59e0b);
        item.coreMat.emissiveIntensity = 2.1;
        item.halo.material.color.setHex(0xfde047);
        item.halo.material.opacity = 0.9;
        item.light.intensity = 2.4;
        item.veinMat.opacity = 0.92;
        plazaLight.intensity = 1.1 + healedCount * 0.45;
        oliveLeafMat.emissiveIntensity = 0.22 + healedCount * 0.12;

        spawnShockwaveRing(vfxGroup, activeVfx, item.group.position.x, 0.18, item.group.position.z, 0xfde047, 7.2);
        spawnSparkleBurst(vfxGroup, activeVfx, item.group.position.x, 1.6, item.group.position.z, 0xfdba74, 12);
        if (audio && typeof audio.playWaterChime === 'function') audio.playWaterChime();

        callbacks.notifyPrompt(
            healedCount >= stations.length
                ? 'Golden veins stitch the village plaza! Honest questions about unanswered prayer are always welcome—reach out anytime to a trusted leader or mentor.'
                : item.prompt
        );
        callbacks.notifyProgress({
            objectivesCompleted: healedCount,
            totalObjectives: stations.length,
            spriteFound: sprite.found,
            hintText: healedCount < stations.length
                ? `${healedCount} / ${stations.length} healed — bring gentle golden light across the sunset village!`
                : 'The twilight plaza glows with golden veins of hope!'
        });

        if (healedCount >= stations.length) {
            spawnShockwaveRing(vfxGroup, activeVfx, 0, 0.22, 0, 0xfde047, 15.0);
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 1.4;
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.5, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: healedCount,
            totalObjectives: stations.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.6;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.16, pz, 0xfde047, 6.2);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();
        stations.forEach((st) => {
            if (!st.healed && Math.hypot(st.group.position.x - px, st.group.position.z - pz) <= 4.9) {
                healStation(st);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.5) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Shine Light',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted: healedCount,
            totalObjectives: stations.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.6,
            badgeIcon: '🌅'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);

            const speed = 7.4;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                const nx = player.group.position.x + mx * speed * dt;
                const nz = player.group.position.z + mz * speed * dt;
                const d = Math.hypot(nx, nz);
                if (d < 15.6 && d > 2.2) {
                    player.group.position.x = nx;
                    player.group.position.z = nz;
                } else if (d <= 2.2) {
                    const ang = Math.atan2(nz, nx);
                    player.group.position.x = Math.cos(ang) * 2.25;
                    player.group.position.z = Math.sin(ang) * 2.25;
                }
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.05 + Math.abs(Math.sin(t * 9.5)) * 0.08;
            } else {
                player.group.position.y = 0.05;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            stations.forEach((st, idx) => {
                if (st.kind === 'lantern') {
                    st.mainMesh.rotation.y = t * (st.healed ? 1.8 : 0.6) + idx;
                    st.mainMesh.position.y = 2.35 + Math.sin(t * 2.3 + idx) * 0.1;
                }
                if (!st.healed && Math.hypot(st.group.position.x - px, st.group.position.z - pz) < 2.45) {
                    healStation(st);
                }
            });

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.45) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.82, 11.4, pz + 13.8), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.72, 1.6, pz - 1.5);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: healedCount,
                        totalObjectives: stations.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}

// ----------------------------------------------------------------------------
// CHAPTER 10 — People, Not a Building (Finale · Building Fades -> Sky-Lanterns)
// ----------------------------------------------------------------------------
function buildChapter10PeopleNotBuilding(meta, stageCfg, callbacks, audio, avatarConfig = null) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(stageCfg.fogColor || '#162442', stageCfg.fogDensity || 0.0125);
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 280);

    scene.add(createSkyDome(stageCfg.skyTop || '#0F172A', stageCfg.skyMid || '#1E3A5F', stageCfg.skyBottom || '#F59E0B'));
    scene.add(new THREE.HemisphereLight(0xfde68a, 0x0f172a, 0.9));

    const moonLight = new THREE.DirectionalLight(0xffcf87, 1.5);
    moonLight.position.set(16, 24, -18);
    moonLight.castShadow = true;
    scene.add(moonLight);

    // Wide Starlit Ocean & Central Gathering Headland
    const ocean = new THREE.Mesh(
        new THREE.CircleGeometry(115, 44),
        new THREE.MeshStandardMaterial({ color: 0x0f2b46, emissive: 0x172554, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.4 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.7;
    scene.add(ocean);

    const headland = new THREE.Mesh(
        new THREE.CylinderGeometry(16.2, 18.0, 0.95, 32),
        new THREE.MeshStandardMaterial({ color: 0x4b7c59, roughness: 0.86, flatShading: true })
    );
    headland.position.y = -0.42;
    headland.receiveShadow = true;
    scene.add(headland);

    // Instanced Shoreline Stones (60 FPS)
    const rockCount = 14;
    const rockInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.9, 0),
        new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92, flatShading: true }),
        rockCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i += 1) {
        const ang = (i / rockCount) * Math.PI * 2 + 0.2;
        dummy.position.set(Math.cos(ang) * 14.8, 0.28, Math.sin(ang) * 14.8);
        dummy.rotation.set(i * 0.3, i * 0.9, 0);
        dummy.scale.set(1.1, 0.75, 1.0);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    scene.add(rockInst);

    // Empty Stone Building at Center (fades away into golden light as lanterns launch!)
    const buildingGroup = new THREE.Group();
    const stoneWallMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.9,
        transparent: true,
        opacity: 0.95,
        flatShading: true
    });
    const buildingBody = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.0, 5.6), stoneWallMat);
    buildingBody.position.y = 2.0;
    const buildingRoof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.4, 4), stoneWallMat);
    buildingRoof.position.y = 5.2;
    buildingRoof.rotation.y = Math.PI / 4;
    buildingGroup.add(buildingBody, buildingRoof);
    scene.add(buildingGroup);

    // Glowing Circle of 10 Lantern-Bearers Standing Together inside (revealed as building fades!)
    const circleGroup = new THREE.Group();
    const bearerGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfff7ed,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.2,
        roughness: 0.25
    });
    const bearerCloakMat = new THREE.MeshStandardMaterial({
        color: 0xea580c,
        emissive: 0xc2410c,
        emissiveIntensity: 0.3,
        transparent: true,
        opacity: 0.2,
        flatShading: true
    });
    for (let p = 0; p < 10; p += 1) {
        const ang = (p / 10) * Math.PI * 2;
        const bx = Math.cos(ang) * 3.2;
        const bz = Math.sin(ang) * 3.2;
        const person = new THREE.Group();
        person.position.set(bx, 0, bz);
        person.rotation.y = -ang - Math.PI / 2;
        const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.05, 7), bearerCloakMat);
        cloak.position.y = 0.55;
        const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), bearerGlowMat);
        head.position.y = 1.24;
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), bearerGlowMat);
        orb.position.set(0.38, 1.12, 0.14);
        person.add(cloak, head, orb);
        circleGroup.add(person);
    }
    const circleLight = new THREE.PointLight(0xffb454, 0.6, 22);
    circleLight.position.set(0, 2.4, 0);
    circleGroup.add(circleLight);
    scene.add(circleGroup);

    // 5 Distant Outreach Islands across the Ocean + 5 Shore Launch Piers
    const labels = stageCfg.objectiveLabels || [
        'Friends Island', 'School Island', 'Family Island', 'Neighborhood Island', 'City Outreach Island'
    ];
    const prompts = stageCfg.objectivePrompts || [];
    const launchAngles = [-2.35, -1.75, -1.15, -0.55, 0.15];

    const outreachTargets = launchAngles.map((ang, idx) => {
        // Distant outreach island across the water
        const distX = Math.cos(ang) * 34.0;
        const distZ = Math.sin(ang) * 34.0;
        const islandG = new THREE.Group();
        islandG.position.set(distX, -0.4, distZ);

        const mound = new THREE.Mesh(
            new THREE.CylinderGeometry(3.4, 4.2, 1.2, 12),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, flatShading: true })
        );
        const tower = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 0.72, 3.8, 8),
            new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.6 })
        );
        tower.position.y = 2.2;
        const beaconMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            emissive: 0x334155,
            emissiveIntensity: 0.3,
            roughness: 0.2
        });
        const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), beaconMat);
        beacon.position.y = 4.65;
        const islandLight = new THREE.PointLight(0xfde047, 0.0, 26);
        islandLight.position.y = 4.8;
        islandG.add(mound, tower, beacon, islandLight);
        scene.add(islandG);

        // Shore launch station on the main headland
        const sx = Math.cos(ang) * 10.6;
        const sz = Math.sin(ang) * 10.6;
        const pierG = new THREE.Group();
        pierG.position.set(sx, 0, sz);

        const brazier = new THREE.Mesh(
            new THREE.CylinderGeometry(0.72, 0.9, 0.55, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.84, flatShading: true })
        );
        brazier.position.y = 0.28;
        const lanternMat = new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xea580c,
            emissiveIntensity: 1.5,
            roughness: 0.25
        });
        const readyLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.68, 7), lanternMat);
        readyLantern.position.y = 1.45;
        const halo = new THREE.Mesh(
            new THREE.RingGeometry(1.0, 1.3, 22),
            new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.08;
        const tag = createFloatingLabel(labels[idx] || `Island ${idx + 1}`, '#F59E0B');
        tag.position.set(0, 2.65, 0);
        pierG.add(brazier, readyLantern, halo, tag);
        scene.add(pierG);

        return {
            index: idx,
            label: labels[idx] || `Island ${idx + 1}`,
            prompt: prompts[idx] || `Sky-lantern launched to ${labels[idx]}!`,
            pierG,
            readyLantern,
            halo,
            islandPos: { x: distX, z: distZ },
            beaconMat,
            islandLight,
            launched: false
        };
    });

    // Flying Sky-Lanterns gliding across the ocean to outreach islands
    const skyLanterns = [];
    const skyLanternGroup = new THREE.Group();
    scene.add(skyLanternGroup);

    const player = createTravelerAvatar(2.0, avatarConfig);
    player.group.position.set(0, 0.05, 11.4);
    scene.add(player.group);

    const sprite = createHiddenEmberSprite(stageCfg.spriteCoord || { x: 9.8, y: 1.35, z: -11.4 });
    scene.add(sprite.group);

    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);
    const activeVfx = [];

    let launchedCount = 0;
    let actionCooldown = 0;
    let elapsed = 0;
    let completed = false;
    let celebrateTimer = 0;

    function launchSkyLantern(target) {
        if (target.launched) return;
        target.launched = true;
        target.readyLantern.visible = false;
        target.halo.material.color.setHex(0x4ade80);
        launchedCount += 1;

        // Spawn primary guiding sky-lantern + 4 companion lanterns rising across the sea
        for (let k = 0; k < 5; k += 1) {
            const mesh = new THREE.Mesh(
                new THREE.CylinderGeometry(k === 0 ? 0.42 : 0.22, k === 0 ? 0.3 : 0.16, k === 0 ? 0.78 : 0.42, 7),
                new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? 0xfde047 : 0xfdba74, transparent: true, opacity: 0.96 })
            );
            mesh.position.set(
                target.pierG.position.x + (k - 2) * 0.45,
                1.4 + k * 0.25,
                target.pierG.position.z + (k % 2) * 0.35
            );
            skyLanternGroup.add(mesh);
            skyLanterns.push({
                mesh,
                startX: mesh.position.x,
                startZ: mesh.position.z,
                endX: target.islandPos.x + (k - 2) * 0.9,
                endZ: target.islandPos.z + (k % 2) * 0.8,
                peakY: 7.5 + k * 1.1,
                progress: 0,
                duration: 2.3 + k * 0.35,
                isPrimary: k === 0,
                target
            });
        }

        // Fade stone building away & brighten circle of lantern-bearers
        const ratio = launchedCount / outreachTargets.length;
        stoneWallMat.opacity = Math.max(0, 0.95 - ratio * 0.95);
        if (launchedCount >= outreachTargets.length) {
            buildingGroup.visible = false;
        }
        bearerGlowMat.opacity = Math.min(1, 0.25 + ratio * 0.75);
        bearerGlowMat.emissiveIntensity = 0.5 + ratio * 2.1;
        bearerCloakMat.opacity = Math.min(1, 0.25 + ratio * 0.75);
        circleLight.intensity = 0.8 + ratio * 3.4;

        spawnShockwaveRing(vfxGroup, activeVfx, target.pierG.position.x, 0.22, target.pierG.position.z, 0xfde047, 7.2);
        spawnSparkleBurst(vfxGroup, activeVfx, target.pierG.position.x, 1.8, target.pierG.position.z, 0xfdba74, 14);
        if (audio && typeof audio.playBeaconLight === 'function') audio.playBeaconLight();

        callbacks.notifyPrompt(target.prompt);
        callbacks.notifyProgress({
            objectivesCompleted: launchedCount,
            totalObjectives: outreachTargets.length,
            spriteFound: sprite.found,
            hintText: launchedCount < outreachTargets.length
                ? `${launchedCount} / ${outreachTargets.length} sky-lanterns launched — watch the empty building fade into community!`
                : 'All 5 outreach islands ignited! Church is people standing together in light!'
        });

        if (launchedCount >= outreachTargets.length) {
            spawnShockwaveRing(vfxGroup, activeVfx, 0, 0.35, 0, 0xfde047, 16.0);
            spawnSparkleBurst(vfxGroup, activeVfx, 0, 2.4, 0, 0xfdba74, 20);
            if (audio && typeof audio.playVictoryFanfare === 'function') audio.playVictoryFanfare();
            celebrateTimer = 2.0;
        }
    }

    function collectSprite() {
        if (sprite.found) return;
        sprite.found = true;
        sprite.group.visible = false;
        spawnSparkleBurst(vfxGroup, activeVfx, sprite.group.position.x, 1.5, sprite.group.position.z, 0xfde047, 14);
        if (audio && typeof audio.playTravelerFound === 'function') audio.playTravelerFound();
        callbacks.notifySpriteFound();
        callbacks.notifyProgress({
            objectivesCompleted: launchedCount,
            totalObjectives: outreachTargets.length,
            spriteFound: true
        });
    }

    function triggerAction() {
        if (completed || actionCooldown > 0) return;
        actionCooldown = 1.6;
        const px = player.group.position.x;
        const pz = player.group.position.z;
        spawnShockwaveRing(vfxGroup, activeVfx, px, 0.18, pz, 0xfde047, 6.4);
        if (audio && typeof audio.playFlamePulse === 'function') audio.playFlamePulse();
        outreachTargets.forEach((tg) => {
            if (!tg.launched && Math.hypot(tg.pierG.position.x - px, tg.pierG.position.z - pz) <= 5.0) {
                launchSkyLantern(tg);
            }
        });
        if (!sprite.found && Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) <= 4.5) {
            collectSprite();
        }
    }

    return {
        scene,
        camera,
        actionLabel: stageCfg.actionLabel || 'Launch Lantern',
        avatarParts: player.avatarParts,
        setPlayerAvatar: (nextCfg) => player.applyAppearance(nextCfg),
        getHudState: () => ({
            objectivesCompleted: launchedCount,
            totalObjectives: outreachTargets.length,
            spriteFound: sprite.found,
            actionCooldown,
            actionMaxCooldown: 1.6,
            badgeIcon: '🏮'
        }),
        triggerAction,
        update(dt, t, inputVec) {
            elapsed += dt;
            if (actionCooldown > 0) actionCooldown = Math.max(0, actionCooldown - dt);

            const speed = 7.6;
            const mx = inputVec.x;
            const mz = inputVec.z;
            if (Math.hypot(mx, mz) > 0.05) {
                const nx = player.group.position.x + mx * speed * dt;
                const nz = player.group.position.z + mz * speed * dt;
                const d = Math.hypot(nx, nz);
                if (d < 14.5 && d > 4.2) {
                    player.group.position.x = nx;
                    player.group.position.z = nz;
                } else if (d <= 4.2) {
                    const ang = Math.atan2(nz, nx);
                    player.group.position.x = Math.cos(ang) * 4.25;
                    player.group.position.z = Math.sin(ang) * 4.25;
                }
                player.group.rotation.y = Math.atan2(mx, mz);
                player.group.position.y = 0.05 + Math.abs(Math.sin(t * 10)) * 0.09;
            } else {
                player.group.position.y = 0.05;
            }

            const px = player.group.position.x;
            const pz = player.group.position.z;

            outreachTargets.forEach((tg, idx) => {
                if (!tg.launched) {
                    tg.readyLantern.position.y = 1.45 + Math.sin(t * 2.5 + idx) * 0.14;
                    tg.readyLantern.rotation.y = t * 1.4 + idx;
                    if (Math.hypot(tg.pierG.position.x - px, tg.pierG.position.z - pz) < 2.5) {
                        launchSkyLantern(tg);
                    }
                }
            });

            // Animate sky-lanterns sailing across the ocean & lighting up distant outreach islands
            for (let i = 0; i < skyLanterns.length; i += 1) {
                const sl = skyLanterns[i];
                if (sl.progress < 1) {
                    sl.progress = Math.min(1, sl.progress + dt / sl.duration);
                    const p = sl.progress;
                    sl.mesh.position.x = sl.startX + (sl.endX - sl.startX) * p;
                    sl.mesh.position.z = sl.startZ + (sl.endZ - sl.startZ) * p;
                    sl.mesh.position.y = 1.5 + Math.sin(p * Math.PI) * sl.peakY + p * 3.8;
                    if (sl.progress >= 1 && sl.isPrimary) {
                        sl.target.beaconMat.color.setHex(0xfffbeb);
                        sl.target.beaconMat.emissive.setHex(0xf59e0b);
                        sl.target.beaconMat.emissiveIntensity = 2.8;
                        sl.target.islandLight.intensity = 4.2;
                        spawnShockwaveRing(vfxGroup, activeVfx, sl.target.islandPos.x, 1.2, sl.target.islandPos.z, 0xfde047, 10.5);
                    }
                } else {
                    sl.mesh.position.y += dt * 0.45;
                }
            }

            circleGroup.rotation.y = t * 0.14;

            if (!sprite.found) {
                sprite.group.position.y = sprite.baseY + Math.sin(t * 3.4) * 0.24;
                sprite.core.rotation.y = t * 2.5;
                if (Math.hypot(sprite.group.position.x - px, sprite.group.position.z - pz) < 2.5) {
                    collectSprite();
                }
            }

            updateActiveVfx(vfxGroup, activeVfx, dt);

            camera.position.lerp(new THREE.Vector3(px * 0.82, 12.6, pz + 14.8), 1 - Math.exp(-dt * 5.8));
            camera.lookAt(px * 0.65, 2.2, pz - 3.6);

            if (celebrateTimer > 0) {
                celebrateTimer -= dt;
                if (celebrateTimer <= 0 && !completed) {
                    completed = true;
                    callbacks.notifyComplete({
                        objectivesCompleted: launchedCount,
                        totalObjectives: outreachTargets.length,
                        durationSec: Math.max(1, Math.round(elapsed)),
                        spriteFound: sprite.found
                    });
                }
            }
        },
        dispose() {
            disposeChapterObjectTree(scene);
        }
    };
}
