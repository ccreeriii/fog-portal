/**
 * FOG Portal v172 — Koinonia Standalone Low-Poly Avatar Builder
 * public/js/koinonia-avatar.js
 *
 * Dual Browser (window.KoinoniaAvatar) + CommonJS (module.exports) module.
 * Zero external dependencies, zero renderer/canvas creation, zero PII, zero free text.
 * Props celebrate community participation and fellowship only — never a holiness score.
 */
(function initKoinoniaAvatarModule(root, factory) {
    'use strict';
    const api = factory();
    if (typeof module === 'object' && module && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.KoinoniaAvatar = api;
    }
})(
    typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : this),
    function createKoinoniaAvatarApi() {
        'use strict';

        const AVATAR_HEX_PALETTE = Object.freeze({
            robeColor: Object.freeze({
                'ember-orange': '#EA580C',
                'sky-blue': '#0284C7',
                'forest-green': '#15803D',
                'royal-purple': '#7C3AED',
                'sand-gold': '#D97706',
                'coral-rose': '#E11D48',
                'ocean-teal': '#0D9488',
                'warm-slate': '#475569',
                'cream-linen': '#E7DCC8',
                'olive-sage': '#657C4A'
            }),
            hairColor: Object.freeze({
                espresso: '#3B2314',
                'warm-black': '#1F1B18',
                chestnut: '#6B3E26',
                auburn: '#9A3412',
                'golden-brown': '#A16207',
                silver: '#CBD5E1'
            }),
            skinTone: Object.freeze({
                'tone-1': '#FDE2C8',
                'tone-2': '#F1C29B',
                'tone-3': '#D99B6C',
                'tone-4': '#B8764B',
                'tone-5': '#8D5524',
                'tone-6': '#5C3820'
            })
        });

        const KOINONIA_AVATAR_OPTIONS = Object.freeze({
            robeColor: Object.freeze([
                Object.freeze({ id: 'ember-orange', label: 'Ember Orange', hex: AVATAR_HEX_PALETTE.robeColor['ember-orange'] }),
                Object.freeze({ id: 'sky-blue', label: 'Sky Blue', hex: AVATAR_HEX_PALETTE.robeColor['sky-blue'] }),
                Object.freeze({ id: 'forest-green', label: 'Forest Green', hex: AVATAR_HEX_PALETTE.robeColor['forest-green'] }),
                Object.freeze({ id: 'royal-purple', label: 'Royal Purple', hex: AVATAR_HEX_PALETTE.robeColor['royal-purple'] }),
                Object.freeze({ id: 'sand-gold', label: 'Sand Gold', hex: AVATAR_HEX_PALETTE.robeColor['sand-gold'] }),
                Object.freeze({ id: 'coral-rose', label: 'Coral Rose', hex: AVATAR_HEX_PALETTE.robeColor['coral-rose'] }),
                Object.freeze({ id: 'ocean-teal', label: 'Ocean Teal', hex: AVATAR_HEX_PALETTE.robeColor['ocean-teal'] }),
                Object.freeze({ id: 'warm-slate', label: 'Warm Slate', hex: AVATAR_HEX_PALETTE.robeColor['warm-slate'] }),
                Object.freeze({ id: 'cream-linen', label: 'Cream Linen', hex: AVATAR_HEX_PALETTE.robeColor['cream-linen'] }),
                Object.freeze({ id: 'olive-sage', label: 'Olive Sage', hex: AVATAR_HEX_PALETTE.robeColor['olive-sage'] })
            ]),
            hairStyle: Object.freeze([
                Object.freeze({ id: 'short', label: 'Short' }),
                Object.freeze({ id: 'curly', label: 'Curly' }),
                Object.freeze({ id: 'long', label: 'Long' }),
                Object.freeze({ id: 'ponytail', label: 'Ponytail' }),
                Object.freeze({ id: 'cap', label: 'Cap' }),
                Object.freeze({ id: 'headband', label: 'Headband' })
            ]),
            hairColor: Object.freeze([
                Object.freeze({ id: 'espresso', label: 'Espresso', hex: AVATAR_HEX_PALETTE.hairColor.espresso }),
                Object.freeze({ id: 'warm-black', label: 'Warm Black', hex: AVATAR_HEX_PALETTE.hairColor['warm-black'] }),
                Object.freeze({ id: 'chestnut', label: 'Chestnut', hex: AVATAR_HEX_PALETTE.hairColor.chestnut }),
                Object.freeze({ id: 'auburn', label: 'Auburn', hex: AVATAR_HEX_PALETTE.hairColor.auburn }),
                Object.freeze({ id: 'golden-brown', label: 'Golden Brown', hex: AVATAR_HEX_PALETTE.hairColor['golden-brown'] }),
                Object.freeze({ id: 'silver', label: 'Silver', hex: AVATAR_HEX_PALETTE.hairColor.silver })
            ]),
            skinTone: Object.freeze([
                Object.freeze({ id: 'tone-1', label: 'Tone 1', hex: AVATAR_HEX_PALETTE.skinTone['tone-1'] }),
                Object.freeze({ id: 'tone-2', label: 'Tone 2', hex: AVATAR_HEX_PALETTE.skinTone['tone-2'] }),
                Object.freeze({ id: 'tone-3', label: 'Tone 3', hex: AVATAR_HEX_PALETTE.skinTone['tone-3'] }),
                Object.freeze({ id: 'tone-4', label: 'Tone 4', hex: AVATAR_HEX_PALETTE.skinTone['tone-4'] }),
                Object.freeze({ id: 'tone-5', label: 'Tone 5', hex: AVATAR_HEX_PALETTE.skinTone['tone-5'] }),
                Object.freeze({ id: 'tone-6', label: 'Tone 6', hex: AVATAR_HEX_PALETTE.skinTone['tone-6'] })
            ]),
            accessory: Object.freeze([
                Object.freeze({ id: 'none', label: 'None', propNote: 'Classic island robe' }),
                Object.freeze({ id: 'lantern', label: 'Lantern', propNote: 'Campfire gathering prop' }),
                Object.freeze({ id: 'pilgrim-staff', label: 'Pilgrim Staff', propNote: 'Island walking prop' }),
                Object.freeze({ id: 'guitar', label: 'Guitar', propNote: 'Youth Hangout Cove jam-out prop' }),
                Object.freeze({ id: 'apron', label: 'Service Apron', propNote: 'Hospitality & ministry fellowship prop' }),
                Object.freeze({ id: 'compass', label: 'Compass', propNote: 'Archipelago exploration prop' }),
                Object.freeze({ id: 'alpha-pin', label: 'Alpha Pin', propNote: 'Alpha Youth participation keepsake' })
            ])
        });

        const AVATAR_ROBE_COLORS = Object.freeze(KOINONIA_AVATAR_OPTIONS.robeColor.map((o) => o.id));
        const AVATAR_HAIR_STYLES = Object.freeze(KOINONIA_AVATAR_OPTIONS.hairStyle.map((o) => o.id));
        const AVATAR_HAIR_COLORS = Object.freeze(KOINONIA_AVATAR_OPTIONS.hairColor.map((o) => o.id));
        const AVATAR_SKIN_TONES = Object.freeze(KOINONIA_AVATAR_OPTIONS.skinTone.map((o) => o.id));
        const AVATAR_ACCESSORIES = Object.freeze(KOINONIA_AVATAR_OPTIONS.accessory.map((o) => o.id));

        // v231 + v235 — Extended Unlockable & Everyday Spark Shop Wardrobe Options (additive — preserves exact v172 base exports above)
        const AVATAR_SPARK_SHOP_ROBE_HEX = Object.freeze({
            'mint-breeze': '#2DD4BF',
            'lavender-dusk': '#A78BFA'
        });

        const AVATAR_EXTENDED_ROBE_HEX = Object.freeze({
            'coastal-navy': '#1E3A5F',
            'sunburst-gold': '#F59E0B',
            'ministry-crimson': '#9F1239',
            'cozy-vest-amber': '#B45309',
            'royal-indigo': '#3730A3',
            ...AVATAR_SPARK_SHOP_ROBE_HEX
        });

        const AVATAR_EXTENDED_ROBE_OPTIONS = Object.freeze([
            Object.freeze({ id: 'coastal-navy', label: 'Coastal Navy', hex: AVATAR_EXTENDED_ROBE_HEX['coastal-navy'] }),
            Object.freeze({ id: 'sunburst-gold', label: 'Sunburst Gold', hex: AVATAR_EXTENDED_ROBE_HEX['sunburst-gold'] }),
            Object.freeze({ id: 'ministry-crimson', label: 'Ministry Crimson', hex: AVATAR_EXTENDED_ROBE_HEX['ministry-crimson'] }),
            Object.freeze({ id: 'cozy-vest-amber', label: 'Cozy Vest Amber', hex: AVATAR_EXTENDED_ROBE_HEX['cozy-vest-amber'] }),
            Object.freeze({ id: 'royal-indigo', label: 'Royal Indigo', hex: AVATAR_EXTENDED_ROBE_HEX['royal-indigo'] }),
            Object.freeze({ id: 'mint-breeze', label: 'Mint Breeze', hex: AVATAR_EXTENDED_ROBE_HEX['mint-breeze'], shopPrice: 40 }),
            Object.freeze({ id: 'lavender-dusk', label: 'Lavender Dusk', hex: AVATAR_EXTENDED_ROBE_HEX['lavender-dusk'], shopPrice: 50 })
        ]);

        const AVATAR_EXTENDED_ACCESSORY_OPTIONS = Object.freeze([
            Object.freeze({ id: 'scroll-charm', label: 'Scroll Charm', propNote: 'Bible Story Rescue keepsake' }),
            Object.freeze({ id: 'event-camera', label: 'Event Camera', propNote: 'Capturing real-life gathering moments' }),
            Object.freeze({ id: 'stage-mic', label: 'Stage Mic', propNote: 'Event crew & hosting service gear' }),
            Object.freeze({ id: 'golden-torch', label: 'Golden Torch', propNote: 'Longtime community faithfulness keepsake' }),
            Object.freeze({ id: 'acoustic-ukulele', label: 'Acoustic Ukulele', propNote: 'Sunny beachside jam ukulele', shopPrice: 70 }),
            Object.freeze({ id: 'wooden-canteen', label: 'Wooden Canteen', propNote: 'Handy trail water canteen', shopPrice: 45 })
        ]);

        const AVATAR_HEADWEAR_OPTIONS = Object.freeze([
            Object.freeze({ id: 'none', label: 'None', propNote: 'No headwear' }),
            Object.freeze({ id: 'sailcloth-bandana', label: 'Sailcloth Bandana', propNote: 'Season 1: Dawnbreak voyager bandana' }),
            Object.freeze({ id: 'sport-headband', label: 'Sport Headband', propNote: 'Sports Fest athletic keepsake' }),
            Object.freeze({ id: 'harbor-beanie', label: 'Harbor Beanie', propNote: 'First real-life FOG gathering keepsake' }),
            Object.freeze({ id: 'sunrise-cap', label: 'Sunrise Cap', propNote: 'Early & on-time check-in keepsake' }),
            Object.freeze({ id: 'spark-visor', label: 'Spark Visor', propNote: 'TorchLabs Founding Tester keepsake' }),
            Object.freeze({ id: 'straw-sunhat', label: 'Straw Sunhat', propNote: 'Woven coastal sunhat for sunny walks', shopPrice: 60 }),
            Object.freeze({ id: 'bucket-hat', label: 'Bucket Hat', propNote: 'Casual coastal bucket hat', shopPrice: 50 })
        ]);

        const AVATAR_BACK_GEAR_OPTIONS = Object.freeze([
            Object.freeze({ id: 'none', label: 'None', propNote: 'No shoulder or back gear' }),
            Object.freeze({ id: 'trail-pack', label: 'Trail Pack', propNote: 'Summit Trials climber pack' }),
            Object.freeze({ id: 'woven-scarf', label: 'Woven Scarf', propNote: 'Pre-registered & checked in keepsake' }),
            Object.freeze({ id: 'campfire-medallion', label: 'Campfire Medallion', propNote: 'Fire Circle fellowship emblem' }),
            Object.freeze({ id: 'steward-sash', label: 'Steward Sash', propNote: 'Event crew & serving shoulder sash' }),
            Object.freeze({ id: 'explorer-pack', label: 'Explorer Pack', propNote: '10+ real-life gatherings pack' }),
            Object.freeze({ id: 'dawnbreak-cloak', label: 'Dawnbreak Cloak', propNote: 'Alpha Youth graduate cloak' }),
            Object.freeze({ id: 'golden-sash', label: 'Golden Sash', propNote: '3+ events served shoulder sash' }),
            Object.freeze({ id: 'ceremonial-cape', label: 'Ceremonial Cape', propNote: '20+ gatherings veteran cape' }),
            Object.freeze({ id: 'daypack-canvas', label: 'Canvas Daypack', propNote: 'Everyday island canvas daypack', shopPrice: 80 }),
            Object.freeze({ id: 'ribbon-streamer', label: 'Ribbon Streamer', propNote: 'Festive coastal breeze ribbon', shopPrice: 65 })
        ]);

        const AVATAR_AURA_OPTIONS = Object.freeze([
            Object.freeze({ id: 'none', label: 'None', propNote: 'No footstep aura' }),
            Object.freeze({ id: 'soft-ember', label: 'Soft Ember', propNote: 'Warm ember glow at your feet' }),
            Object.freeze({ id: 'starlight-ring', label: 'Starlight Ring', propNote: 'Shimmering service starlight ring' }),
            Object.freeze({ id: 'sunrise-halo', label: 'Sunrise Halo', propNote: 'Golden sunrise ground halo' })
        ]);

        const AVATAR_ALL_ROBE_COLORS = Object.freeze([
            ...AVATAR_ROBE_COLORS,
            ...AVATAR_EXTENDED_ROBE_OPTIONS.map((o) => o.id)
        ]);
        const AVATAR_ALL_ACCESSORIES = Object.freeze([
            ...AVATAR_ACCESSORIES,
            ...AVATAR_EXTENDED_ACCESSORY_OPTIONS.map((o) => o.id)
        ]);
        const AVATAR_HEADWEAR_IDS = Object.freeze(AVATAR_HEADWEAR_OPTIONS.map((o) => o.id));
        const AVATAR_BACK_GEAR_IDS = Object.freeze(AVATAR_BACK_GEAR_OPTIONS.map((o) => o.id));
        const AVATAR_AURA_IDS = Object.freeze(AVATAR_AURA_OPTIONS.map((o) => o.id));
        const AVATAR_REGALIA_IDS = Object.freeze([
            'role-fire-facilitator',
            'role-ministry-leader',
            'role-event-crew',
            'role-shepherd-steward',
            'role-worship-strap',
            'role-torchlabs-pioneer',
            'life-wrist-cuffs',
            'life-waist-belt',
            'life-shoulder-mantle',
            'life-torchbearer-crest'
        ]);
        const AVATAR_REGALIA_SET = Object.freeze(new Set(AVATAR_REGALIA_IDS));

        const AVATAR_EXTENDED_OPTIONS = Object.freeze({
            robeColor: Object.freeze([...KOINONIA_AVATAR_OPTIONS.robeColor, ...AVATAR_EXTENDED_ROBE_OPTIONS]),
            hairStyle: KOINONIA_AVATAR_OPTIONS.hairStyle,
            hairColor: KOINONIA_AVATAR_OPTIONS.hairColor,
            skinTone: KOINONIA_AVATAR_OPTIONS.skinTone,
            accessory: Object.freeze([...KOINONIA_AVATAR_OPTIONS.accessory, ...AVATAR_EXTENDED_ACCESSORY_OPTIONS]),
            headwear: AVATAR_HEADWEAR_OPTIONS,
            backGear: AVATAR_BACK_GEAR_OPTIONS,
            aura: AVATAR_AURA_OPTIONS
        });

        const ALLOWED_SETS = Object.freeze({
            robeColor: Object.freeze(new Set(AVATAR_ALL_ROBE_COLORS)),
            hairStyle: Object.freeze(new Set(AVATAR_HAIR_STYLES)),
            hairColor: Object.freeze(new Set(AVATAR_HAIR_COLORS)),
            skinTone: Object.freeze(new Set(AVATAR_SKIN_TONES)),
            accessory: Object.freeze(new Set(AVATAR_ALL_ACCESSORIES)),
            headwear: Object.freeze(new Set(AVATAR_HEADWEAR_IDS)),
            backGear: Object.freeze(new Set(AVATAR_BACK_GEAR_IDS)),
            aura: Object.freeze(new Set(AVATAR_AURA_IDS))
        });

        const DEFAULT_AVATAR_CONFIG = Object.freeze({
            robeColor: 'ember-orange',
            hairStyle: 'short',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'none'
        });

        const ROBE_ALIASES = Object.freeze({
            orange: 'ember-orange',
            ember: 'ember-orange',
            blue: 'sky-blue',
            sky: 'sky-blue',
            navy: 'sky-blue',
            green: 'forest-green',
            forest: 'forest-green',
            emerald: 'forest-green',
            purple: 'royal-purple',
            royal: 'royal-purple',
            violet: 'royal-purple',
            gold: 'sand-gold',
            sand: 'sand-gold',
            amber: 'sand-gold',
            coral: 'coral-rose',
            rose: 'coral-rose',
            crimson: 'coral-rose',
            teal: 'ocean-teal',
            ocean: 'ocean-teal',
            slate: 'warm-slate',
            cream: 'cream-linen',
            linen: 'cream-linen',
            olive: 'olive-sage',
            sage: 'olive-sage'
        });

        const HAIR_COLOR_ALIASES = Object.freeze({
            black: 'warm-black',
            dark: 'warm-black',
            brown: 'chestnut',
            blonde: 'golden-brown',
            gold: 'golden-brown',
            red: 'auburn',
            gray: 'silver',
            grey: 'silver'
        });

        const SKIN_TONE_ALIASES = Object.freeze({
            fair: 'tone-1',
            light: 'tone-2',
            medium: 'tone-3',
            warm: 'tone-3',
            tan: 'tone-4',
            brown: 'tone-5',
            deep: 'tone-6',
            dark: 'tone-6'
        });

        const ACCESSORY_ALIASES = Object.freeze({
            staff: 'pilgrim-staff',
            pin: 'alpha-pin'
        });

        function resolveAllowedToken(raw, allowedSet, aliasMap, fallback) {
            if (typeof raw !== 'string') return fallback;
            const trimmed = raw.trim().toLowerCase();
            if (!trimmed) return fallback;
            if (allowedSet.has(trimmed)) return trimmed;
            if (aliasMap && Object.prototype.hasOwnProperty.call(aliasMap, trimmed)) {
                const mapped = aliasMap[trimmed];
                if (allowedSet.has(mapped)) return mapped;
            }
            return fallback;
        }

        function sanitize(input) {
            const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
            const rawRobe = src.robeColor !== undefined ? src.robeColor
                : (src.robe_color !== undefined ? src.robe_color : src.robe);
            const rawHairStyle = src.hairStyle !== undefined ? src.hairStyle : src.hair_style;
            const rawHairColor = src.hairColor !== undefined ? src.hairColor : src.hair_color;
            const rawSkinTone = src.skinTone !== undefined ? src.skinTone
                : (src.skin_tone !== undefined ? src.skin_tone : src.skin);
            const rawAccessory = src.accessory !== undefined ? src.accessory
                : (src.prop !== undefined ? src.prop : undefined);

            const out = {
                robeColor: resolveAllowedToken(rawRobe, ALLOWED_SETS.robeColor, ROBE_ALIASES, DEFAULT_AVATAR_CONFIG.robeColor),
                hairStyle: resolveAllowedToken(rawHairStyle, ALLOWED_SETS.hairStyle, null, DEFAULT_AVATAR_CONFIG.hairStyle),
                hairColor: resolveAllowedToken(rawHairColor, ALLOWED_SETS.hairColor, HAIR_COLOR_ALIASES, DEFAULT_AVATAR_CONFIG.hairColor),
                skinTone: resolveAllowedToken(rawSkinTone, ALLOWED_SETS.skinTone, SKIN_TONE_ALIASES, DEFAULT_AVATAR_CONFIG.skinTone),
                accessory: resolveAllowedToken(rawAccessory, ALLOWED_SETS.accessory, ACCESSORY_ALIASES, DEFAULT_AVATAR_CONFIG.accessory)
            };

            const rawHeadwear = src.headwear;
            const rawBackGear = src.backGear !== undefined ? src.backGear : src.back_gear;
            const rawAura = src.aura;
            const rawPinned = src.pinnedBadges !== undefined ? src.pinnedBadges : src.pinned_badges;
            if (rawHeadwear !== undefined) {
                out.headwear = resolveAllowedToken(rawHeadwear, ALLOWED_SETS.headwear, null, 'none');
            }
            if (rawBackGear !== undefined) {
                out.backGear = resolveAllowedToken(rawBackGear, ALLOWED_SETS.backGear, null, 'none');
            }
            if (rawAura !== undefined) {
                out.aura = resolveAllowedToken(rawAura, ALLOWED_SETS.aura, null, 'none');
            }
            if (Array.isArray(rawPinned)) {
                out.pinnedBadges = rawPinned.slice(0, 6);
            }
            const rawRegalia = src.regaliaIds !== undefined ? src.regaliaIds : src.regalia_ids;
            if (Array.isArray(rawRegalia)) {
                const seenReg = new Set();
                const cleanReg = [];
                for (let i = 0; i < rawRegalia.length; i += 1) {
                    const rid = typeof rawRegalia[i] === 'string' ? rawRegalia[i].trim().toLowerCase() : '';
                    if (rid && AVATAR_REGALIA_SET.has(rid) && !seenReg.has(rid)) {
                        seenReg.add(rid);
                        cleanReg.push(rid);
                    }
                }
                out.regaliaIds = cleanReg;
            }
            return out;
        }

        function normalizeAvatarConfig(input) {
            return sanitize(input);
        }

        function getRobeHex(robeColor) {
            if (typeof robeColor === 'string') {
                if (Object.prototype.hasOwnProperty.call(AVATAR_HEX_PALETTE.robeColor, robeColor)) {
                    return AVATAR_HEX_PALETTE.robeColor[robeColor];
                }
                if (Object.prototype.hasOwnProperty.call(AVATAR_EXTENDED_ROBE_HEX, robeColor)) {
                    return AVATAR_EXTENDED_ROBE_HEX[robeColor];
                }
            }
            return AVATAR_HEX_PALETTE.robeColor[DEFAULT_AVATAR_CONFIG.robeColor];
        }

        function getHairHex(hairColor) {
            if (typeof hairColor === 'string' && Object.prototype.hasOwnProperty.call(AVATAR_HEX_PALETTE.hairColor, hairColor)) {
                return AVATAR_HEX_PALETTE.hairColor[hairColor];
            }
            return AVATAR_HEX_PALETTE.hairColor[DEFAULT_AVATAR_CONFIG.hairColor];
        }

        function getSkinHex(skinTone) {
            if (typeof skinTone === 'string' && Object.prototype.hasOwnProperty.call(AVATAR_HEX_PALETTE.skinTone, skinTone)) {
                return AVATAR_HEX_PALETTE.skinTone[skinTone];
            }
            return AVATAR_HEX_PALETTE.skinTone[DEFAULT_AVATAR_CONFIG.skinTone];
        }

        function hexToNumber(hex) {
            const clean = String(hex || '#EA580C').replace('#', '');
            const parsed = parseInt(clean, 16);
            return Number.isFinite(parsed) ? parsed : 0xEA580C;
        }

        function setMaterialColorHex(material, hex) {
            if (!material) return;
            const num = hexToNumber(hex);
            if (material.color && typeof material.color.setHex === 'function') {
                material.color.setHex(num);
            } else if (material.color && typeof material.color.set === 'function') {
                material.color.set(hex);
            } else {
                material.color = num;
            }
        }

        function configureMeshShadow(mesh, options) {
            if (!mesh || !options) return mesh;
            if (typeof options.castShadow === 'boolean') mesh.castShadow = options.castShadow;
            if (typeof options.receiveShadow === 'boolean') mesh.receiveShadow = options.receiveShadow;
            return mesh;
        }

        function disposeSubtreeResources(rootObj, sharedMaterialsSet) {
            if (!rootObj) return;
            const seenGeo = new Set();
            const seenMat = new Set();
            const visit = (node) => {
                if (!node) return;
                if (node.geometry && !node.geometry.__fogDisposed && typeof node.geometry.dispose === 'function' && !seenGeo.has(node.geometry)) {
                    seenGeo.add(node.geometry);
                    node.geometry.__fogDisposed = true;
                    node.geometry.dispose();
                }
                if (node.material) {
                    const mats = Array.isArray(node.material) ? node.material : [node.material];
                    for (let i = 0; i < mats.length; i += 1) {
                        const m = mats[i];
                        if (m && !m.__fogDisposed && typeof m.dispose === 'function' && !seenMat.has(m)) {
                            if (!sharedMaterialsSet || !sharedMaterialsSet.has(m)) {
                                seenMat.add(m);
                                m.__fogDisposed = true;
                                m.dispose();
                            }
                        }
                    }
                }
                if (Array.isArray(node.children)) {
                    for (let i = 0; i < node.children.length; i += 1) {
                        visit(node.children[i]);
                    }
                }
            };
            visit(rootObj);
            if (Array.isArray(rootObj.children)) {
                rootObj.children.length = 0;
            }
            return { geometries: seenGeo, materials: seenMat };
        }

        function createMesh(THREE, geometry, material, options) {
            const mesh = new THREE.Mesh(geometry, material);
            return configureMeshShadow(mesh, options);
        }

        function populateHairGroup(THREE, hairGroup, hairStyle, materials, options) {
            const hairMat = materials.hair;
            const accentMat = materials.accent;

            if (hairStyle === 'curly') {
                const base = createMesh(THREE, new THREE.SphereGeometry(0.184, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, options);
                base.position.set(0, 0.015, -0.005);
                hairGroup.add(base);

                const puffCoords = [
                    [0, 0.165, 0.04],
                    [-0.11, 0.125, 0.05],
                    [0.11, 0.125, 0.05],
                    [-0.145, 0.05, -0.02],
                    [0.145, 0.05, -0.02],
                    [0, 0.13, -0.10]
                ];
                for (let i = 0; i < puffCoords.length; i += 1) {
                    const c = puffCoords[i];
                    const puff = createMesh(THREE, new THREE.DodecahedronGeometry(0.068, 0), hairMat, options);
                    puff.position.set(c[0], c[1], c[2]);
                    hairGroup.add(puff);
                }
                return;
            }

            if (hairStyle === 'long') {
                const dome = createMesh(THREE, new THREE.SphereGeometry(0.186, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, options);
                dome.position.set(0, 0.014, -0.006);
                hairGroup.add(dome);

                const drape = createMesh(THREE, new THREE.CylinderGeometry(0.155, 0.185, 0.30, 8), hairMat, options);
                drape.position.set(0, -0.11, -0.055);
                hairGroup.add(drape);

                const leftLock = createMesh(THREE, new THREE.BoxGeometry(0.055, 0.24, 0.09), hairMat, options);
                leftLock.position.set(-0.155, -0.08, 0.015);
                hairGroup.add(leftLock);

                const rightLock = createMesh(THREE, new THREE.BoxGeometry(0.055, 0.24, 0.09), hairMat, options);
                rightLock.position.set(0.155, -0.08, 0.015);
                hairGroup.add(rightLock);
                return;
            }

            if (hairStyle === 'ponytail') {
                const dome = createMesh(THREE, new THREE.SphereGeometry(0.185, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, options);
                dome.position.set(0, 0.014, -0.005);
                hairGroup.add(dome);

                const tie = createMesh(THREE, new THREE.TorusGeometry(0.042, 0.014, 6, 10), accentMat, options);
                tie.position.set(0, 0.04, -0.175);
                hairGroup.add(tie);

                const tail = createMesh(THREE, new THREE.CylinderGeometry(0.036, 0.062, 0.22, 7), hairMat, options);
                tail.position.set(0, -0.045, -0.22);
                tail.rotation.x = 0.38;
                hairGroup.add(tail);
                return;
            }

            if (hairStyle === 'cap') {
                const capDome = createMesh(THREE, new THREE.SphereGeometry(0.188, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), accentMat, options);
                capDome.position.set(0, 0.026, 0);
                hairGroup.add(capDome);

                const brim = createMesh(THREE, new THREE.BoxGeometry(0.24, 0.026, 0.145), accentMat, options);
                brim.position.set(0, 0.058, 0.165);
                brim.rotation.x = 0.1;
                hairGroup.add(brim);

                const backHair = createMesh(THREE, new THREE.BoxGeometry(0.22, 0.08, 0.09), hairMat, options);
                backHair.position.set(0, -0.035, -0.135);
                hairGroup.add(backHair);
                return;
            }

            if (hairStyle === 'headband') {
                const dome = createMesh(THREE, new THREE.SphereGeometry(0.184, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, options);
                dome.position.set(0, 0.014, -0.005);
                hairGroup.add(dome);

                const band = createMesh(THREE, new THREE.TorusGeometry(0.178, 0.022, 6, 14), accentMat, options);
                band.position.set(0, 0.065, 0);
                band.rotation.x = Math.PI * 0.5;
                hairGroup.add(band);
                return;
            }

            // Default: 'short'
            const shortDome = createMesh(THREE, new THREE.SphereGeometry(0.184, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, options);
            shortDome.position.set(0, 0.015, -0.005);
            hairGroup.add(shortDome);

            const fringe = createMesh(THREE, new THREE.BoxGeometry(0.19, 0.045, 0.075), hairMat, options);
            fringe.position.set(0, 0.10, 0.135);
            fringe.rotation.x = -0.18;
            hairGroup.add(fringe);
        }

        function populateAccessoryGroup(THREE, accessoryGroup, accessory, materials, options) {
            if (!accessory || accessory === 'none') return;

            if (accessory === 'lantern') {
                const frameMat = new THREE.MeshStandardMaterial({ color: 0x3F2E21, roughness: 0.65, metalness: 0.35 });
                const glowMat = new THREE.MeshStandardMaterial({
                    color: 0xFDE047,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 0.9,
                    roughness: 0.25
                });

                const lanternRoot = new THREE.Group();
                lanternRoot.position.set(0.30, 0.30, 0.18);

                const cap = createMesh(THREE, new THREE.ConeGeometry(0.075, 0.06, 6), frameMat, options);
                cap.position.set(0, 0.095, 0);
                lanternRoot.add(cap);

                const core = createMesh(THREE, new THREE.OctahedronGeometry(0.058, 0), glowMat, options);
                core.position.set(0, 0.02, 0);
                lanternRoot.add(core);

                const base = createMesh(THREE, new THREE.CylinderGeometry(0.062, 0.068, 0.032, 6), frameMat, options);
                base.position.set(0, -0.05, 0);
                lanternRoot.add(base);

                const handle = createMesh(THREE, new THREE.TorusGeometry(0.04, 0.009, 5, 10), frameMat, options);
                handle.position.set(0, 0.14, 0);
                lanternRoot.add(handle);

                accessoryGroup.add(lanternRoot);
                return;
            }

            if (accessory === 'pilgrim-staff') {
                const woodMat = new THREE.MeshStandardMaterial({ color: 0x7C4A22, roughness: 0.85, metalness: 0.04 });
                const ringMat = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.4, metalness: 0.55 });

                const staffRoot = new THREE.Group();
                staffRoot.position.set(0.32, 0.56, 0.08);
                staffRoot.rotation.z = -0.06;

                const shaft = createMesh(THREE, new THREE.CylinderGeometry(0.018, 0.022, 1.12, 6), woodMat, options);
                staffRoot.add(shaft);

                const crook = createMesh(THREE, new THREE.TorusGeometry(0.055, 0.016, 6, 12, Math.PI * 1.35), woodMat, options);
                crook.position.set(0.035, 0.56, 0);
                staffRoot.add(crook);

                const wrap = createMesh(THREE, new THREE.CylinderGeometry(0.024, 0.024, 0.08, 6), ringMat, options);
                wrap.position.set(0, 0.08, 0);
                staffRoot.add(wrap);

                accessoryGroup.add(staffRoot);
                return;
            }

            if (accessory === 'guitar') {
                const spruceMat = new THREE.MeshStandardMaterial({ color: 0xC88A4B, roughness: 0.6, metalness: 0.08 });
                const neckMat = new THREE.MeshStandardMaterial({ color: 0x4A2C16, roughness: 0.75, metalness: 0.05 });

                const guitarRoot = new THREE.Group();
                guitarRoot.name = 'avatar-prop-guitar';
                guitarRoot.position.set(-0.04, 0.49, -0.275);
                guitarRoot.rotation.x = 0.10;
                guitarRoot.rotation.z = -0.52;

                const lowerBout = createMesh(THREE, new THREE.CylinderGeometry(0.135, 0.135, 0.065, 10), spruceMat, options);
                lowerBout.rotation.x = Math.PI * 0.5;
                lowerBout.position.set(0, -0.06, 0);
                guitarRoot.add(lowerBout);

                const upperBout = createMesh(THREE, new THREE.CylinderGeometry(0.10, 0.10, 0.065, 10), spruceMat, options);
                upperBout.rotation.x = Math.PI * 0.5;
                upperBout.position.set(0, 0.075, 0);
                guitarRoot.add(upperBout);

                const neck = createMesh(THREE, new THREE.BoxGeometry(0.042, 0.34, 0.026), neckMat, options);
                neck.position.set(0, 0.31, 0.01);
                guitarRoot.add(neck);

                const headstock = createMesh(THREE, new THREE.BoxGeometry(0.064, 0.085, 0.028), neckMat, options);
                headstock.position.set(0, 0.50, 0.01);
                guitarRoot.add(headstock);

                accessoryGroup.add(guitarRoot);
                return;
            }

            if (accessory === 'apron') {
                const linenMat = new THREE.MeshStandardMaterial({ color: 0xF5EFE2, roughness: 0.88, metalness: 0.02 });
                const trimMat = new THREE.MeshStandardMaterial({ color: 0xB45309, roughness: 0.72, metalness: 0.06 });

                const bib = createMesh(THREE, new THREE.BoxGeometry(0.22, 0.35, 0.03), linenMat, options);
                bib.position.set(0, 0.33, 0.215);
                bib.rotation.x = -0.14;
                accessoryGroup.add(bib);

                const pocket = createMesh(THREE, new THREE.BoxGeometry(0.13, 0.08, 0.02), trimMat, options);
                pocket.position.set(0, 0.27, 0.235);
                pocket.rotation.x = -0.14;
                accessoryGroup.add(pocket);

                const strap = createMesh(THREE, new THREE.TorusGeometry(0.195, 0.015, 6, 14), trimMat, options);
                strap.position.set(0, 0.39, 0);
                strap.rotation.x = Math.PI * 0.5;
                accessoryGroup.add(strap);
                return;
            }

            if (accessory === 'compass') {
                const brassMat = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.35, metalness: 0.7 });
                const dialMat = new THREE.MeshStandardMaterial({ color: 0x0EA5E9, roughness: 0.3, metalness: 0.15 });

                const compassRoot = new THREE.Group();
                compassRoot.position.set(0.24, 0.36, 0.18);

                const casing = createMesh(THREE, new THREE.CylinderGeometry(0.068, 0.068, 0.028, 10), brassMat, options);
                casing.rotation.x = Math.PI * 0.35;
                compassRoot.add(casing);

                const face = createMesh(THREE, new THREE.CylinderGeometry(0.052, 0.052, 0.031, 10), dialMat, options);
                face.rotation.x = Math.PI * 0.35;
                compassRoot.add(face);

                const loop = createMesh(THREE, new THREE.TorusGeometry(0.022, 0.006, 5, 10), brassMat, options);
                loop.position.set(0, 0.068, -0.02);
                compassRoot.add(loop);

                accessoryGroup.add(compassRoot);
                return;
            }

            if (accessory === 'alpha-pin') {
                const goldMat = new THREE.MeshStandardMaterial({
                    color: 0xF59E0B,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.45,
                    roughness: 0.3,
                    metalness: 0.65
                });

                const pin = createMesh(THREE, new THREE.OctahedronGeometry(0.048, 0), goldMat, options);
                pin.position.set(-0.085, 0.50, 0.195);
                pin.scale.set(1, 1, 0.45);
                accessoryGroup.add(pin);
                return;
            }

            if (accessory === 'scroll-charm') {
                const parchmentMat = new THREE.MeshStandardMaterial({ color: 0xF5E6C8, roughness: 0.85, metalness: 0.02 });
                const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x0F766E, roughness: 0.6, metalness: 0.15 });
                const capMat = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.4, metalness: 0.55 });

                const scrollRoot = new THREE.Group();
                scrollRoot.name = 'avatar-prop-scroll-charm';
                scrollRoot.position.set(0.28, 0.35, 0.16);
                scrollRoot.rotation.z = -0.35;

                const roll = createMesh(THREE, new THREE.CylinderGeometry(0.038, 0.038, 0.24, 8), parchmentMat, options);
                scrollRoot.add(roll);
                const band = createMesh(THREE, new THREE.CylinderGeometry(0.042, 0.042, 0.045, 8), ribbonMat, options);
                scrollRoot.add(band);
                const topKnob = createMesh(THREE, new THREE.SphereGeometry(0.028, 6, 5), capMat, options);
                topKnob.position.set(0, 0.13, 0);
                scrollRoot.add(topKnob);
                const botKnob = createMesh(THREE, new THREE.SphereGeometry(0.028, 6, 5), capMat, options);
                botKnob.position.set(0, -0.13, 0);
                scrollRoot.add(botKnob);

                accessoryGroup.add(scrollRoot);
                return;
            }

            if (accessory === 'event-camera') {
                const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.5, metalness: 0.35 });
                const lensMat = new THREE.MeshStandardMaterial({ color: 0x38BDF8, roughness: 0.2, metalness: 0.7 });
                const silverMat = new THREE.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.35, metalness: 0.6 });

                const camRoot = new THREE.Group();
                camRoot.name = 'avatar-prop-event-camera';
                camRoot.position.set(0.26, 0.34, 0.17);
                camRoot.rotation.y = -0.25;

                const body = createMesh(THREE, new THREE.BoxGeometry(0.145, 0.095, 0.07), bodyMat, options);
                camRoot.add(body);
                const lens = createMesh(THREE, new THREE.CylinderGeometry(0.036, 0.04, 0.055, 8), lensMat, options);
                lens.rotation.x = Math.PI * 0.5;
                lens.position.set(0, 0, 0.05);
                camRoot.add(lens);
                const flash = createMesh(THREE, new THREE.BoxGeometry(0.04, 0.028, 0.03), silverMat, options);
                flash.position.set(0.035, 0.058, 0.005);
                camRoot.add(flash);

                accessoryGroup.add(camRoot);
                return;
            }

            if (accessory === 'stage-mic') {
                const gripMat = new THREE.MeshStandardMaterial({ color: 0x1F2937, roughness: 0.55, metalness: 0.3 });
                const grilleMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.35, metalness: 0.75 });
                const goldRingMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.35, metalness: 0.7 });

                const micRoot = new THREE.Group();
                micRoot.name = 'avatar-prop-stage-mic';
                micRoot.position.set(0.29, 0.38, 0.18);
                micRoot.rotation.x = 0.45;
                micRoot.rotation.z = -0.22;

                const handle = createMesh(THREE, new THREE.CylinderGeometry(0.02, 0.015, 0.19, 7), gripMat, options);
                micRoot.add(handle);
                const collar = createMesh(THREE, new THREE.TorusGeometry(0.024, 0.007, 5, 10), goldRingMat, options);
                collar.position.set(0, 0.095, 0);
                collar.rotation.x = Math.PI * 0.5;
                micRoot.add(collar);
                const head = createMesh(THREE, new THREE.SphereGeometry(0.042, 8, 6), grilleMat, options);
                head.position.set(0, 0.13, 0);
                micRoot.add(head);

                accessoryGroup.add(micRoot);
                return;
            }

            if (accessory === 'golden-torch') {
                const goldMat = new THREE.MeshStandardMaterial({ color: 0xD97706, emissive: 0x92400E, emissiveIntensity: 0.28, roughness: 0.28, metalness: 0.78 });
                const flameMat = new THREE.MeshStandardMaterial({
                    color: 0xFEF08A,
                    emissive: 0xF97316,
                    emissiveIntensity: 1.15,
                    roughness: 0.18
                });
                const haloMat = new THREE.MeshStandardMaterial({
                    color: 0xFDE047,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 0.9,
                    roughness: 0.2,
                    transparent: true,
                    opacity: 0.75
                });

                const torchRoot = new THREE.Group();
                torchRoot.name = 'avatar-prop-golden-torch';
                torchRoot.position.set(0.31, 0.44, 0.16);
                torchRoot.rotation.z = -0.14;

                const handle = createMesh(THREE, new THREE.CylinderGeometry(0.026, 0.016, 0.34, 7), goldMat, options);
                torchRoot.add(handle);
                const cup = createMesh(THREE, new THREE.CylinderGeometry(0.068, 0.032, 0.09, 7), goldMat, options);
                cup.position.set(0, 0.19, 0);
                torchRoot.add(cup);
                const flame = createMesh(THREE, new THREE.OctahedronGeometry(0.075, 0), flameMat, options);
                flame.position.set(0, 0.29, 0);
                flame.scale.set(0.88, 1.4, 0.88);
                torchRoot.add(flame);
                const crownRing = createMesh(THREE, new THREE.TorusGeometry(0.088, 0.01, 5, 14), haloMat, options);
                crownRing.position.set(0, 0.25, 0);
                crownRing.rotation.x = Math.PI * 0.5;
                torchRoot.add(crownRing);

                accessoryGroup.add(torchRoot);
                return;
            }

            if (accessory === 'acoustic-ukulele') {
                const bodyMat = new THREE.MeshStandardMaterial({ color: 0xE2A85A, roughness: 0.56, metalness: 0.06 });
                const neckMat = new THREE.MeshStandardMaterial({ color: 0x5C3A21, roughness: 0.72, metalness: 0.04 });
                const rosetteMat = new THREE.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.55, metalness: 0.12 });

                const ukeRoot = new THREE.Group();
                ukeRoot.name = 'avatar-prop-acoustic-ukulele';
                ukeRoot.position.set(0.27, 0.37, 0.18);
                ukeRoot.rotation.z = -0.58;
                ukeRoot.rotation.y = 0.28;

                const lowerBout = createMesh(THREE, new THREE.CylinderGeometry(0.082, 0.082, 0.042, 10), bodyMat, options);
                lowerBout.rotation.x = Math.PI * 0.5;
                lowerBout.position.set(0, -0.042, 0);
                ukeRoot.add(lowerBout);

                const upperBout = createMesh(THREE, new THREE.CylinderGeometry(0.062, 0.062, 0.042, 10), bodyMat, options);
                upperBout.rotation.x = Math.PI * 0.5;
                upperBout.position.set(0, 0.042, 0);
                ukeRoot.add(upperBout);

                const soundHole = createMesh(THREE, new THREE.TorusGeometry(0.024, 0.006, 5, 10), rosetteMat, options);
                soundHole.position.set(0, 0.01, 0.024);
                ukeRoot.add(soundHole);

                const neck = createMesh(THREE, new THREE.BoxGeometry(0.028, 0.19, 0.018), neckMat, options);
                neck.position.set(0, 0.185, 0.005);
                ukeRoot.add(neck);

                const head = createMesh(THREE, new THREE.BoxGeometry(0.044, 0.055, 0.02), neckMat, options);
                head.position.set(0, 0.30, 0.005);
                ukeRoot.add(head);

                accessoryGroup.add(ukeRoot);
                return;
            }

            if (accessory === 'wooden-canteen') {
                const oakMat = new THREE.MeshStandardMaterial({ color: 0x9A6B3F, roughness: 0.78, metalness: 0.06 });
                const bandMat = new THREE.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.48, metalness: 0.22 });
                const corkMat = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.4, metalness: 0.5 });

                const canteenRoot = new THREE.Group();
                canteenRoot.name = 'avatar-prop-wooden-canteen';
                canteenRoot.position.set(0.25, 0.32, 0.15);
                canteenRoot.rotation.z = 0.15;

                const flask = createMesh(THREE, new THREE.CylinderGeometry(0.072, 0.072, 0.046, 10), oakMat, options);
                flask.rotation.x = Math.PI * 0.5;
                canteenRoot.add(flask);

                const rim = createMesh(THREE, new THREE.TorusGeometry(0.073, 0.01, 6, 12), bandMat, options);
                canteenRoot.add(rim);

                const spout = createMesh(THREE, new THREE.CylinderGeometry(0.018, 0.022, 0.042, 7), corkMat, options);
                spout.position.set(0, 0.088, 0);
                canteenRoot.add(spout);

                accessoryGroup.add(canteenRoot);
            }
        }

        function populateHeadwearGroup(THREE, headwearGroup, headwear, materials, options) {
            if (!headwear || headwear === 'none') return;

            if (headwear === 'harbor-beanie') {
                const knitMat = new THREE.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.9, metalness: 0.02 });
                const cuffMat = new THREE.MeshStandardMaterial({ color: 0xE0F2FE, roughness: 0.85, metalness: 0.02 });

                const dome = createMesh(THREE, new THREE.SphereGeometry(0.194, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), knitMat, options);
                dome.position.set(0, 0.035, 0);
                headwearGroup.add(dome);
                const cuff = createMesh(THREE, new THREE.TorusGeometry(0.184, 0.028, 6, 14), cuffMat, options);
                cuff.position.set(0, 0.055, 0);
                cuff.rotation.x = Math.PI * 0.5;
                headwearGroup.add(cuff);
                const pom = createMesh(THREE, new THREE.DodecahedronGeometry(0.048, 0), cuffMat, options);
                pom.position.set(0, 0.24, -0.01);
                headwearGroup.add(pom);
                return;
            }

            if (headwear === 'sunrise-cap') {
                const capMat = new THREE.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.7, metalness: 0.05 });
                const trimMat = new THREE.MeshStandardMaterial({ color: 0xFDE047, roughness: 0.45, metalness: 0.25 });

                const dome = createMesh(THREE, new THREE.SphereGeometry(0.195, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat, options);
                dome.position.set(0, 0.035, 0);
                headwearGroup.add(dome);
                const brim = createMesh(THREE, new THREE.BoxGeometry(0.25, 0.026, 0.16), capMat, options);
                brim.position.set(0, 0.068, 0.175);
                brim.rotation.x = 0.08;
                headwearGroup.add(brim);
                const crest = createMesh(THREE, new THREE.OctahedronGeometry(0.034, 0), trimMat, options);
                crest.position.set(0, 0.125, 0.175);
                crest.scale.set(1, 1, 0.45);
                headwearGroup.add(crest);
                return;
            }

            if (headwear === 'sailcloth-bandana') {
                const clothMat = new THREE.MeshStandardMaterial({ color: 0x0F766E, roughness: 0.82, metalness: 0.04 });
                const trimMat = new THREE.MeshStandardMaterial({ color: 0xCCFBF1, roughness: 0.8, metalness: 0.02 });

                const band = createMesh(THREE, new THREE.TorusGeometry(0.184, 0.028, 6, 14), clothMat, options);
                band.position.set(0, 0.085, 0);
                band.rotation.x = Math.PI * 0.5;
                headwearGroup.add(band);
                const knot = createMesh(THREE, new THREE.SphereGeometry(0.036, 6, 5), trimMat, options);
                knot.position.set(0, 0.075, -0.195);
                headwearGroup.add(knot);
                const tailL = createMesh(THREE, new THREE.BoxGeometry(0.035, 0.11, 0.018), clothMat, options);
                tailL.position.set(-0.028, 0.015, -0.21);
                tailL.rotation.z = -0.28;
                headwearGroup.add(tailL);
                const tailR = createMesh(THREE, new THREE.BoxGeometry(0.035, 0.11, 0.018), clothMat, options);
                tailR.position.set(0.028, 0.015, -0.21);
                tailR.rotation.z = 0.28;
                headwearGroup.add(tailR);
                return;
            }

            if (headwear === 'sport-headband') {
                const bandMat = new THREE.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.78, metalness: 0.04 });
                const stripeMat = new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.7, metalness: 0.05 });

                const band = createMesh(THREE, new THREE.TorusGeometry(0.183, 0.024, 6, 14), bandMat, options);
                band.position.set(0, 0.078, 0);
                band.rotation.x = Math.PI * 0.5;
                headwearGroup.add(band);
                const badge = createMesh(THREE, new THREE.BoxGeometry(0.075, 0.036, 0.02), stripeMat, options);
                badge.position.set(0, 0.078, 0.182);
                headwearGroup.add(badge);
                return;
            }

            if (headwear === 'spark-visor') {
                const frameMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.35, metalness: 0.65 });
                const lensMat = new THREE.MeshStandardMaterial({
                    color: 0xF59E0B,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.55,
                    roughness: 0.18,
                    metalness: 0.35,
                    transparent: true,
                    opacity: 0.85
                });

                const strap = createMesh(THREE, new THREE.TorusGeometry(0.185, 0.016, 6, 14), frameMat, options);
                strap.position.set(0, 0.05, 0);
                strap.rotation.x = Math.PI * 0.5;
                headwearGroup.add(strap);
                const shield = createMesh(THREE, new THREE.BoxGeometry(0.27, 0.075, 0.095), lensMat, options);
                shield.position.set(0, 0.032, 0.155);
                headwearGroup.add(shield);
                return;
            }

            if (headwear === 'straw-sunhat') {
                const strawMat = new THREE.MeshStandardMaterial({ color: 0xEAB308, roughness: 0.86, metalness: 0.02 });
                const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.65, metalness: 0.08 });

                const hatRoot = new THREE.Group();
                hatRoot.name = 'avatar-headwear-straw-sunhat';
                const brim = createMesh(THREE, new THREE.CylinderGeometry(0.32, 0.34, 0.026, 14), strawMat, options);
                brim.position.set(0, 0.105, 0);
                hatRoot.add(brim);

                const crown = createMesh(THREE, new THREE.CylinderGeometry(0.155, 0.185, 0.115, 12), strawMat, options);
                crown.position.set(0, 0.17, 0);
                hatRoot.add(crown);

                const band = createMesh(THREE, new THREE.TorusGeometry(0.184, 0.018, 6, 14), ribbonMat, options);
                band.position.set(0, 0.125, 0);
                band.rotation.x = Math.PI * 0.5;
                hatRoot.add(band);

                headwearGroup.add(hatRoot);
                return;
            }

            if (headwear === 'bucket-hat') {
                const clothMat = new THREE.MeshStandardMaterial({ color: 0x0EA5E9, roughness: 0.8, metalness: 0.04 });
                const trimMat = new THREE.MeshStandardMaterial({ color: 0xFAF8F5, roughness: 0.78, metalness: 0.04 });

                const hatRoot = new THREE.Group();
                hatRoot.name = 'avatar-headwear-bucket-hat';
                const crown = createMesh(THREE, new THREE.CylinderGeometry(0.165, 0.192, 0.125, 12), clothMat, options);
                crown.position.set(0, 0.155, 0);
                hatRoot.add(crown);

                const brim = createMesh(THREE, new THREE.CylinderGeometry(0.19, 0.27, 0.055, 12), clothMat, options);
                brim.position.set(0, 0.088, 0);
                hatRoot.add(brim);

                const stripe = createMesh(THREE, new THREE.TorusGeometry(0.188, 0.014, 6, 14), trimMat, options);
                stripe.position.set(0, 0.118, 0);
                stripe.rotation.x = Math.PI * 0.5;
                hatRoot.add(stripe);

                headwearGroup.add(hatRoot);
            }
        }

        function populateBackGearGroup(THREE, backGearGroup, backGear, materials, options) {
            if (!backGear || backGear === 'none') return;

            if (backGear === 'woven-scarf') {
                const scarfMat = new THREE.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.88, metalness: 0.02 });
                const stripeMat = new THREE.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.82, metalness: 0.04 });

                const wrap = createMesh(THREE, new THREE.TorusGeometry(0.175, 0.036, 6, 14), scarfMat, options);
                wrap.position.set(0, 0.605, 0);
                wrap.rotation.x = Math.PI * 0.5;
                backGearGroup.add(wrap);
                const tail = createMesh(THREE, new THREE.BoxGeometry(0.085, 0.24, 0.028), scarfMat, options);
                tail.position.set(0.085, 0.46, 0.185);
                tail.rotation.x = -0.14;
                backGearGroup.add(tail);
                const trim = createMesh(THREE, new THREE.BoxGeometry(0.088, 0.035, 0.03), stripeMat, options);
                trim.position.set(0.085, 0.36, 0.20);
                backGearGroup.add(trim);
                return;
            }

            if (backGear === 'steward-sash' || backGear === 'golden-sash') {
                // v239 — Ribbonless Marshal/Sheriff Star Chest Medal Emblem (replaces broken YZ torus hoop)
                const isGold = backGear === 'golden-sash';
                const pin = createMarshalMedalPin(THREE, 'star', {
                    metal: isGold ? 0xF59E0B : 0xD97706,
                    accent: 0xFEF08A,
                    emissive: isGold ? 0xB45309 : 0x92400E,
                    emissiveIntensity: isGold ? 0.35 : 0.22
                }, options);
                pin.name = `avatar-back-${backGear}-pin`;
                pin.position.set(-0.082, 0.50, 0.194);
                backGearGroup.add(pin);
                return;
            }

            if (backGear === 'campfire-medallion') {
                // v239 — Ribbonless Circular Sheriff-Style Campfire Medallion Pin flush on chest (no neck ring)
                const pin = createMarshalMedalPin(THREE, 'circle', {
                    metal: 0xF59E0B,
                    accent: 0xFEF08A,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.35
                }, options);
                pin.name = 'avatar-back-campfire-medallion-pin';
                pin.position.set(0.0, 0.49, 0.196);
                pin.scale.setScalar(1.18);
                backGearGroup.add(pin);
                return;
            }

            if (backGear === 'trail-pack' || backGear === 'explorer-pack') {
                const isExplorer = backGear === 'explorer-pack';
                const packMat = new THREE.MeshStandardMaterial({
                    color: isExplorer ? 0x1E3A5F : 0x0F766E,
                    roughness: 0.8,
                    metalness: 0.05
                });
                const accentMat = new THREE.MeshStandardMaterial({
                    color: isExplorer ? 0xD97706 : 0xF59E0B,
                    roughness: 0.55,
                    metalness: 0.25
                });

                const packRoot = new THREE.Group();
                packRoot.name = `avatar-back-${backGear}`;
                packRoot.position.set(0, 0.45, -0.25);

                const mainBox = createMesh(
                    THREE,
                    new THREE.BoxGeometry(isExplorer ? 0.28 : 0.23, isExplorer ? 0.34 : 0.28, isExplorer ? 0.15 : 0.12),
                    packMat,
                    options
                );
                packRoot.add(mainBox);

                const flap = createMesh(
                    THREE,
                    new THREE.BoxGeometry(isExplorer ? 0.29 : 0.24, 0.07, isExplorer ? 0.16 : 0.13),
                    accentMat,
                    options
                );
                flap.position.set(0, isExplorer ? 0.15 : 0.12, 0.005);
                packRoot.add(flap);

                const roll = createMesh(
                    THREE,
                    new THREE.CylinderGeometry(0.045, 0.045, isExplorer ? 0.30 : 0.24, 8),
                    accentMat,
                    options
                );
                roll.rotation.z = Math.PI * 0.5;
                roll.position.set(0, isExplorer ? 0.21 : 0.175, -0.01);
                packRoot.add(roll);

                if (isExplorer) {
                    const pouchL = createMesh(THREE, new THREE.BoxGeometry(0.055, 0.14, 0.09), packMat, options);
                    pouchL.position.set(-0.165, -0.04, 0);
                    packRoot.add(pouchL);
                    const pouchR = createMesh(THREE, new THREE.BoxGeometry(0.055, 0.14, 0.09), packMat, options);
                    pouchR.position.set(0.165, -0.04, 0);
                    packRoot.add(pouchR);
                }

                backGearGroup.add(packRoot);
                return;
            }

            if (backGear === 'ceremonial-cape' || backGear === 'dawnbreak-cloak') {
                const isDawnbreak = backGear === 'dawnbreak-cloak';
                const capeMat = new THREE.MeshStandardMaterial({
                    color: isDawnbreak ? 0x312E81 : 0xB91C1C,
                    roughness: 0.72,
                    metalness: 0.12
                });
                const trimMat = new THREE.MeshStandardMaterial({
                    color: isDawnbreak ? 0xF59E0B : 0xFDE047,
                    emissive: isDawnbreak ? 0xEA580C : 0xB45309,
                    emissiveIntensity: 0.32,
                    roughness: 0.38,
                    metalness: 0.6
                });

                const capeRoot = new THREE.Group();
                capeRoot.name = `avatar-back-${backGear}`;

                const mantle = createMesh(THREE, new THREE.BoxGeometry(0.38, 0.54, 0.045), capeMat, options);
                mantle.position.set(0, 0.35, -0.23);
                mantle.rotation.x = 0.16;
                capeRoot.add(mantle);

                const hem = createMesh(THREE, new THREE.BoxGeometry(0.39, 0.055, 0.05), trimMat, options);
                hem.position.set(0, 0.10, -0.27);
                hem.rotation.x = 0.16;
                capeRoot.add(hem);

                const claspL = createMesh(THREE, new THREE.OctahedronGeometry(0.036, 0), trimMat, options);
                claspL.position.set(-0.145, 0.57, 0.08);
                capeRoot.add(claspL);
                const claspR = createMesh(THREE, new THREE.OctahedronGeometry(0.036, 0), trimMat, options);
                claspR.position.set(0.145, 0.57, 0.08);
                capeRoot.add(claspR);

                backGearGroup.add(capeRoot);
                return;
            }

            if (backGear === 'daypack-canvas') {
                const canvasMat = new THREE.MeshStandardMaterial({ color: 0xE7DCC8, roughness: 0.85, metalness: 0.02 });
                const tealMat = new THREE.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.72, metalness: 0.08 });
                const leatherMat = new THREE.MeshStandardMaterial({ color: 0x92400E, roughness: 0.75, metalness: 0.08 });

                const packRoot = new THREE.Group();
                packRoot.name = 'avatar-back-daypack-canvas';
                packRoot.position.set(0, 0.44, -0.235);

                const body = createMesh(THREE, new THREE.BoxGeometry(0.22, 0.27, 0.11), canvasMat, options);
                packRoot.add(body);

                const pocket = createMesh(THREE, new THREE.BoxGeometry(0.17, 0.11, 0.035), tealMat, options);
                pocket.position.set(0, -0.055, -0.068);
                packRoot.add(pocket);

                const strapL = createMesh(THREE, new THREE.BoxGeometry(0.032, 0.22, 0.02), leatherMat, options);
                strapL.position.set(-0.072, 0.01, 0.06);
                packRoot.add(strapL);

                const strapR = createMesh(THREE, new THREE.BoxGeometry(0.032, 0.22, 0.02), leatherMat, options);
                strapR.position.set(0.072, 0.01, 0.06);
                packRoot.add(strapR);

                backGearGroup.add(packRoot);
                return;
            }

            if (backGear === 'ribbon-streamer') {
                const goldMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.5, metalness: 0.18 });
                const tealMat = new THREE.MeshStandardMaterial({ color: 0x2DD4BF, roughness: 0.55, metalness: 0.12 });

                const ribbonRoot = new THREE.Group();
                ribbonRoot.name = 'avatar-back-ribbon-streamer';

                const knot = createMesh(THREE, new THREE.OctahedronGeometry(0.055, 0), goldMat, options);
                knot.position.set(0, 0.52, -0.22);
                ribbonRoot.add(knot);

                const tailL = createMesh(THREE, new THREE.BoxGeometry(0.055, 0.34, 0.016), tealMat, options);
                tailL.position.set(-0.065, 0.34, -0.25);
                tailL.rotation.z = -0.24;
                tailL.rotation.x = 0.2;
                ribbonRoot.add(tailL);

                const tailR = createMesh(THREE, new THREE.BoxGeometry(0.055, 0.34, 0.016), goldMat, options);
                tailR.position.set(0.065, 0.34, -0.25);
                tailR.rotation.z = 0.24;
                tailR.rotation.x = 0.2;
                ribbonRoot.add(tailR);

                backGearGroup.add(ribbonRoot);
            }
        }

        const MARSHAL_PIN_PALETTES = Object.freeze([
            Object.freeze({ name: 'sunrise-gold', metal: 0xF59E0B, accent: 0xFEF08A, emissive: 0xB45309, emissiveIntensity: 0.32 }),
            Object.freeze({ name: 'coastal-teal', metal: 0x0D9488, accent: 0x99F6E4, emissive: 0x0F766E, emissiveIntensity: 0.28 }),
            Object.freeze({ name: 'sky-blue', metal: 0x0284C7, accent: 0xBAE6FD, emissive: 0x0369A1, emissiveIntensity: 0.28 }),
            Object.freeze({ name: 'warm-coral', metal: 0xEA580C, accent: 0xFDE68A, emissive: 0xC2410C, emissiveIntensity: 0.32 })
        ]);

        function resolveMarshalPinPalette(badgeItem, index) {
            const tier = badgeItem && typeof badgeItem === 'object'
                ? String(badgeItem.tier || badgeItem.category || '').trim().toLowerCase()
                : '';
            if (tier === 'legend' || tier === 'lifetime') return MARSHAL_PIN_PALETTES[3];
            if (tier === 'steward' || tier === 'role') return MARSHAL_PIN_PALETTES[0];
            if (tier === 'gatherer') return MARSHAL_PIN_PALETTES[2];
            if (tier === 'digital_keepsake') return MARSHAL_PIN_PALETTES[1];
            return MARSHAL_PIN_PALETTES[Math.abs(Number(index) || 0) % MARSHAL_PIN_PALETTES.length];
        }

        /**
         * v239 — Builds a sleek, ribbonless Marshal / Sheriff-style Star or Circle metallic chest medal pin.
         * Zero dangling ribbons, zero neck-crossing hoops, zero ConeGeometry, 100% disposable.
         */
        function createMarshalMedalPin(THREE, style, palette, options) {
            const pal = palette || MARSHAL_PIN_PALETTES[0];
            const pinRoot = new THREE.Group();
            pinRoot.userData.isMarshalMedalPin = true;
            pinRoot.userData.marshalPinStyle = style === 'circle' ? 'circle' : 'star';

            const metalMat = new THREE.MeshStandardMaterial({
                color: pal.metal,
                emissive: pal.emissive || 0x000000,
                emissiveIntensity: pal.emissiveIntensity || 0.25,
                roughness: 0.28,
                metalness: 0.76
            });
            const accentMat = new THREE.MeshStandardMaterial({
                color: pal.accent || 0xFEF08A,
                emissive: pal.metal,
                emissiveIntensity: 0.35,
                roughness: 0.22,
                metalness: 0.65
            });

            if (style === 'circle') {
                // Beveled circular Sheriff badge disc + metallic outer rim + center crest stud
                const disc = createMesh(THREE, new THREE.CylinderGeometry(0.022, 0.024, 0.009, 10), metalMat, options);
                disc.rotation.x = Math.PI * 0.5;
                pinRoot.add(disc);

                const rim = createMesh(THREE, new THREE.TorusGeometry(0.023, 0.0045, 5, 12), accentMat, options);
                rim.position.set(0, 0, 0.003);
                pinRoot.add(rim);

                const stud = createMesh(THREE, new THREE.OctahedronGeometry(0.011, 0), accentMat, options);
                stud.position.set(0, 0, 0.007);
                stud.scale.set(1, 1, 0.45);
                pinRoot.add(stud);
            } else {
                // Crisp 6-point Marshal star built from beveled disc backing + 3 crossed metallic star rays + center stud
                const backing = createMesh(THREE, new THREE.CylinderGeometry(0.019, 0.021, 0.008, 10), metalMat, options);
                backing.rotation.x = Math.PI * 0.5;
                pinRoot.add(backing);

                const rayAngles = [0, Math.PI / 3, (2 * Math.PI) / 3];
                for (let r = 0; r < rayAngles.length; r += 1) {
                    const ray = createMesh(THREE, new THREE.BoxGeometry(0.012, 0.048, 0.008), metalMat, options);
                    ray.rotation.z = rayAngles[r];
                    ray.position.set(0, 0, 0.003);
                    pinRoot.add(ray);
                }

                const centerGem = createMesh(THREE, new THREE.SphereGeometry(0.009, 6, 5), accentMat, options);
                centerGem.position.set(0, 0, 0.008);
                centerGem.scale.set(1, 1, 0.55);
                pinRoot.add(centerGem);
            }

            return pinRoot;
        }

        function populateChestCrestGroup(THREE, crestGroup, pinnedBadges, options) {
            const items = Array.isArray(pinnedBadges) ? pinnedBadges.slice(0, 6) : [];
            const count = items.length;
            if (count <= 0) return;

            const crestRoot = new THREE.Group();
            crestRoot.name = 'avatar-chest-crest-pins';
            crestRoot.userData.marshalPinCount = count;

            // Arrange up to 6 Marshal/Sheriff pins cleanly in 2 neat horizontal chest rows (3 per row)
            const row1Count = Math.min(3, count);
            const row2Count = Math.max(0, count - 3);

            for (let i = 0; i < count; i += 1) {
                const isRow2 = i >= 3;
                const colIdx = isRow2 ? (i - 3) : i;
                const colsInRow = isRow2 ? row2Count : row1Count;
                const spacingX = 0.064;
                const posX = (colIdx - (colsInRow - 1) * 0.5) * spacingX;
                const posY = isRow2 ? 0.440 : 0.502;
                const posZ = isRow2 ? 0.200 : 0.189;
                const style = i % 2 === 0 ? 'star' : 'circle';
                const pal = resolveMarshalPinPalette(items[i], i);

                const pin = createMarshalMedalPin(THREE, style, pal, options);
                pin.name = `avatar-chest-marshal-pin-${i + 1}`;
                pin.position.set(posX, posY, posZ);
                pin.rotation.x = -0.14;
                crestRoot.add(pin);
            }
            crestGroup.add(crestRoot);
        }

        function populateRegaliaGroup(THREE, regaliaGroup, regaliaIds, options) {
            if (!Array.isArray(regaliaIds) || regaliaIds.length === 0) return;
            const seen = new Set();
            for (let i = 0; i < regaliaIds.length; i += 1) {
                const id = typeof regaliaIds[i] === 'string' ? regaliaIds[i].trim().toLowerCase() : '';
                if (!id || !AVATAR_REGALIA_SET.has(id) || seen.has(id)) continue;
                seen.add(id);

                if (id === 'role-fire-facilitator') {
                    // v239 — Ribbonless Sunrise-Gold & Teal Marshal Star Medal Pin (upper-left chest)
                    const root = new THREE.Group();
                    root.name = 'avatar-regalia-role-fire-facilitator';
                    const pin = createMarshalMedalPin(THREE, 'star', MARSHAL_PIN_PALETTES[0], options);
                    pin.position.set(-0.072, 0.504, 0.191);
                    pin.rotation.x = -0.14;
                    root.add(pin);
                    regaliaGroup.add(root);
                    continue;
                }

                if (id === 'role-ministry-leader') {
                    // v239 — Marshal Gold Star Chest Pin + compact right shoulder star stud
                    const crestRoot = new THREE.Group();
                    crestRoot.name = 'avatar-regalia-role-ministry-leader';
                    const chestPin = createMarshalMedalPin(THREE, 'star', MARSHAL_PIN_PALETTES[0], options);
                    chestPin.position.set(0.072, 0.504, 0.191);
                    chestPin.rotation.x = -0.14;
                    crestRoot.add(chestPin);

                    const shoulderPin = createMarshalMedalPin(THREE, 'circle', MARSHAL_PIN_PALETTES[3], options);
                    shoulderPin.position.set(0.192, 0.538, 0.028);
                    shoulderPin.rotation.y = Math.PI * 0.42;
                    shoulderPin.scale.setScalar(0.9);
                    crestRoot.add(shoulderPin);
                    regaliaGroup.add(crestRoot);
                    continue;
                }

                if (id === 'role-event-crew') {
                    // v239 — Coastal-Teal Sheriff Circle Medal Pin + compact hip utility pouch (zero face/neck hoop!)
                    const pouchMat = new THREE.MeshStandardMaterial({ color: 0x1E3A5F, roughness: 0.78, metalness: 0.08 });
                    const claspMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.4, metalness: 0.55 });
                    const crewRoot = new THREE.Group();
                    crewRoot.name = 'avatar-regalia-role-event-crew';

                    const pin = createMarshalMedalPin(THREE, 'circle', MARSHAL_PIN_PALETTES[1], options);
                    pin.position.set(0.0, 0.504, 0.192);
                    pin.rotation.x = -0.14;
                    crewRoot.add(pin);

                    const pouch = createMesh(THREE, new THREE.BoxGeometry(0.092, 0.084, 0.052), pouchMat, options);
                    pouch.position.set(0.192, 0.30, 0.092);
                    pouch.rotation.y = 0.45;
                    crewRoot.add(pouch);

                    const buckle = createMesh(THREE, new THREE.BoxGeometry(0.038, 0.022, 0.058), claspMat, options);
                    buckle.position.set(0.192, 0.324, 0.095);
                    buckle.rotation.y = 0.45;
                    crewRoot.add(buckle);

                    regaliaGroup.add(crewRoot);
                    continue;
                }

                if (id === 'role-shepherd-steward') {
                    // v239 — Warm Coral & Gold Sheriff Circular Medallion Pin (row 2 left chest)
                    const medRoot = new THREE.Group();
                    medRoot.name = 'avatar-regalia-role-shepherd-steward';
                    const pin = createMarshalMedalPin(THREE, 'circle', MARSHAL_PIN_PALETTES[3], options);
                    pin.position.set(-0.072, 0.440, 0.203);
                    pin.rotation.x = -0.14;
                    medRoot.add(pin);
                    regaliaGroup.add(medRoot);
                    continue;
                }

                if (id === 'role-worship-strap') {
                    // v239 — Removed broken purple face/neck torus hoop! Replaced with crisp Sky-Blue & Gold Marshal Star Pin
                    const strapRoot = new THREE.Group();
                    strapRoot.name = 'avatar-regalia-role-worship-strap';
                    const pin = createMarshalMedalPin(THREE, 'star', MARSHAL_PIN_PALETTES[2], options);
                    pin.position.set(0.0, 0.440, 0.204);
                    pin.rotation.x = -0.14;
                    strapRoot.add(pin);
                    regaliaGroup.add(strapRoot);
                    continue;
                }

                if (id === 'role-torchlabs-pioneer') {
                    // v239 — Coastal-Teal & Gold Marshal Star Pin (row 2 right chest)
                    const pinRoot = new THREE.Group();
                    pinRoot.name = 'avatar-regalia-role-torchlabs-pioneer';
                    const pin = createMarshalMedalPin(THREE, 'star', MARSHAL_PIN_PALETTES[1], options);
                    pin.position.set(0.072, 0.440, 0.203);
                    pin.rotation.x = -0.14;
                    pinRoot.add(pin);
                    regaliaGroup.add(pinRoot);
                    continue;
                }

                if (id === 'life-wrist-cuffs') {
                    // Twin colorful ringed wrist cuffs on both forearms
                    const tealMat = new THREE.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.55, metalness: 0.18 });
                    const goldMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.4, metalness: 0.55 });
                    const cuffRoot = new THREE.Group();
                    cuffRoot.name = 'avatar-regalia-life-wrist-cuffs';

                    const cuffL = createMesh(THREE, new THREE.TorusGeometry(0.062, 0.016, 6, 12), tealMat, options);
                    cuffL.position.set(-0.252, 0.345, 0.032);
                    cuffL.rotation.x = Math.PI * 0.5;
                    cuffL.rotation.y = 0.26;
                    cuffRoot.add(cuffL);

                    const beadL = createMesh(THREE, new THREE.TorusGeometry(0.064, 0.009, 5, 12), goldMat, options);
                    beadL.position.set(-0.256, 0.33, 0.034);
                    beadL.rotation.x = Math.PI * 0.5;
                    beadL.rotation.y = 0.26;
                    cuffRoot.add(beadL);

                    const cuffR = createMesh(THREE, new THREE.TorusGeometry(0.062, 0.016, 6, 12), tealMat, options);
                    cuffR.position.set(0.252, 0.345, 0.032);
                    cuffR.rotation.x = Math.PI * 0.5;
                    cuffR.rotation.y = -0.26;
                    cuffRoot.add(cuffR);

                    const beadR = createMesh(THREE, new THREE.TorusGeometry(0.064, 0.009, 5, 12), goldMat, options);
                    beadR.position.set(0.256, 0.33, 0.034);
                    beadR.rotation.x = Math.PI * 0.5;
                    beadR.rotation.y = -0.26;
                    cuffRoot.add(beadR);

                    regaliaGroup.add(cuffRoot);
                    continue;
                }

                if (id === 'life-waist-belt') {
                    // Sculpted waist belt with central golden buckle/emblem
                    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x7C4A22, roughness: 0.78, metalness: 0.08 });
                    const buckleMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0x92400E, emissiveIntensity: 0.2, roughness: 0.32, metalness: 0.72 });
                    const beltRoot = new THREE.Group();
                    beltRoot.name = 'avatar-regalia-life-waist-belt';

                    const beltBand = createMesh(THREE, new THREE.TorusGeometry(0.205, 0.026, 6, 16), leatherMat, options);
                    beltBand.position.set(0, 0.355, 0);
                    beltBand.rotation.x = Math.PI * 0.5;
                    beltRoot.add(beltBand);

                    const buckle = createMesh(THREE, new THREE.BoxGeometry(0.085, 0.068, 0.034), buckleMat, options);
                    buckle.position.set(0, 0.355, 0.215);
                    beltRoot.add(buckle);

                    regaliaGroup.add(beltRoot);
                    continue;
                }

                if (id === 'life-shoulder-mantle') {
                    // Compact coastal-navy shoulder mantle strictly below collar/neck (y <= 0.56)
                    const mantleMat = new THREE.MeshStandardMaterial({ color: 0x1E3A5F, roughness: 0.72, metalness: 0.1 });
                    const trimMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.4, metalness: 0.55 });
                    const mantleRoot = new THREE.Group();
                    mantleRoot.name = 'avatar-regalia-life-shoulder-mantle';

                    const drape = createMesh(THREE, new THREE.CylinderGeometry(0.195, 0.265, 0.14, 10, 1, true), mantleMat, options);
                    drape.position.set(0, 0.525, 0);
                    mantleRoot.add(drape);

                    const hemRing = createMesh(THREE, new THREE.TorusGeometry(0.26, 0.014, 5, 16), trimMat, options);
                    hemRing.position.set(0, 0.458, 0);
                    hemRing.rotation.x = Math.PI * 0.5;
                    mantleRoot.add(hemRing);

                    regaliaGroup.add(mantleRoot);
                    continue;
                }

                if (id === 'life-torchbearer-crest') {
                    // v239 — Grand Ribbonless Sunrise-Gold Marshal Star Crest centered cleanly on chest (zero neck-protruding arc!)
                    const crestRoot = new THREE.Group();
                    crestRoot.name = 'avatar-regalia-life-torchbearer-crest';
                    const grandStar = createMarshalMedalPin(THREE, 'star', {
                        metal: 0xF59E0B,
                        accent: 0xFEF08A,
                        emissive: 0xEA580C,
                        emissiveIntensity: 0.48
                    }, options);
                    grandStar.position.set(0, 0.528, 0.192);
                    grandStar.rotation.x = -0.14;
                    grandStar.scale.setScalar(1.22);
                    crestRoot.add(grandStar);
                    regaliaGroup.add(crestRoot);
                }
            }
        }

        function populateAuraGroup(THREE, auraGroup, aura, materials, options) {
            if (!aura || aura === 'none') return;

            const addOrbitMote = (mat, radius, ang, baseY, size, speed) => {
                const mote = createMesh(THREE, new THREE.OctahedronGeometry(size, 0), mat, options);
                mote.position.set(Math.cos(ang) * radius, baseY, Math.sin(ang) * radius);
                mote.userData.isAuraMote = true;
                mote.userData.orbitRadius = radius;
                mote.userData.orbitAngle = ang;
                mote.userData.baseY = baseY;
                mote.userData.orbitSpeed = speed;
                auraGroup.add(mote);
            };

            if (aura === 'soft-ember') {
                const ringMat = new THREE.MeshStandardMaterial({
                    color: 0xFB923C,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.85,
                    roughness: 0.28,
                    transparent: true,
                    opacity: 0.78
                });
                const ring = createMesh(THREE, new THREE.TorusGeometry(0.37, 0.02, 6, 22), ringMat, options);
                ring.position.set(0, 0.035, 0);
                ring.rotation.x = Math.PI * 0.5;
                auraGroup.add(ring);

                for (let i = 0; i < 5; i += 1) {
                    const ang = (i / 5) * Math.PI * 2;
                    addOrbitMote(ringMat, 0.35, ang, 0.12 + (i % 3) * 0.08, 0.028, 0.85);
                }
                return;
            }

            if (aura === 'starlight-ring') {
                const starMat = new THREE.MeshStandardMaterial({
                    color: 0xFEF08A,
                    emissive: 0x38BDF8,
                    emissiveIntensity: 0.92,
                    roughness: 0.2,
                    metalness: 0.45,
                    transparent: true,
                    opacity: 0.84
                });
                const ring = createMesh(THREE, new THREE.TorusGeometry(0.41, 0.018, 6, 24), starMat, options);
                ring.position.set(0, 0.04, 0);
                ring.rotation.x = Math.PI * 0.5;
                auraGroup.add(ring);

                for (let i = 0; i < 6; i += 1) {
                    const ang = (i / 6) * Math.PI * 2;
                    addOrbitMote(starMat, 0.41, ang, 0.14 + (i % 2) * 0.1, 0.032, 1.15);
                }
                return;
            }

            if (aura === 'sunrise-halo') {
                const outerMat = new THREE.MeshStandardMaterial({
                    color: 0xF59E0B,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.96,
                    roughness: 0.2,
                    metalness: 0.48,
                    transparent: true,
                    opacity: 0.86
                });
                const innerMat = new THREE.MeshStandardMaterial({
                    color: 0xFEF9C3,
                    emissive: 0xFACC15,
                    emissiveIntensity: 1.05,
                    roughness: 0.16,
                    transparent: true,
                    opacity: 0.88
                });
                const outer = createMesh(THREE, new THREE.TorusGeometry(0.45, 0.022, 6, 24), outerMat, options);
                outer.position.set(0, 0.035, 0);
                outer.rotation.x = Math.PI * 0.5;
                auraGroup.add(outer);

                const inner = createMesh(THREE, new THREE.TorusGeometry(0.32, 0.015, 6, 20), innerMat, options);
                inner.position.set(0, 0.055, 0);
                inner.rotation.x = Math.PI * 0.5;
                auraGroup.add(inner);

                for (let i = 0; i < 6; i += 1) {
                    const ang = (i / 6) * Math.PI * 2;
                    addOrbitMote(innerMat, 0.43, ang, 0.18 + (i % 3) * 0.09, 0.034, 1.3);
                }
            }
        }

        function animateAvatarFlair(group, elapsedSec = 0, ecoMode = false) {
            if (!group || !group.userData || !group.userData.koinoniaAvatar) return;
            const refs = group.userData.koinoniaAvatar.refs;
            const auraGroup = refs && refs.auraGroup;
            if (!auraGroup || !Array.isArray(auraGroup.children) || auraGroup.children.length === 0) return;
            const t = Number(elapsedSec) || 0;
            const stepScale = ecoMode ? 0.5 : 1.0;
            for (let i = 0; i < auraGroup.children.length; i += 1) {
                const node = auraGroup.children[i];
                if (!node || !node.userData || !node.userData.isAuraMote) continue;
                const rad = Number(node.userData.orbitRadius) || 0.36;
                const ang = (Number(node.userData.orbitAngle) || 0) + t * (Number(node.userData.orbitSpeed) || 0.9) * stepScale;
                const baseY = Number(node.userData.baseY) || 0.14;
                node.position.set(
                    Math.cos(ang) * rad,
                    baseY + Math.sin(t * 2.4 + i * 1.1) * 0.06,
                    Math.sin(ang) * rad
                );
                node.rotation.y = ang * 1.5;
            }
        }

        function buildShowcasePedestal(THREE, options = {}) {
            if (!THREE || typeof THREE.Group !== 'function') {
                throw new TypeError('buildShowcasePedestal requires a Three.js namespace.');
            }
            const pedestal = new THREE.Group();
            pedestal.name = 'koinonia-showcase-pedestal';
            pedestal.userData.isShowcasePedestal = true;

            const stoneMat = new THREE.MeshStandardMaterial({ color: 0xD6D3CD, roughness: 0.9, metalness: 0.04 });
            const capMat = new THREE.MeshStandardMaterial({ color: 0xE7E2D9, roughness: 0.84, metalness: 0.05 });
            const mossMat = new THREE.MeshStandardMaterial({ color: 0x2E8B57, roughness: 0.86, metalness: 0.02 });
            const goldRimMat = new THREE.MeshStandardMaterial({
                color: 0xF59E0B,
                emissive: 0xD97706,
                emissiveIntensity: 0.35,
                roughness: 0.35,
                metalness: 0.45
            });

            const baseCyl = createMesh(THREE, new THREE.CylinderGeometry(0.84, 0.98, 0.24, 10), stoneMat, options);
            baseCyl.position.set(0, -0.14, 0);
            pedestal.add(baseCyl);

            const topSlab = createMesh(THREE, new THREE.CylinderGeometry(0.76, 0.82, 0.09, 10), capMat, options);
            topSlab.position.set(0, -0.01, 0);
            pedestal.add(topSlab);

            const goldRim = createMesh(THREE, new THREE.TorusGeometry(0.76, 0.018, 6, 20), goldRimMat, options);
            goldRim.position.set(0, 0.032, 0);
            goldRim.rotation.x = Math.PI * 0.5;
            pedestal.add(goldRim);

            const mossCoords = [
                [-0.62, 0.01, 0.42, 0.14],
                [0.58, 0.005, 0.46, 0.12],
                [0.64, -0.02, -0.34, 0.15],
                [-0.55, -0.02, -0.48, 0.13]
            ];
            for (let i = 0; i < mossCoords.length; i += 1) {
                const mc = mossCoords[i];
                const tuft = createMesh(THREE, new THREE.DodecahedronGeometry(mc[3], 0), mossMat, options);
                tuft.position.set(mc[0], mc[1], mc[2]);
                tuft.scale.set(1.25, 0.58, 1.15);
                pedestal.add(tuft);
            }

            return pedestal;
        }

        function disposeShowcasePedestal(pedestal) {
            if (!pedestal) return;
            disposeSubtreeResources(pedestal, null);
        }

        function buildAvatarParts(THREE, config, options = {}) {
            if (!THREE || typeof THREE.Group !== 'function') {
                throw new TypeError('buildAvatarParts requires a Three.js namespace with Group and primitives.');
            }

            const clean = sanitize(config);
            const rootGroup = new THREE.Group();
            rootGroup.name = 'koinonia-avatar-parts';

            const robeMat = new THREE.MeshStandardMaterial({
                color: hexToNumber(getRobeHex(clean.robeColor)),
                roughness: 0.78,
                metalness: 0.05
            });
            const accentMat = new THREE.MeshStandardMaterial({
                color: hexToNumber(getRobeHex(clean.robeColor)),
                roughness: 0.62,
                metalness: 0.12
            });
            const skinMat = new THREE.MeshStandardMaterial({
                color: hexToNumber(getSkinHex(clean.skinTone)),
                roughness: 0.72,
                metalness: 0.02
            });
            const hairMat = new THREE.MeshStandardMaterial({
                color: hexToNumber(getHairHex(clean.hairColor)),
                roughness: 0.82,
                metalness: 0.04
            });
            const sashMat = new THREE.MeshStandardMaterial({
                color: 0xF5E6C8,
                roughness: 0.85,
                metalness: 0.03
            });
            const eyeMat = new THREE.MeshStandardMaterial({
                color: 0x1E1B18,
                roughness: 0.25,
                metalness: 0.08
            });
            const catchlightMat = new THREE.MeshStandardMaterial({
                color: 0xFFFFFF,
                emissive: 0xFFFFFF,
                emissiveIntensity: 0.65,
                roughness: 0.12,
                metalness: 0.0
            });
            const blushMat = new THREE.MeshStandardMaterial({
                color: 0xF48B8B,
                roughness: 0.78,
                metalness: 0.0
            });
            const smileMat = new THREE.MeshStandardMaterial({
                color: 0x7A4234,
                roughness: 0.65,
                metalness: 0.02
            });
            const shoeMat = new THREE.MeshStandardMaterial({
                color: 0x5C3A21,
                roughness: 0.78,
                metalness: 0.05
            });

            const materials = {
                robe: robeMat,
                accent: accentMat,
                skin: skinMat,
                hair: hairMat,
                sash: sashMat,
                eye: eyeMat,
                catchlight: catchlightMat,
                blush: blushMat,
                smile: smileMat,
                shoe: shoeMat
            };
            const sharedMaterialsSet = new Set([
                robeMat, accentMat, skinMat, hairMat, sashMat,
                eyeMat, catchlightMat, blushMat, smileMat, shoeMat
            ]);

            // v238 Stylized chibi-lite tapered tunic torso + collar trim + waist sash + shoes
            const bodyGroup = new THREE.Group();
            bodyGroup.name = 'avatar-body';

            const robeMesh = createMesh(THREE, new THREE.CylinderGeometry(0.154, 0.256, 0.59, 10), robeMat, options);
            robeMesh.position.set(0, 0.325, 0);
            bodyGroup.add(robeMesh);

            const collarMesh = createMesh(THREE, new THREE.CylinderGeometry(0.182, 0.212, 0.105, 10), accentMat, options);
            collarMesh.position.set(0, 0.562, 0);
            bodyGroup.add(collarMesh);

            const collarTrim = createMesh(THREE, new THREE.TorusGeometry(0.132, 0.015, 6, 12), sashMat, options);
            collarTrim.name = 'avatar-collar-trim';
            collarTrim.position.set(0, 0.608, 0);
            collarTrim.rotation.x = Math.PI * 0.5;
            bodyGroup.add(collarTrim);

            const sashMesh = createMesh(THREE, new THREE.TorusGeometry(0.188, 0.022, 6, 14), sashMat, options);
            sashMesh.position.set(0, 0.36, 0);
            sashMesh.rotation.x = Math.PI * 0.5;
            bodyGroup.add(sashMesh);

            // Stylized rounded shoes peeking neatly below the tunic hem
            const leftShoe = createMesh(THREE, new THREE.SphereGeometry(0.056, 8, 6), shoeMat, options);
            leftShoe.name = 'avatar-shoe-left';
            leftShoe.position.set(-0.088, 0.034, 0.034);
            leftShoe.scale.set(0.88, 0.62, 1.32);
            bodyGroup.add(leftShoe);

            const rightShoe = createMesh(THREE, new THREE.SphereGeometry(0.056, 8, 6), shoeMat, options);
            rightShoe.name = 'avatar-shoe-right';
            rightShoe.position.set(0.088, 0.034, 0.034);
            rightShoe.scale.set(0.88, 0.62, 1.32);
            bodyGroup.add(rightShoe);

            // Clean tapered sleeves & rounded hands (aligned with v237 wrist cuffs & hand-held props)
            const leftArm = createMesh(THREE, new THREE.CylinderGeometry(0.052, 0.060, 0.27, 8), robeMat, options);
            leftArm.position.set(-0.225, 0.44, 0.02);
            leftArm.rotation.z = 0.26;
            bodyGroup.add(leftArm);

            const rightArm = createMesh(THREE, new THREE.CylinderGeometry(0.052, 0.060, 0.27, 8), robeMat, options);
            rightArm.position.set(0.225, 0.44, 0.02);
            rightArm.rotation.z = -0.26;
            bodyGroup.add(rightArm);

            const leftHand = createMesh(THREE, new THREE.SphereGeometry(0.046, 8, 6), skinMat, options);
            leftHand.position.set(-0.265, 0.30, 0.04);
            bodyGroup.add(leftHand);

            const rightHand = createMesh(THREE, new THREE.SphereGeometry(0.046, 8, 6), skinMat, options);
            rightHand.position.set(0.265, 0.30, 0.04);
            bodyGroup.add(rightHand);

            rootGroup.add(bodyGroup);

            // v238 Expressive chibi-lite rounded head + catchlight eyes + blush + brows + smile + swappable hair
            const headGroup = new THREE.Group();
            headGroup.name = 'avatar-head';
            headGroup.position.set(0, 0.785, 0);

            const headMesh = createMesh(THREE, new THREE.SphereGeometry(0.178, 12, 10), skinMat, options);
            headMesh.scale.set(1.01, 0.99, 1.0);
            headGroup.add(headMesh);

            const leftEye = createMesh(THREE, new THREE.SphereGeometry(0.022, 8, 6), eyeMat, options);
            leftEye.name = 'avatar-eye-left';
            leftEye.position.set(-0.058, 0.012, 0.166);
            leftEye.scale.set(0.95, 1.18, 0.65);
            headGroup.add(leftEye);

            const rightEye = createMesh(THREE, new THREE.SphereGeometry(0.022, 8, 6), eyeMat, options);
            rightEye.name = 'avatar-eye-right';
            rightEye.position.set(0.058, 0.012, 0.166);
            rightEye.scale.set(0.95, 1.18, 0.65);
            headGroup.add(rightEye);

            // Bright white specular eye catchlight dots (clearly visible in Spotlight & Studio!)
            const leftCatchlight = createMesh(THREE, new THREE.SphereGeometry(0.0085, 6, 5), catchlightMat, options);
            leftCatchlight.name = 'avatar-eye-catchlight-left';
            leftCatchlight.position.set(-0.051, 0.022, 0.178);
            headGroup.add(leftCatchlight);

            const rightCatchlight = createMesh(THREE, new THREE.SphereGeometry(0.0085, 6, 5), catchlightMat, options);
            rightCatchlight.name = 'avatar-eye-catchlight-right';
            rightCatchlight.position.set(0.065, 0.022, 0.178);
            headGroup.add(rightCatchlight);

            const leftSparkle = createMesh(THREE, new THREE.SphereGeometry(0.0045, 5, 4), catchlightMat, options);
            leftSparkle.name = 'avatar-eye-sparkle-left';
            leftSparkle.position.set(-0.063, 0.004, 0.177);
            headGroup.add(leftSparkle);

            const rightSparkle = createMesh(THREE, new THREE.SphereGeometry(0.0045, 5, 4), catchlightMat, options);
            rightSparkle.name = 'avatar-eye-sparkle-right';
            rightSparkle.position.set(0.053, 0.004, 0.177);
            headGroup.add(rightSparkle);

            // Subtle friendly eyebrows matching hair color
            const leftBrow = createMesh(THREE, new THREE.BoxGeometry(0.036, 0.009, 0.012), hairMat, options);
            leftBrow.name = 'avatar-brow-left';
            leftBrow.position.set(-0.058, 0.048, 0.166);
            leftBrow.rotation.z = 0.08;
            headGroup.add(leftBrow);

            const rightBrow = createMesh(THREE, new THREE.BoxGeometry(0.036, 0.009, 0.012), hairMat, options);
            rightBrow.name = 'avatar-brow-right';
            rightBrow.position.set(0.058, 0.048, 0.166);
            rightBrow.rotation.z = -0.08;
            headGroup.add(rightBrow);

            // Warm cheek blush dots
            const leftBlush = createMesh(THREE, new THREE.SphereGeometry(0.024, 7, 5), blushMat, options);
            leftBlush.name = 'avatar-cheek-blush-left';
            leftBlush.position.set(-0.095, -0.018, 0.148);
            leftBlush.scale.set(1.18, 0.68, 0.4);
            headGroup.add(leftBlush);

            const rightBlush = createMesh(THREE, new THREE.SphereGeometry(0.024, 7, 5), blushMat, options);
            rightBlush.name = 'avatar-cheek-blush-right';
            rightBlush.position.set(0.095, -0.018, 0.148);
            rightBlush.scale.set(1.18, 0.68, 0.4);
            headGroup.add(rightBlush);

            // Warm friendly smile curve
            const smileMesh = createMesh(THREE, new THREE.TorusGeometry(0.022, 0.0045, 5, 10, Math.PI), smileMat, options);
            smileMesh.name = 'avatar-smile';
            smileMesh.position.set(0, -0.036, 0.168);
            smileMesh.rotation.z = Math.PI;
            headGroup.add(smileMesh);

            const hairGroup = new THREE.Group();
            hairGroup.name = 'avatar-hair';
            populateHairGroup(THREE, hairGroup, clean.hairStyle, materials, options);
            headGroup.add(hairGroup);

            // v231 — Swappable headwear group mounted on head
            const headwearGroup = new THREE.Group();
            headwearGroup.name = 'avatar-headwear';
            const initialHeadwear = clean.headwear || 'none';
            populateHeadwearGroup(THREE, headwearGroup, initialHeadwear, materials, options);
            headGroup.add(headwearGroup);

            rootGroup.add(headGroup);

            // Swappable participation accessory group
            const accessoryGroup = new THREE.Group();
            accessoryGroup.name = 'avatar-accessory';
            populateAccessoryGroup(THREE, accessoryGroup, clean.accessory, materials, options);
            rootGroup.add(accessoryGroup);

            // v231 — Swappable shoulder/back gear group
            const backGearGroup = new THREE.Group();
            backGearGroup.name = 'avatar-back-gear';
            const initialBackGear = clean.backGear || 'none';
            populateBackGearGroup(THREE, backGearGroup, initialBackGear, materials, options);
            rootGroup.add(backGearGroup);

            // v231 — Swappable footstep/presence aura group
            const auraGroup = new THREE.Group();
            auraGroup.name = 'avatar-aura';
            const initialAura = clean.aura || 'none';
            populateAuraGroup(THREE, auraGroup, initialAura, materials, options);
            rootGroup.add(auraGroup);

            // v235 + v239 — Visible Marshal/Sheriff-style Star & Circle chest medal pins (up to 6 in 2 neat rows)
            const chestCrestGroup = new THREE.Group();
            chestCrestGroup.name = 'avatar-chest-crest';
            const initialPinned = Array.isArray(clean.pinnedBadges) ? clean.pinnedBadges.slice(0, 6) : [];
            populateChestCrestGroup(THREE, chestCrestGroup, initialPinned, options);
            rootGroup.add(chestCrestGroup);

            // v237 — Layered body-worn Real-Life Role & Lifetime Regalia meshes
            const regaliaGroup = new THREE.Group();
            regaliaGroup.name = 'avatar-regalia';
            const initialRegalia = Array.isArray(clean.regaliaIds) ? clean.regaliaIds.slice(0, 10) : [];
            populateRegaliaGroup(THREE, regaliaGroup, initialRegalia, options);
            rootGroup.add(regaliaGroup);

            if (typeof options.scale === 'number' && Number.isFinite(options.scale) && options.scale > 0) {
                rootGroup.scale.setScalar(options.scale);
            }

            rootGroup.userData.koinoniaAvatar = {
                config: {
                    ...clean,
                    headwear: initialHeadwear,
                    backGear: initialBackGear,
                    aura: initialAura,
                    pinnedBadges: initialPinned,
                    regaliaIds: initialRegalia
                },
                options: {
                    castShadow: Boolean(options.castShadow),
                    receiveShadow: Boolean(options.receiveShadow)
                },
                materials,
                sharedMaterialsSet,
                refs: {
                    bodyGroup,
                    headGroup,
                    hairGroup,
                    headwearGroup,
                    accessoryGroup,
                    backGearGroup,
                    auraGroup,
                    chestCrestGroup,
                    regaliaGroup,
                    robeMesh
                }
            };

            return rootGroup;
        }

        function applyAvatarAppearance(group, THREE, config) {
            if (!group || !group.userData || !group.userData.koinoniaAvatar) {
                return sanitize(config);
            }

            const state = group.userData.koinoniaAvatar;
            const prev = state.config || DEFAULT_AVATAR_CONFIG;
            const next = sanitize(config);
            const nextHeadwear = next.headwear !== undefined ? next.headwear : 'none';
            const nextBackGear = next.backGear !== undefined ? next.backGear : 'none';
            const nextAura = next.aura !== undefined ? next.aura : 'none';
            const prevHeadwear = prev.headwear || 'none';
            const prevBackGear = prev.backGear || 'none';
            const prevAura = prev.aura || 'none';

            // In-place material color updates (zero allocations)
            setMaterialColorHex(state.materials.robe, getRobeHex(next.robeColor));
            setMaterialColorHex(state.materials.accent, getRobeHex(next.robeColor));
            setMaterialColorHex(state.materials.hair, getHairHex(next.hairColor));
            setMaterialColorHex(state.materials.skin, getSkinHex(next.skinTone));

            // Rebuild hair subtree only when hairStyle changes
            if (THREE && state.refs.hairGroup && prev.hairStyle !== next.hairStyle) {
                disposeSubtreeResources(state.refs.hairGroup, state.sharedMaterialsSet);
                populateHairGroup(THREE, state.refs.hairGroup, next.hairStyle, state.materials, state.options);
            }

            // Rebuild headwear subtree only when headwear changes
            if (THREE && state.refs.headwearGroup && prevHeadwear !== nextHeadwear) {
                disposeSubtreeResources(state.refs.headwearGroup, state.sharedMaterialsSet);
                populateHeadwearGroup(THREE, state.refs.headwearGroup, nextHeadwear, state.materials, state.options);
            }

            // Rebuild accessory subtree only when accessory changes
            if (THREE && state.refs.accessoryGroup && prev.accessory !== next.accessory) {
                disposeSubtreeResources(state.refs.accessoryGroup, state.sharedMaterialsSet);
                populateAccessoryGroup(THREE, state.refs.accessoryGroup, next.accessory, state.materials, state.options);
            }

            // Rebuild backGear subtree only when backGear changes
            if (THREE && state.refs.backGearGroup && prevBackGear !== nextBackGear) {
                disposeSubtreeResources(state.refs.backGearGroup, state.sharedMaterialsSet);
                populateBackGearGroup(THREE, state.refs.backGearGroup, nextBackGear, state.materials, state.options);
            }

            // Rebuild aura subtree only when aura changes
            if (THREE && state.refs.auraGroup && prevAura !== nextAura) {
                disposeSubtreeResources(state.refs.auraGroup, state.sharedMaterialsSet);
                populateAuraGroup(THREE, state.refs.auraGroup, nextAura, state.materials, state.options);
            }

            // Rebuild chest crest pins when pinnedBadges count/list changes (up to 6 Marshal pins)
            const prevPinned = Array.isArray(prev.pinnedBadges) ? prev.pinnedBadges : [];
            const nextPinned = Array.isArray(next.pinnedBadges)
                ? next.pinnedBadges.slice(0, 6)
                : prevPinned;
            const prevPinKey = prevPinned.map((p) => (typeof p === 'string' ? p : (p && p.slug) || '')).join('|');
            const nextPinKey = nextPinned.map((p) => (typeof p === 'string' ? p : (p && p.slug) || '')).join('|');
            if (THREE && state.refs.chestCrestGroup && prevPinKey !== nextPinKey) {
                disposeSubtreeResources(state.refs.chestCrestGroup, state.sharedMaterialsSet);
                populateChestCrestGroup(THREE, state.refs.chestCrestGroup, nextPinned, state.options);
            }

            // Rebuild layered body-worn regalia meshes when regaliaIds changes
            const prevRegalia = Array.isArray(prev.regaliaIds) ? prev.regaliaIds : [];
            const nextRegalia = Array.isArray(next.regaliaIds) ? next.regaliaIds : prevRegalia;
            const prevRegKey = prevRegalia.join('|');
            const nextRegKey = nextRegalia.join('|');
            if (THREE && state.refs.regaliaGroup && prevRegKey !== nextRegKey) {
                disposeSubtreeResources(state.refs.regaliaGroup, state.sharedMaterialsSet);
                populateRegaliaGroup(THREE, state.refs.regaliaGroup, nextRegalia, state.options);
            }

            state.config = {
                ...next,
                headwear: nextHeadwear,
                backGear: nextBackGear,
                aura: nextAura,
                pinnedBadges: nextPinned,
                regaliaIds: nextRegalia
            };
            return next;
        }

        function disposeAvatarParts(group) {
            if (!group) return;
            const state = group.userData && group.userData.koinoniaAvatar ? group.userData.koinoniaAvatar : null;

            // Dispose every geometry & material in the scene graph (unique-tracked to prevent double-dispose)
            const disposed = disposeSubtreeResources(group, null);

            if (state && state.sharedMaterialsSet) {
                for (const mat of state.sharedMaterialsSet) {
                    if (mat && typeof mat.dispose === 'function' && !disposed.materials.has(mat)) {
                        disposed.materials.add(mat);
                        mat.dispose();
                    }
                }
            }

            if (group.userData) {
                delete group.userData.koinoniaAvatar;
            }
        }

        return Object.freeze({
            STYLIZED_AVATAR_VERSION: 238,
            AVATAR_MARSHAL_PINS_VERSION: 239,
            AVATAR_HEX_PALETTE,
            AVATAR_SPARK_SHOP_ROBE_HEX,
            AVATAR_EXTENDED_ROBE_HEX,
            KOINONIA_AVATAR_OPTIONS,
            AVATAR_EXTENDED_OPTIONS,
            AVATAR_ROBE_COLORS,
            AVATAR_ALL_ROBE_COLORS,
            AVATAR_HAIR_STYLES,
            AVATAR_HAIR_COLORS,
            AVATAR_SKIN_TONES,
            AVATAR_ACCESSORIES,
            AVATAR_ALL_ACCESSORIES,
            AVATAR_HEADWEAR_IDS,
            AVATAR_BACK_GEAR_IDS,
            AVATAR_AURA_IDS,
            AVATAR_REGALIA_IDS,
            DEFAULT_AVATAR_CONFIG,
            sanitize,
            normalizeAvatarConfig,
            getRobeHex,
            getHairHex,
            getSkinHex,
            buildAvatarParts,
            buildAvatarMesh: buildAvatarParts,
            applyAvatarAppearance,
            animateAvatarFlair,
            buildShowcasePedestal,
            disposeShowcasePedestal,
            disposeAvatarParts
        });
    }
);
