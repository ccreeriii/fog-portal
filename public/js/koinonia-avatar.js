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

        const ALLOWED_SETS = Object.freeze({
            robeColor: Object.freeze(new Set(AVATAR_ROBE_COLORS)),
            hairStyle: Object.freeze(new Set(AVATAR_HAIR_STYLES)),
            hairColor: Object.freeze(new Set(AVATAR_HAIR_COLORS)),
            skinTone: Object.freeze(new Set(AVATAR_SKIN_TONES)),
            accessory: Object.freeze(new Set(AVATAR_ACCESSORIES))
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
            return {
                robeColor: resolveAllowedToken(rawRobe, ALLOWED_SETS.robeColor, ROBE_ALIASES, DEFAULT_AVATAR_CONFIG.robeColor),
                hairStyle: resolveAllowedToken(rawHairStyle, ALLOWED_SETS.hairStyle, null, DEFAULT_AVATAR_CONFIG.hairStyle),
                hairColor: resolveAllowedToken(rawHairColor, ALLOWED_SETS.hairColor, HAIR_COLOR_ALIASES, DEFAULT_AVATAR_CONFIG.hairColor),
                skinTone: resolveAllowedToken(rawSkinTone, ALLOWED_SETS.skinTone, SKIN_TONE_ALIASES, DEFAULT_AVATAR_CONFIG.skinTone),
                accessory: resolveAllowedToken(rawAccessory, ALLOWED_SETS.accessory, ACCESSORY_ALIASES, DEFAULT_AVATAR_CONFIG.accessory)
            };
        }

        function normalizeAvatarConfig(input) {
            return sanitize(input);
        }

        function getRobeHex(robeColor) {
            if (typeof robeColor === 'string' && Object.prototype.hasOwnProperty.call(AVATAR_HEX_PALETTE.robeColor, robeColor)) {
                return AVATAR_HEX_PALETTE.robeColor[robeColor];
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

            rootGroup.add(headGroup);

            // Swappable participation accessory group
            const accessoryGroup = new THREE.Group();
            accessoryGroup.name = 'avatar-accessory';
            populateAccessoryGroup(THREE, accessoryGroup, clean.accessory, materials, options);
            rootGroup.add(accessoryGroup);

            if (typeof options.scale === 'number' && Number.isFinite(options.scale) && options.scale > 0) {
                rootGroup.scale.setScalar(options.scale);
            }

            rootGroup.userData.koinoniaAvatar = {
                config: { ...clean },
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
                    accessoryGroup,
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

            // Rebuild accessory subtree only when accessory changes
            if (THREE && state.refs.accessoryGroup && prev.accessory !== next.accessory) {
                disposeSubtreeResources(state.refs.accessoryGroup, state.sharedMaterialsSet);
                populateAccessoryGroup(THREE, state.refs.accessoryGroup, next.accessory, state.materials, state.options);
            }

            state.config = { ...next };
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
            KOINONIA_AVATAR_OPTIONS,
            AVATAR_ROBE_COLORS,
            AVATAR_HAIR_STYLES,
            AVATAR_HAIR_COLORS,
            AVATAR_SKIN_TONES,
            AVATAR_ACCESSORIES,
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
