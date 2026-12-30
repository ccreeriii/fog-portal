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

        // v231 — Extended Unlockable Wardrobe Options & Palettes (additive — preserves exact v172 base exports above)
        const AVATAR_EXTENDED_ROBE_HEX = Object.freeze({
            'coastal-navy': '#1E3A5F',
            'sunburst-gold': '#F59E0B',
            'ministry-crimson': '#9F1239',
            'cozy-vest-amber': '#B45309',
            'royal-indigo': '#3730A3'
        });

        const AVATAR_EXTENDED_ROBE_OPTIONS = Object.freeze([
            Object.freeze({ id: 'coastal-navy', label: 'Coastal Navy', hex: AVATAR_EXTENDED_ROBE_HEX['coastal-navy'] }),
            Object.freeze({ id: 'sunburst-gold', label: 'Sunburst Gold', hex: AVATAR_EXTENDED_ROBE_HEX['sunburst-gold'] }),
            Object.freeze({ id: 'ministry-crimson', label: 'Ministry Crimson', hex: AVATAR_EXTENDED_ROBE_HEX['ministry-crimson'] }),
            Object.freeze({ id: 'cozy-vest-amber', label: 'Cozy Vest Amber', hex: AVATAR_EXTENDED_ROBE_HEX['cozy-vest-amber'] }),
            Object.freeze({ id: 'royal-indigo', label: 'Royal Indigo', hex: AVATAR_EXTENDED_ROBE_HEX['royal-indigo'] })
        ]);

        const AVATAR_EXTENDED_ACCESSORY_OPTIONS = Object.freeze([
            Object.freeze({ id: 'scroll-charm', label: 'Scroll Charm', propNote: 'Bible Story Rescue keepsake' }),
            Object.freeze({ id: 'event-camera', label: 'Event Camera', propNote: 'Capturing real-life gathering moments' }),
            Object.freeze({ id: 'stage-mic', label: 'Stage Mic', propNote: 'Event crew & hosting service gear' }),
            Object.freeze({ id: 'golden-torch', label: 'Golden Torch', propNote: 'Longtime community faithfulness keepsake' })
        ]);

        const AVATAR_HEADWEAR_OPTIONS = Object.freeze([
            Object.freeze({ id: 'none', label: 'None', propNote: 'No headwear' }),
            Object.freeze({ id: 'sailcloth-bandana', label: 'Sailcloth Bandana', propNote: 'Season 1: Dawnbreak voyager bandana' }),
            Object.freeze({ id: 'sport-headband', label: 'Sport Headband', propNote: 'Sports Fest athletic keepsake' }),
            Object.freeze({ id: 'harbor-beanie', label: 'Harbor Beanie', propNote: 'First real-life FOG gathering keepsake' }),
            Object.freeze({ id: 'sunrise-cap', label: 'Sunrise Cap', propNote: 'Early & on-time check-in keepsake' }),
            Object.freeze({ id: 'spark-visor', label: 'Spark Visor', propNote: 'TorchLabs Founding Tester keepsake' })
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
            Object.freeze({ id: 'ceremonial-cape', label: 'Ceremonial Cape', propNote: '20+ gatherings veteran cape' })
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
            if (rawHeadwear !== undefined) {
                out.headwear = resolveAllowedToken(rawHeadwear, ALLOWED_SETS.headwear, null, 'none');
            }
            if (rawBackGear !== undefined) {
                out.backGear = resolveAllowedToken(rawBackGear, ALLOWED_SETS.backGear, null, 'none');
            }
            if (rawAura !== undefined) {
                out.aura = resolveAllowedToken(rawAura, ALLOWED_SETS.aura, null, 'none');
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
                if (node.geometry && typeof node.geometry.dispose === 'function' && !seenGeo.has(node.geometry)) {
                    seenGeo.add(node.geometry);
                    node.geometry.dispose();
                }
                if (node.material) {
                    const mats = Array.isArray(node.material) ? node.material : [node.material];
                    for (let i = 0; i < mats.length; i += 1) {
                        const m = mats[i];
                        if (m && typeof m.dispose === 'function' && !seenMat.has(m)) {
                            if (!sharedMaterialsSet || !sharedMaterialsSet.has(m)) {
                                seenMat.add(m);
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
                const goldMat = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.32, metalness: 0.75 });
                const flameMat = new THREE.MeshStandardMaterial({
                    color: 0xFEF08A,
                    emissive: 0xF97316,
                    emissiveIntensity: 1.05,
                    roughness: 0.2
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
                const flame = createMesh(THREE, new THREE.OctahedronGeometry(0.072, 0), flameMat, options);
                flame.position.set(0, 0.29, 0);
                flame.scale.set(0.85, 1.35, 0.85);
                torchRoot.add(flame);

                accessoryGroup.add(torchRoot);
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
                const isGold = backGear === 'golden-sash';
                const sashMat = new THREE.MeshStandardMaterial({
                    color: isGold ? 0xF59E0B : 0xD97706,
                    emissive: isGold ? 0xB45309 : 0x000000,
                    emissiveIntensity: isGold ? 0.35 : 0,
                    roughness: isGold ? 0.32 : 0.6,
                    metalness: isGold ? 0.65 : 0.25
                });
                const crestMat = new THREE.MeshStandardMaterial({
                    color: 0xFEF08A,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 0.55,
                    roughness: 0.28,
                    metalness: 0.7
                });

                const diag = createMesh(THREE, new THREE.TorusGeometry(0.245, 0.028, 6, 16), sashMat, options);
                diag.position.set(0, 0.46, 0);
                diag.rotation.y = Math.PI * 0.5;
                diag.rotation.x = 0.58;
                backGearGroup.add(diag);
                const crest = createMesh(THREE, new THREE.OctahedronGeometry(0.045, 0), crestMat, options);
                crest.position.set(-0.11, 0.50, 0.20);
                crest.scale.set(1, 1, 0.45);
                backGearGroup.add(crest);
                return;
            }

            if (backGear === 'campfire-medallion') {
                const cordMat = new THREE.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85, metalness: 0.05 });
                const medalMat = new THREE.MeshStandardMaterial({
                    color: 0xF59E0B,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.45,
                    roughness: 0.3,
                    metalness: 0.65
                });

                const cord = createMesh(THREE, new THREE.TorusGeometry(0.16, 0.012, 5, 14), cordMat, options);
                cord.position.set(0, 0.58, 0.02);
                cord.rotation.x = Math.PI * 0.44;
                backGearGroup.add(cord);
                const medal = createMesh(THREE, new THREE.CylinderGeometry(0.058, 0.058, 0.022, 8), medalMat, options);
                medal.position.set(0, 0.47, 0.215);
                medal.rotation.x = Math.PI * 0.5;
                backGearGroup.add(medal);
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
            }
        }

        function populateAuraGroup(THREE, auraGroup, aura, materials, options) {
            if (!aura || aura === 'none') return;

            if (aura === 'soft-ember') {
                const ringMat = new THREE.MeshStandardMaterial({
                    color: 0xFB923C,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.75,
                    roughness: 0.3,
                    transparent: true,
                    opacity: 0.72
                });
                const ring = createMesh(THREE, new THREE.TorusGeometry(0.36, 0.018, 6, 20), ringMat, options);
                ring.position.set(0, 0.035, 0);
                ring.rotation.x = Math.PI * 0.5;
                auraGroup.add(ring);

                for (let i = 0; i < 4; i += 1) {
                    const ang = (i / 4) * Math.PI * 2;
                    const spark = createMesh(THREE, new THREE.OctahedronGeometry(0.026, 0), ringMat, options);
                    spark.position.set(Math.cos(ang) * 0.34, 0.10 + (i % 2) * 0.05, Math.sin(ang) * 0.34);
                    auraGroup.add(spark);
                }
                return;
            }

            if (aura === 'starlight-ring') {
                const starMat = new THREE.MeshStandardMaterial({
                    color: 0xFEF08A,
                    emissive: 0x38BDF8,
                    emissiveIntensity: 0.85,
                    roughness: 0.2,
                    metalness: 0.4,
                    transparent: true,
                    opacity: 0.8
                });
                const ring = createMesh(THREE, new THREE.TorusGeometry(0.40, 0.016, 6, 24), starMat, options);
                ring.position.set(0, 0.04, 0);
                ring.rotation.x = Math.PI * 0.5;
                auraGroup.add(ring);

                for (let i = 0; i < 6; i += 1) {
                    const ang = (i / 6) * Math.PI * 2;
                    const star = createMesh(THREE, new THREE.OctahedronGeometry(0.03, 0), starMat, options);
                    star.position.set(Math.cos(ang) * 0.40, 0.12 + (i % 2) * 0.06, Math.sin(ang) * 0.40);
                    auraGroup.add(star);
                }
                return;
            }

            if (aura === 'sunrise-halo') {
                const outerMat = new THREE.MeshStandardMaterial({
                    color: 0xF59E0B,
                    emissive: 0xEA580C,
                    emissiveIntensity: 0.9,
                    roughness: 0.22,
                    metalness: 0.45,
                    transparent: true,
                    opacity: 0.82
                });
                const innerMat = new THREE.MeshStandardMaterial({
                    color: 0xFEF9C3,
                    emissive: 0xFACC15,
                    emissiveIntensity: 1.0,
                    roughness: 0.18,
                    transparent: true,
                    opacity: 0.85
                });
                const outer = createMesh(THREE, new THREE.TorusGeometry(0.44, 0.02, 6, 24), outerMat, options);
                outer.position.set(0, 0.035, 0);
                outer.rotation.x = Math.PI * 0.5;
                auraGroup.add(outer);

                const inner = createMesh(THREE, new THREE.TorusGeometry(0.32, 0.014, 6, 20), innerMat, options);
                inner.position.set(0, 0.05, 0);
                inner.rotation.x = Math.PI * 0.5;
                auraGroup.add(inner);

                for (let i = 0; i < 6; i += 1) {
                    const ang = (i / 6) * Math.PI * 2;
                    const ray = createMesh(THREE, new THREE.OctahedronGeometry(0.032, 0), innerMat, options);
                    ray.position.set(Math.cos(ang) * 0.42, 0.16 + (i % 3) * 0.04, Math.sin(ang) * 0.42);
                    auraGroup.add(ray);
                }
            }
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
                roughness: 0.4,
                metalness: 0.05
            });

            const materials = {
                robe: robeMat,
                accent: accentMat,
                skin: skinMat,
                hair: hairMat,
                sash: sashMat,
                eye: eyeMat
            };
            const sharedMaterialsSet = new Set([robeMat, accentMat, skinMat, hairMat, sashMat, eyeMat]);

            // Low-poly robe torso + capelet + waist sash
            const bodyGroup = new THREE.Group();
            bodyGroup.name = 'avatar-body';

            const robeMesh = createMesh(THREE, new THREE.CylinderGeometry(0.155, 0.265, 0.62, 8), robeMat, options);
            robeMesh.position.set(0, 0.31, 0);
            bodyGroup.add(robeMesh);

            const collarMesh = createMesh(THREE, new THREE.CylinderGeometry(0.185, 0.215, 0.11, 8), accentMat, options);
            collarMesh.position.set(0, 0.56, 0);
            bodyGroup.add(collarMesh);

            const sashMesh = createMesh(THREE, new THREE.TorusGeometry(0.188, 0.022, 6, 12), sashMat, options);
            sashMesh.position.set(0, 0.36, 0);
            sashMesh.rotation.x = Math.PI * 0.5;
            bodyGroup.add(sashMesh);

            // Low-poly sleeves & hands
            const leftArm = createMesh(THREE, new THREE.CylinderGeometry(0.052, 0.062, 0.28, 6), robeMat, options);
            leftArm.position.set(-0.225, 0.44, 0.02);
            leftArm.rotation.z = 0.26;
            bodyGroup.add(leftArm);

            const rightArm = createMesh(THREE, new THREE.CylinderGeometry(0.052, 0.062, 0.28, 6), robeMat, options);
            rightArm.position.set(0.225, 0.44, 0.02);
            rightArm.rotation.z = -0.26;
            bodyGroup.add(rightArm);

            const leftHand = createMesh(THREE, new THREE.SphereGeometry(0.044, 6, 5), skinMat, options);
            leftHand.position.set(-0.265, 0.30, 0.04);
            bodyGroup.add(leftHand);

            const rightHand = createMesh(THREE, new THREE.SphereGeometry(0.044, 6, 5), skinMat, options);
            rightHand.position.set(0.265, 0.30, 0.04);
            bodyGroup.add(rightHand);

            rootGroup.add(bodyGroup);

            // Low-poly head + eyes + swappable hair group
            const headGroup = new THREE.Group();
            headGroup.name = 'avatar-head';
            headGroup.position.set(0, 0.78, 0);

            const headMesh = createMesh(THREE, new THREE.SphereGeometry(0.172, 10, 8), skinMat, options);
            headGroup.add(headMesh);

            const leftEye = createMesh(THREE, new THREE.SphereGeometry(0.017, 6, 5), eyeMat, options);
            leftEye.position.set(-0.055, 0.015, 0.155);
            headGroup.add(leftEye);

            const rightEye = createMesh(THREE, new THREE.SphereGeometry(0.017, 6, 5), eyeMat, options);
            rightEye.position.set(0.055, 0.015, 0.155);
            headGroup.add(rightEye);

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

            if (typeof options.scale === 'number' && Number.isFinite(options.scale) && options.scale > 0) {
                rootGroup.scale.setScalar(options.scale);
            }

            rootGroup.userData.koinoniaAvatar = {
                config: {
                    ...clean,
                    headwear: initialHeadwear,
                    backGear: initialBackGear,
                    aura: initialAura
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

            state.config = {
                ...next,
                headwear: nextHeadwear,
                backGear: nextBackGear,
                aura: nextAura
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
            AVATAR_HEX_PALETTE,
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
            DEFAULT_AVATAR_CONFIG,
            sanitize,
            normalizeAvatarConfig,
            getRobeHex,
            getHairHex,
            getSkinHex,
            buildAvatarParts,
            buildAvatarMesh: buildAvatarParts,
            applyAvatarAppearance,
            disposeAvatarParts
        });
    }
);
