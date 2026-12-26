/* ==========================================================================
   FOG Portal v184 — Alpha Youth Session 2 ("Jesus Is...?") Mini-Island Pack
   public/js/koinonia-alpha-session2.js

   100% International English, copyright-safe original FOG 3D worlds & metaphors
   inspired by Alpha Youth Episode 2 ("Jesus Is...?"):
   - Pre-Session (mode: 'pre', "Who Is He?"):
     Spoiler-Free 4-Stage Mini-Island Warm-Up around the Galilean Harbor Table
     with 10 private reflection gates (all supporting private "Other"):
       * Stage 1 · Hall of Fame Plaza (`fame_stage_plaza`, North)
       * Stage 2 · Fact-Check Harbor (`harbor_compass_pier`, East + Hidden Sprite)
       * Stage 3 · Pressure Court (`pressure_hoop_court`, South)
       * Stage 4 · The Storm Boat Deck (`galilee_storm_boat`, West -> Center)
   - Post-Session (mode: 'after', "More Than a Man"):
     Assumes Attendance — 4 Stages with 6 Mastery Locks (M1–M6, including
     8-word tappable Romans 8:28 `GOOD` fill-in-the-blank lock) + 4 Personal
     Echo Gates (E1–E4, all supporting private "Other"):
       * Stage 1 · Historical Archives (`scroll_archives_colonnade`, North)
       * Stage 2 · Unconditional Court (`pressure_hoop_court`, East + Hidden Sprite)
       * Stage 3 · Storm of Galilee (`galilee_storm_boat`, South)
       * Stage 4 · True Friend Cove (`true_friend_beach_cove`, West -> Center)
   ========================================================================== */

export const ALPHA_SESSION2_OTHER_PRIVACY_NOTE = 'Private — never shown to other players. Shared anonymously with Alpha leaders to help prepare the session.';
export const ZERO_PRESSURE_NOTE = 'Nothing is off-limits, and you don’t have to say anything at all.';
export const PASTORAL_DISCLAIMER = 'Time-Attack medals and standings celebrate fun, skill, and participation — never a holiness score.';

export const ALPHA_SESSION2_GATES = Object.freeze({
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

function buildSession2HubCampaign(mode) {
    const isAfter = mode === 'after';
    const allGates = isAfter ? ALPHA_SESSION2_GATES.after : ALPHA_SESSION2_GATES.pre;
    const stages = [
        {
            stageNum: 1,
            direction: 'NW Marble Quay',
            dirVec: Object.freeze({ x: -0.737, z: -0.676 }),
            pos: Object.freeze({ x: -24, z: -22, y: 0.6 }),
            bridgeStyle: 'marble_colonnade_pier',
            mechanicType: 'fame_bc_ad_pier',
            mechanicConfig: Object.freeze({
                milestoneArch: 'BC | AD',
                scrollCount: isAfter ? 3 : 0,
                villagerLanternRequired: isAfter
            }),
            landmarkStyle: isAfter ? 'scroll_archives_colonnade' : 'fame_stage_plaza',
            title: isAfter ? 'Historical Archives' : 'Hall of Fame Plaza',
            subtitle: isAfter ? 'NW Quay · 3 Scrolls & Villager Lantern' : 'NW Quay · Questions 1–2',
            accent: '#38BDF8',
            guideText: isAfter
                ? 'Gather 3 Eyewitness Scrolls & light the Overlooked Villager Lantern on NW Quay for Stage 1 · Historical Archives'
                : 'Cross the NW Marble Quay through the glowing BC | AD Arch to Stage 1 · Hall of Fame Plaza',
            returnText: 'Carry the Stage 1 Spark back to the Center Galilean Harbor Table!',
            storyLinkNote: isAfter
                ? 'You gathered all 3 Eyewitness Scrolls and paused to light the Overlooked Villager’s Lantern — history and compassion meet in Jesus.'
                : 'You walked past fading fame pedestals right through the glowing BC | AD Arch — why does one life still split history in two?',
            bridgePreset: 'moving_and_bounce',
            gates: Object.freeze(allGates.filter((g) => g.stageNum === 1))
        },
        {
            stageNum: 2,
            direction: 'NE Harbor Pier',
            dirVec: Object.freeze({ x: 0.646, z: -0.763 }),
            pos: Object.freeze({ x: 22, z: -26, y: 0.4 }),
            bridgeStyle: isAfter ? 'coastal_half_court' : 'lighthouse_timber_pier',
            mechanicType: isAfter ? 'unconditional_court' : 'lighthouse_fact_check',
            mechanicConfig: Object.freeze(isAfter
                ? {
                    courtName: 'Jeremy Lin’s Unconditional Court',
                    beaconRequired: true
                }
                : {
                    mirageDropSec: 0.45,
                    lighthouseReveal: true
                }),
            landmarkStyle: isAfter ? 'pressure_hoop_court' : 'harbor_compass_pier',
            title: isAfter ? 'Unconditional Court' : 'Fact-Check Harbor',
            subtitle: isAfter ? 'NE Pier · Unconditional Rim Beacon' : 'NE Pier · Lighthouse Fact-Check',
            accent: '#F59E0B',
            guideText: isAfter
                ? 'Cross NE Pier to Jeremy Lin’s Court — shoot & touch the Unconditional Rim Beacon for Stage 2 · Unconditional Court'
                : 'Watch the sweeping Lighthouse Beam reveal real gold planks vs mirage planks on NE Pier to Stage 2 · Fact-Check Harbor',
            returnText: 'Carry the Stage 2 Spark back to the Center Galilean Harbor Table!',
            storyLinkNote: isAfter
                ? 'The Performance Meter flickered dim until the Unconditional Rim Beacon turned the whole court gold — loved win or lose, already enough.'
                : 'The sweeping harbor Lighthouse exposed shimmering Mirage Rumor Planks from Verified Truth Planks — how do you test what is real?',
            bridgePreset: 'crumble_and_sprite',
            hasHiddenSprite: true,
            gates: Object.freeze(allGates.filter((g) => g.stageNum === 2))
        },
        {
            stageNum: 3,
            direction: 'ESE Boat Lane',
            dirVec: Object.freeze({ x: 0.962, z: 0.275 }),
            pos: Object.freeze({ x: 35, z: 10, y: 0.0 }),
            bridgeStyle: 'open_water_boat_lane',
            mechanicType: 'storm_boats_be_still',
            mechanicConfig: Object.freeze({
                boatCount: 5,
                stormWaveScale: isAfter ? 1.48 : 1.05,
                calmWaveScale: 0.18,
                beStillBeacon: isAfter
            }),
            landmarkStyle: isAfter ? 'galilee_storm_boat' : 'pressure_hoop_court',
            title: isAfter ? 'Storm of Galilee' : 'Pressure Court',
            subtitle: isAfter ? 'ESE Open Water · "Be Still!" Wave Calmer' : 'ESE Open Water · Questions 5–7',
            accent: '#A78BFA',
            guideText: isAfter
                ? 'Hop the bobbing storm boats to the mid-sea "Be Still!" Beacon to flatten the waves for Stage 3 · Storm of Galilee'
                : 'Hop boat-to-boat across lively ESE swells & crosswinds to reach Stage 3 · Pressure Court',
            returnText: 'Carry the Stage 3 Spark back to the Center Galilean Harbor Table!',
            storyLinkNote: isAfter
                ? 'Triggering the "Be Still!" Beacon visibly flattened the stormy swells into starry glass — who could command wind and waves like that?'
                : 'Balancing across rocking open-water boats while crosswinds pushed sideways feels a lot like keeping your footing under everyday pressure.',
            bridgePreset: 'sweeper_and_moving',
            gates: Object.freeze(allGates.filter((g) => g.stageNum === 3))
        },
        {
            stageNum: 4,
            direction: 'SW Beach Cove',
            dirVec: Object.freeze({ x: -0.459, z: 0.889 }),
            pos: Object.freeze({ x: -16, z: 31, y: -0.2 }),
            bridgeStyle: 'judge_to_campfire_slope',
            mechanicType: 'judge_to_campfire_cove',
            mechanicConfig: Object.freeze({
                judgePillarShadow: true,
                emptyTombFlame: isAfter
            }),
            landmarkStyle: isAfter ? 'true_friend_beach_cove' : 'galilee_storm_boat',
            title: isAfter ? 'True Friend Cove' : 'The Storm Boat Deck',
            subtitle: isAfter ? 'SW Cove · Romans 8:28 Campfire' : 'SW Cove · Questions 8–10',
            accent: '#34D399',
            guideText: isAfter
                ? 'Carry the Empty Tomb Flame past the Stone Judge Pillar down to Kenya’s Beach Campfire at Stage 4 · True Friend Cove'
                : 'Walk out of the tall Stone Judge Pillar’s shadow down to the sunset Beach Campfire at Stage 4 · The Storm Boat Deck',
            returnText: 'Carry the Stage 4 Spark back to the Center Galilean Harbor Table!',
            storyLinkNote: isAfter
                ? 'You carried the Empty Tomb Arch flame past the Stone Judge Pillar to light Kenya’s beach campfire — shifting from distant judge to true friend.'
                : 'You crossed out of the tall Stone Judge Pillar’s cool shadow down to a warm sunset Beach Campfire — what first image comes to mind when you hear "God"?',
            bridgePreset: 'gauntlet_finale',
            gates: Object.freeze(allGates.filter((g) => g.stageNum === 4))
        }
    ];

    return Object.freeze({
        campaignId: isAfter ? 'alpha-session-2-hub-after' : 'alpha-session-2-hub-pre',
        sessionNumber: 2,
        mode: isAfter ? 'after' : 'pre',
        layoutType: 'galilee_harbor',
        layoutTitle: 'Sea of Galilee Crescent Harbor',
        hubTitle: 'Galilean Harbor Table',
        title: isAfter ? 'More Than a Man' : 'Who Is He?',
        otherModeButtonLabel: isAfter
            ? '⚡ Play Pre-Session: Who Is He?'
            : '🔥 Play Post-Session: More Than a Man',
        modeLabel: isAfter
            ? 'Post-Session · 4-Stage Mini-Island Mastery'
            : 'Pre-Session · 4-Stage Spoiler-Free Mini-Island',
        durationLabel: '6–9 min · 4 Stages · 10 Gates',
        goldTargetMs: isAfter ? 450000 : 420000,
        silverTargetMs: isAfter ? 600000 : 560000,
        relicKey: 'still_waters_boat',
        relicName: 'Still-Waters Boat',
        unlocksRelic: isAfter,
        keyVerseRef: isAfter ? 'Mark 4:39–41 · Romans 8:28' : null,
        keyVerseText: isAfter ? 'In all things God works for the good of those who love him.' : null,
        briefingIntro: isAfter
            ? 'Sail from the Center Galilean Harbor Table across all 4 radial stages, unlock 6 Episode 2 Mastery Locks & 4 Personal Echo Gates, and return each Stage Spark home to claim the Still-Waters Boat Relic!'
            : 'Start at the Center Galilean Harbor Table, cross 4 lush timber sky-bridges (Stages 1–4), answer 10 honest reflection gates at your own pace (timer pauses automatically!), and bring each Stage Spark home to fill your private Session 2 Table Card.',
        briefingTip: 'Controls: Left thumbstick / WASD to run, JUMP (Space) with coyote time, DASH (Shift) across gaps, pinch or scroll to zoom, and tap 🔭 for an island overview!',
        privacyNote: ALPHA_SESSION2_OTHER_PRIVACY_NOTE,
        zeroPressureNote: ZERO_PRESSURE_NOTE,
        pastoralDisclaimer: PASTORAL_DISCLAIMER,
        totalGates: allGates.length,
        stages: Object.freeze(stages.map((st) => Object.freeze(st))),
        gates: allGates
    });
}

export const SESSION2_HUB_PRE_CAMPAIGN = buildSession2HubCampaign('pre');
export const SESSION2_HUB_AFTER_CAMPAIGN = buildSession2HubCampaign('after');

export function getSession2HubCampaign(mode = 'pre') {
    return String(mode).toLowerCase() === 'after'
        ? SESSION2_HUB_AFTER_CAMPAIGN
        : SESSION2_HUB_PRE_CAMPAIGN;
}

export const KoinoniaAlphaSession2 = Object.freeze({
    sessionNumber: 2,
    gates: ALPHA_SESSION2_GATES,
    privacyNote: ALPHA_SESSION2_OTHER_PRIVACY_NOTE,
    zeroPressureNote: ZERO_PRESSURE_NOTE,
    pastoralDisclaimer: PASTORAL_DISCLAIMER,
    hubCampaigns: Object.freeze({
        pre: SESSION2_HUB_PRE_CAMPAIGN,
        after: SESSION2_HUB_AFTER_CAMPAIGN
    }),
    getHubCampaign: getSession2HubCampaign
});

if (typeof window !== 'undefined') {
    window.KoinoniaAlphaSession2 = KoinoniaAlphaSession2;
}
