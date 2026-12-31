/**
 * FOG Portal v237 — Visual Wardrobe SVG Icon & Custom Avatar Bust Portrait Engine
 * public/js/koinonia-avatar-icons.js
 *
 * Zero-dependency dual Browser (window.KoinoniaAvatarIcons) + CommonJS (module.exports) module.
 * Renders crisp stylized vector SVG thumbnails for every wardrobe category and
 * live front-facing avatar bust portraits for Diamond Top-3 Podiums, #4+ rows, and Hero Dashboard.
 * Zero external CDNs, zero inline scripts, zero PII.
 */
(function initKoinoniaAvatarIconsModule(root, factory) {
    'use strict';
    const api = factory();
    if (typeof module === 'object' && module && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.KoinoniaAvatarIcons = api;
    }
})(
    typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : this),
    function createKoinoniaAvatarIconsApi() {
        'use strict';

        const WARDROBE_ICON_VERSION = 237;
        let portraitClipSeq = 0;

        const ROBE_HEX = Object.freeze({
            'ember-orange': '#EA580C',
            'sky-blue': '#0284C7',
            'forest-green': '#15803D',
            'royal-purple': '#7C3AED',
            'sand-gold': '#D97706',
            'coral-rose': '#E11D48',
            'ocean-teal': '#0D9488',
            'warm-slate': '#475569',
            'cream-linen': '#E7DCC8',
            'olive-sage': '#657C4A',
            'coastal-navy': '#1E3A5F',
            'sunburst-gold': '#F59E0B',
            'ministry-crimson': '#9F1239',
            'cozy-vest-amber': '#B45309',
            'royal-indigo': '#3730A3',
            'mint-breeze': '#2DD4BF',
            'lavender-dusk': '#A78BFA'
        });

        const HAIR_HEX = Object.freeze({
            espresso: '#3B2314',
            'warm-black': '#1F1B18',
            chestnut: '#6B3E26',
            auburn: '#9A3412',
            'golden-brown': '#A16207',
            silver: '#CBD5E1'
        });

        const SKIN_HEX = Object.freeze({
            'tone-1': '#FDE2C8',
            'tone-2': '#F1C29B',
            'tone-3': '#D99B6C',
            'tone-4': '#B8764B',
            'tone-5': '#8D5524',
            'tone-6': '#5C3820'
        });

        const SHOP_ITEM_SLOT_MAP = Object.freeze({
            'mint-breeze': 'robeColor',
            'lavender-dusk': 'robeColor',
            'straw-sunhat': 'headwear',
            'bucket-hat': 'headwear',
            'acoustic-ukulele': 'accessory',
            'wooden-canteen': 'accessory',
            'daypack-canvas': 'backGear',
            'ribbon-streamer': 'backGear'
        });

        const TIER_RING_COLORS = Object.freeze({
            starter: '#CBD5E1',
            digital_keepsake: '#0D9488',
            spark_shop: '#0EA5E9',
            gatherer: '#0284C7',
            steward: '#D97706',
            legend: '#EA580C',
            role: '#D97706',
            lifetime: '#EA580C'
        });

        function escAttr(val) {
            return String(val == null ? '' : val)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function safeHex(raw, fallback) {
            const s = typeof raw === 'string' ? raw.trim() : '';
            return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
        }

        function shadeHex(hex, percent) {
            const clean = safeHex(hex, '#0D9488').slice(1);
            const r = parseInt(clean.slice(0, 2), 16);
            const g = parseInt(clean.slice(2, 4), 16);
            const b = parseInt(clean.slice(4, 6), 16);
            const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
            const delta = Math.round((percent / 100) * 255);
            const toHex = (n) => clamp(n).toString(16).padStart(2, '0');
            return `#${toHex(r + delta)}${toHex(g + delta)}${toHex(b + delta)}`;
        }

        function resolveRobeHex(id, overrideHex) {
            if (overrideHex && /^#[0-9a-fA-F]{6}$/.test(overrideHex)) return overrideHex;
            return ROBE_HEX[String(id || '').trim().toLowerCase()] || ROBE_HEX['ocean-teal'];
        }

        function resolveHairHex(id, overrideHex) {
            if (overrideHex && /^#[0-9a-fA-F]{6}$/.test(overrideHex)) return overrideHex;
            return HAIR_HEX[String(id || '').trim().toLowerCase()] || HAIR_HEX.espresso;
        }

        function resolveSkinHex(id, overrideHex) {
            if (overrideHex && /^#[0-9a-fA-F]{6}$/.test(overrideHex)) return overrideHex;
            return SKIN_HEX[String(id || '').trim().toLowerCase()] || SKIN_HEX['tone-3'];
        }

        function wrapIconSvg(innerMarkup, opts = {}) {
            const size = Number.isFinite(Number(opts.size)) && Number(opts.size) > 0 ? Math.round(Number(opts.size)) : 52;
            const cls = opts.className ? ` class="${escAttr(opts.className)}"` : ' class="eh-wardrobe-icon-svg"';
            const tier = String(opts.tier || '').trim().toLowerCase();
            const rimColor = TIER_RING_COLORS[tier] || '';
            const rimSvg = opts.showTierRim && rimColor
                ? `<rect x="2" y="2" width="60" height="60" rx="14" fill="none" stroke="${escAttr(rimColor)}" stroke-width="2.2" opacity="0.65"/>`
                : '';
            return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}"${cls} aria-hidden="true" focusable="false">${rimSvg}${innerMarkup}</svg>`;
        }

        function renderRobeIconBody(itemId, opts = {}) {
            const id = String(itemId || 'ember-orange').trim().toLowerCase();
            const fill = resolveRobeHex(id, opts.hex);
            const dark = shadeHex(fill, -18);
            const light = shadeHex(fill, 18);
            const isGoldTrim = id === 'sunburst-gold' || id === 'ministry-crimson' || id === 'royal-indigo' || id === 'cozy-vest-amber' || id === 'coastal-navy';
            const isShopTrim = id === 'mint-breeze' || id === 'lavender-dusk';
            const trimColor = isGoldTrim ? '#FDE047' : (isShopTrim ? '#FFFFFF' : '#F5E6C8');
            const sashColor = isGoldTrim ? '#F59E0B' : (isShopTrim ? '#0F766E' : '#F5E6C8');

            return [
                '<ellipse cx="32" cy="56" rx="18" ry="4" fill="#134E4A" opacity="0.12"/>',
                // Sleeves
                `<path d="M18 22 L9 36 L16 40 L23 30 Z" fill="${dark}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round"/>`,
                `<path d="M46 22 L55 36 L48 40 L41 30 Z" fill="${dark}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round"/>`,
                // Tunic body
                `<path d="M21 16 L43 16 L47 24 L45 53 Q32 57 19 53 L17 24 Z" fill="${fill}" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round"/>`,
                // Soft sunlit vertical sheen
                `<path d="M24 19 L29 19 L27 51 L22 50 Z" fill="${light}" opacity="0.35"/>`,
                // Capelet / collar
                `<path d="M20 17 Q32 26 44 17 L41 13 Q32 19 23 13 Z" fill="${trimColor}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round"/>`,
                `<path d="M26 14 Q32 20 38 14" fill="none" stroke="${dark}" stroke-width="1.6" stroke-linecap="round"/>`,
                // Waist sash
                `<rect x="18" y="34" width="28" height="5.5" rx="2.5" fill="${sashColor}" stroke="${dark}" stroke-width="1.2"/>`,
                `<rect x="29" y="33.5" width="6" height="6.5" rx="1.6" fill="${trimColor}" stroke="${dark}" stroke-width="1"/>`,
                // Hem accent
                `<path d="M20 49 Q32 52.5 44 49" fill="none" stroke="${trimColor}" stroke-width="2" stroke-linecap="round" opacity="0.88"/>`,
                isGoldTrim ? '<circle cx="32" cy="25" r="2.2" fill="#FEF08A"/>' : ''
            ].join('');
        }

        function renderHeadwearIconBody(itemId) {
            const id = String(itemId || 'none').trim().toLowerCase();
            if (id === 'none') {
                return [
                    '<circle cx="32" cy="32" r="18" fill="#F0FDFA" stroke="#99F6E4" stroke-width="2" stroke-dasharray="5 4"/>',
                    '<path d="M25 32 H39" stroke="#0F766E" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>'
                ].join('');
            }
            if (id === 'straw-sunhat') {
                return [
                    '<ellipse cx="32" cy="43" rx="26" ry="9" fill="#EAB308" stroke="#A16207" stroke-width="1.8"/>',
                    '<ellipse cx="32" cy="42" rx="22" ry="6.5" fill="#FDE047" opacity="0.65"/>',
                    '<path d="M18 39 C19 22 24 18 32 18 C40 18 45 22 46 39 Z" fill="#FACC15" stroke="#A16207" stroke-width="1.8"/>',
                    '<path d="M18.5 36 Q32 41 45.5 36 L46 40 Q32 45 18 40 Z" fill="#0D9488"/>',
                    '<path d="M41 39 L47 44 L43 46 L39 41 Z" fill="#14B8A6"/>'
                ].join('');
            }
            if (id === 'bucket-hat') {
                return [
                    '<path d="M12 42 Q32 50 52 42 L46 33 L18 33 Z" fill="#0284C7" stroke="#075985" stroke-width="1.8" stroke-linejoin="round"/>',
                    '<path d="M18 34 L21 19 Q32 15 43 19 L46 34 Z" fill="#0EA5E9" stroke="#075985" stroke-width="1.8" stroke-linejoin="round"/>',
                    '<path d="M18.5 31 Q32 35 45.5 31 L46 35 Q32 39 18 35 Z" fill="#FAF8F5"/>',
                    '<path d="M24 21 Q32 19 40 21" fill="none" stroke="#BAE6FD" stroke-width="1.6" stroke-linecap="round"/>'
                ].join('');
            }
            if (id === 'harbor-beanie') {
                return [
                    '<circle cx="32" cy="14" r="5.5" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.6"/>',
                    '<path d="M15 39 C15 23 22 17 32 17 C42 17 49 23 49 39 Z" fill="#0284C7" stroke="#075985" stroke-width="1.8"/>',
                    '<path d="M23 19 Q22 29 22 37 M32 17 L32 37 M41 19 Q42 29 42 37" fill="none" stroke="#38BDF8" stroke-width="1.6" opacity="0.7"/>',
                    '<rect x="13" y="36" width="38" height="10" rx="5" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.8"/>',
                    '<line x1="21" y1="38" x2="21" y2="44" stroke="#7DD3FC" stroke-width="1.5"/>',
                    '<line x1="32" y1="38" x2="32" y2="44" stroke="#7DD3FC" stroke-width="1.5"/>',
                    '<line x1="43" y1="38" x2="43" y2="44" stroke="#7DD3FC" stroke-width="1.5"/>'
                ].join('');
            }
            if (id === 'sunrise-cap') {
                return [
                    '<path d="M14 38 C14 23 22 18 32 18 C42 18 48 23 48 38 Z" fill="#EA580C" stroke="#9A3412" stroke-width="1.8"/>',
                    '<path d="M14 37 Q34 34 55 41 Q44 47 22 44 Z" fill="#C2410C" stroke="#9A3412" stroke-width="1.6" stroke-linejoin="round"/>',
                    '<polygon points="32,23 35,28 32,33 29,28" fill="#FDE047" stroke="#9A3412" stroke-width="1"/>',
                    '<circle cx="32" cy="18" r="2.2" fill="#FDE047"/>'
                ].join('');
            }
            if (id === 'sailcloth-bandana') {
                return [
                    '<path d="M13 28 Q32 20 51 28 L49 38 Q32 32 15 38 Z" fill="#0F766E" stroke="#134E4A" stroke-width="1.8" stroke-linejoin="round"/>',
                    '<path d="M18 30 Q32 25 46 30" fill="none" stroke="#CCFBF1" stroke-width="2" stroke-dasharray="4 3"/>',
                    '<circle cx="48" cy="34" r="4.5" fill="#CCFBF1" stroke="#134E4A" stroke-width="1.5"/>',
                    '<path d="M47 38 L44 50 L50 48 Z" fill="#0D9488" stroke="#134E4A" stroke-width="1.3"/>',
                    '<path d="M50 37 L56 47 L51 49 Z" fill="#14B8A6" stroke="#134E4A" stroke-width="1.3"/>'
                ].join('');
            }
            if (id === 'sport-headband') {
                return [
                    '<rect x="11" y="25" width="42" height="14" rx="7" fill="#0D9488" stroke="#115E59" stroke-width="1.8"/>',
                    '<line x1="14" y1="29" x2="50" y2="29" stroke="#99F6E4" stroke-width="1.6" opacity="0.7"/>',
                    '<rect x="26" y="27.5" width="12" height="9" rx="3" fill="#F8FAFC" stroke="#115E59" stroke-width="1.2"/>',
                    '<path d="M29 32 L32 29.5 L35 32 L32 34.5 Z" fill="#F59E0B"/>'
                ].join('');
            }
            if (id === 'spark-visor') {
                return [
                    '<path d="M13 30 Q32 22 51 30" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>',
                    '<path d="M13 30 Q32 25 51 30 L48 42 Q32 46 16 42 Z" fill="#F59E0B" opacity="0.92" stroke="#1E293B" stroke-width="1.8" stroke-linejoin="round"/>',
                    '<path d="M20 33 L30 39 M27 32 L35 37" stroke="#FEF9C3" stroke-width="2" stroke-linecap="round" opacity="0.8"/>'
                ].join('');
            }
            return renderHeadwearIconBody('straw-sunhat');
        }

        function renderHairIconBody(itemId, opts = {}) {
            const id = String(itemId || 'short').trim().toLowerCase();
            const hairFill = resolveHairHex(opts.hairColor, opts.hex);
            const hairDark = shadeHex(hairFill, -18);
            const hairHi = shadeHex(hairFill, 22);
            const skinFill = resolveSkinHex(opts.skinTone);
            const accent = resolveRobeHex(opts.robeColor || 'ocean-teal');

            const faceBase = `<circle cx="32" cy="36" r="14" fill="${skinFill}" opacity="0.48" stroke="${hairDark}" stroke-width="1.2" stroke-opacity="0.35"/>`;

            if (id === 'curly') {
                return [
                    faceBase,
                    `<circle cx="20" cy="27" r="7.5" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.4"/>`,
                    `<circle cx="44" cy="27" r="7.5" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.4"/>`,
                    `<circle cx="25" cy="19" r="8" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.4"/>`,
                    `<circle cx="39" cy="19" r="8" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.4"/>`,
                    `<circle cx="32" cy="17" r="8.5" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.4"/>`,
                    `<circle cx="30" cy="15" r="3" fill="${hairHi}" opacity="0.45"/>`
                ].join('');
            }
            if (id === 'long') {
                return [
                    `<path d="M14 29 C14 14 50 14 50 29 L52 52 Q32 56 12 52 Z" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.6"/>`,
                    faceBase,
                    `<path d="M17 28 C18 16 46 16 47 28 Q32 23 17 28 Z" fill="${hairFill}"/>`,
                    `<path d="M23 19 Q32 16 41 19" fill="none" stroke="${hairHi}" stroke-width="2" stroke-linecap="round" opacity="0.5"/>`
                ].join('');
            }
            if (id === 'ponytail') {
                return [
                    `<path d="M44 26 Q56 26 54 44 Q49 46 45 38 Z" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.5"/>`,
                    `<circle cx="46" cy="27" r="3.4" fill="${accent}" stroke="${hairDark}" stroke-width="1.2"/>`,
                    faceBase,
                    `<path d="M17 31 C17 16 47 16 47 31 Q32 24 17 31 Z" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.5"/>`,
                    `<path d="M24 20 Q32 17 40 20" fill="none" stroke="${hairHi}" stroke-width="2" stroke-linecap="round" opacity="0.5"/>`
                ].join('');
            }
            if (id === 'cap') {
                return [
                    faceBase,
                    `<path d="M16 32 C16 17 48 17 48 32 Z" fill="${accent}" stroke="${shadeHex(accent, -20)}" stroke-width="1.6"/>`,
                    `<path d="M16 31 Q34 28 54 34 Q42 39 22 36 Z" fill="${shadeHex(accent, -12)}" stroke="${shadeHex(accent, -24)}" stroke-width="1.4"/>`,
                    `<path d="M18 34 L17 42 L22 41 Z" fill="${hairFill}"/>`
                ].join('');
            }
            if (id === 'headband') {
                return [
                    faceBase,
                    `<path d="M17 32 C17 16 47 16 47 32 Q32 25 17 32 Z" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.5"/>`,
                    `<path d="M17 28 Q32 22 47 28" fill="none" stroke="${accent}" stroke-width="4.5" stroke-linecap="round"/>`
                ].join('');
            }
            // Default: short
            return [
                faceBase,
                `<path d="M17 32 C17 16 47 16 47 32 L44 28 Q32 23 20 28 Z" fill="${hairFill}" stroke="${hairDark}" stroke-width="1.6" stroke-linejoin="round"/>`,
                `<path d="M22 25 Q29 29 36 25" fill="${hairFill}"/>`,
                `<path d="M24 19 Q32 17 40 19" fill="none" stroke="${hairHi}" stroke-width="2" stroke-linecap="round" opacity="0.45"/>`
            ].join('');
        }

        function renderHairColorIconBody(itemId, opts = {}) {
            const fill = resolveHairHex(itemId, opts.hex);
            const dark = shadeHex(fill, -18);
            const hi = shadeHex(fill, 24);
            return [
                `<path d="M14 40 C13 22 24 12 36 14 C46 16 52 25 50 38 C48 48 39 52 28 51 C19 50 15 46 14 40 Z" fill="${fill}" stroke="${dark}" stroke-width="1.8"/>`,
                `<path d="M23 22 Q32 17 42 23" fill="none" stroke="${hi}" stroke-width="3.2" stroke-linecap="round" opacity="0.65"/>`,
                `<path d="M20 32 Q31 27 44 33" fill="none" stroke="${hi}" stroke-width="2" stroke-linecap="round" opacity="0.4"/>`
            ].join('');
        }

        function renderSkinIconBody(itemId, opts = {}) {
            const fill = resolveSkinHex(itemId, opts.hex);
            const dark = shadeHex(fill, -20);
            const blush = '#FB7185';
            return [
                `<circle cx="32" cy="32" r="21" fill="${fill}" stroke="${dark}" stroke-width="1.8"/>`,
                // Subtle forehead highlight
                '<ellipse cx="26" cy="21" rx="7" ry="3.5" fill="#FFFFFF" opacity="0.22"/>',
                // Friendly eyes with catchlights
                '<circle cx="24.5" cy="31" r="2.6" fill="#1E1B18"/>',
                '<circle cx="23.7" cy="30.1" r="0.9" fill="#FFFFFF"/>',
                '<circle cx="39.5" cy="31" r="2.6" fill="#1E1B18"/>',
                '<circle cx="38.7" cy="30.1" r="0.9" fill="#FFFFFF"/>',
                // Warm cheeks
                `<ellipse cx="19.5" cy="36" rx="3.4" ry="2" fill="${blush}" opacity="0.34"/>`,
                `<ellipse cx="44.5" cy="36" rx="3.4" ry="2" fill="${blush}" opacity="0.34"/>`,
                // Friendly smile
                '<path d="M26.5 39 Q32 44.5 37.5 39" fill="none" stroke="#5C3820" stroke-width="2" stroke-linecap="round"/>'
            ].join('');
        }

        function renderAccessoryIconBody(itemId) {
            const id = String(itemId || 'none').trim().toLowerCase();
            if (id === 'none') {
                return [
                    '<circle cx="32" cy="32" r="18" fill="#F0FDFA" stroke="#99F6E4" stroke-width="2" stroke-dasharray="5 4"/>',
                    '<path d="M25 32 H39" stroke="#0F766E" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>'
                ].join('');
            }
            if (id === 'lantern') {
                return [
                    '<circle cx="32" cy="34" r="16" fill="#FEF08A" opacity="0.4"/>',
                    '<path d="M25 18 Q32 9 39 18" fill="none" stroke="#57534E" stroke-width="2.4" stroke-linecap="round"/>',
                    '<polygon points="20,23 44,23 38,16 26,16" fill="#44403C" stroke="#292524" stroke-width="1.5"/>',
                    '<rect x="22" y="23" width="20" height="22" rx="4" fill="#FDE047" stroke="#44403C" stroke-width="2"/>',
                    '<polygon points="32,27 36,34 32,41 28,34" fill="#F97316"/>',
                    '<rect x="19" y="45" width="26" height="5.5" rx="2.5" fill="#44403C" stroke="#292524" stroke-width="1.5"/>'
                ].join('');
            }
            if (id === 'pilgrim-staff') {
                return [
                    '<path d="M35 54 L29 19 C28 11 40 10 41 18 C41.5 22 38 24 35 23" fill="none" stroke="#7C4A22" stroke-width="4.5" stroke-linecap="round"/>',
                    '<rect x="28.5" y="31" width="7" height="6" rx="1.5" transform="rotate(-10 32 34)" fill="#F59E0B" stroke="#92400E" stroke-width="1.2"/>'
                ].join('');
            }
            if (id === 'guitar') {
                return [
                    '<g transform="rotate(-32 32 32)">',
                    '<rect x="29.5" y="7" width="5" height="23" rx="1.5" fill="#5C3A21" stroke="#3B2314" stroke-width="1.2"/>',
                    '<rect x="28" y="4" width="8" height="6" rx="1.5" fill="#3B2314"/>',
                    '<circle cx="32" cy="35" r="9" fill="#D99B52" stroke="#7C4A22" stroke-width="1.6"/>',
                    '<circle cx="32" cy="46" r="11.5" fill="#C88A4B" stroke="#7C4A22" stroke-width="1.6"/>',
                    '<circle cx="32" cy="39" r="3.4" fill="#3B2314"/>',
                    '<rect x="28" y="48" width="8" height="2.4" rx="1" fill="#3B2314"/>',
                    '</g>'
                ].join('');
            }
            if (id === 'acoustic-ukulele') {
                return [
                    '<g transform="rotate(-28 32 32)">',
                    '<rect x="30" y="10" width="4" height="19" rx="1.4" fill="#5C3A21"/>',
                    '<rect x="28.5" y="8" width="7" height="5" rx="1.4" fill="#4A2C16"/>',
                    '<circle cx="32" cy="33" r="7.5" fill="#F2BE72" stroke="#9A6B3F" stroke-width="1.5"/>',
                    '<circle cx="32" cy="43" r="9.5" fill="#E2A85A" stroke="#9A6B3F" stroke-width="1.5"/>',
                    '<circle cx="32" cy="37" r="3.2" fill="#4A2C16" stroke="#0D9488" stroke-width="1.6"/>',
                    '</g>'
                ].join('');
            }
            if (id === 'wooden-canteen') {
                return [
                    '<rect x="28" y="11" width="8" height="7" rx="2" fill="#D97706" stroke="#78350F" stroke-width="1.5"/>',
                    '<circle cx="32" cy="35" r="17" fill="#9A6B3F" stroke="#5C3A21" stroke-width="2"/>',
                    '<circle cx="32" cy="35" r="13" fill="none" stroke="#0D9488" stroke-width="3"/>',
                    '<circle cx="32" cy="35" r="5" fill="#D97706" opacity="0.8"/>'
                ].join('');
            }
            if (id === 'apron') {
                return [
                    '<path d="M24 14 Q32 8 40 14" fill="none" stroke="#B45309" stroke-width="2.6" stroke-linecap="round"/>',
                    '<path d="M22 16 L42 16 L46 52 L18 52 Z" fill="#FAF8F5" stroke="#B45309" stroke-width="2" stroke-linejoin="round"/>',
                    '<line x1="12" y1="30" x2="52" y2="30" stroke="#B45309" stroke-width="2.5" stroke-linecap="round"/>',
                    '<rect x="24" y="34" width="16" height="10" rx="2.5" fill="#FEF3C7" stroke="#B45309" stroke-width="1.5"/>'
                ].join('');
            }
            if (id === 'compass') {
                return [
                    '<circle cx="32" cy="13" r="4" fill="none" stroke="#D97706" stroke-width="2.4"/>',
                    '<circle cx="32" cy="35" r="17" fill="#F59E0B" stroke="#92400E" stroke-width="2"/>',
                    '<circle cx="32" cy="35" r="13" fill="#0EA5E9" stroke="#0369A1" stroke-width="1.4"/>',
                    '<polygon points="32,24 35.5,35 32,38 28.5,35" fill="#FEF08A"/>',
                    '<polygon points="32,46 35.5,35 32,32 28.5,35" fill="#FFFFFF" opacity="0.85"/>',
                    '<circle cx="32" cy="35" r="2.2" fill="#92400E"/>'
                ].join('');
            }
            if (id === 'alpha-pin') {
                return [
                    '<polygon points="32,11 49,25 43,49 21,49 15,25" fill="#F59E0B" stroke="#9A3412" stroke-width="2" stroke-linejoin="round"/>',
                    '<polygon points="32,17 43,27 39,44 25,44 21,27" fill="#FDE047"/>',
                    '<path d="M27 38 L32 23 L37 38 M28.5 34 H35.5" fill="none" stroke="#9A3412" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
                ].join('');
            }
            if (id === 'scroll-charm') {
                return [
                    '<g transform="rotate(-18 32 32)">',
                    '<rect x="23" y="13" width="18" height="38" rx="5" fill="#F5E6C8" stroke="#92400E" stroke-width="1.8"/>',
                    '<circle cx="32" cy="13" r="4" fill="#D97706" stroke="#78350F" stroke-width="1.4"/>',
                    '<circle cx="32" cy="51" r="4" fill="#D97706" stroke="#78350F" stroke-width="1.4"/>',
                    '<rect x="22" y="28" width="20" height="7" rx="2" fill="#0F766E"/>',
                    '</g>'
                ].join('');
            }
            if (id === 'event-camera') {
                return [
                    '<rect x="37" y="16" width="10" height="6" rx="2" fill="#CBD5E1" stroke="#334155" stroke-width="1.4"/>',
                    '<rect x="11" y="21" width="42" height="27" rx="6" fill="#1E293B" stroke="#0F172A" stroke-width="1.8"/>',
                    '<circle cx="32" cy="34.5" r="9.5" fill="#38BDF8" stroke="#E2E8F0" stroke-width="2.5"/>',
                    '<circle cx="29" cy="31.5" r="2.5" fill="#FFFFFF" opacity="0.75"/>',
                    '<circle cx="45" cy="27" r="2" fill="#F59E0B"/>'
                ].join('');
            }
            if (id === 'stage-mic') {
                return [
                    '<g transform="rotate(28 32 32)">',
                    '<rect x="28" y="28" width="8" height="24" rx="3.5" fill="#1F2937" stroke="#0F172A" stroke-width="1.6"/>',
                    '<rect x="27" y="25" width="10" height="4" rx="1.5" fill="#F59E0B"/>',
                    '<circle cx="32" cy="18" r="9" fill="#E2E8F0" stroke="#475569" stroke-width="1.8"/>',
                    '<line x1="24" y1="18" x2="40" y2="18" stroke="#64748B" stroke-width="1.8"/>',
                    '</g>'
                ].join('');
            }
            if (id === 'golden-torch') {
                return [
                    '<circle cx="32" cy="20" r="14" fill="#FEF08A" opacity="0.45"/>',
                    '<path d="M32 7 C38 14 41 19 37 26 C35 28 29 28 27 26 C23 19 26 14 32 7 Z" fill="#F97316" stroke="#EA580C" stroke-width="1.4"/>',
                    '<path d="M32 13 C35 17 36 21 32 25 C28 21 29 17 32 13 Z" fill="#FEF08A"/>',
                    '<polygon points="22,26 42,26 37,35 27,35" fill="#F59E0B" stroke="#92400E" stroke-width="1.6"/>',
                    '<rect x="28.5" y="35" width="7" height="20" rx="3" fill="#D97706" stroke="#92400E" stroke-width="1.6"/>'
                ].join('');
            }
            return renderAccessoryIconBody('lantern');
        }

        function renderBackGearIconBody(itemId) {
            const id = String(itemId || 'none').trim().toLowerCase();
            if (id === 'none') {
                return [
                    '<circle cx="32" cy="32" r="18" fill="#F0FDFA" stroke="#99F6E4" stroke-width="2" stroke-dasharray="5 4"/>',
                    '<path d="M25 32 H39" stroke="#0F766E" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>'
                ].join('');
            }
            if (id === 'trail-pack' || id === 'explorer-pack' || id === 'daypack-canvas') {
                const bodyColor = id === 'explorer-pack' ? '#1E3A5F' : (id === 'daypack-canvas' ? '#E7DCC8' : '#0F766E');
                const accent = id === 'daypack-canvas' ? '#0D9488' : '#F59E0B';
                const stroke = id === 'daypack-canvas' ? '#78716C' : '#0F172A';
                return [
                    `<rect x="18" y="13" width="28" height="7" rx="3.5" fill="${accent}" stroke="${stroke}" stroke-width="1.5"/>`,
                    `<rect x="16" y="18" width="32" height="34" rx="8" fill="${bodyColor}" stroke="${stroke}" stroke-width="1.8"/>`,
                    `<path d="M16 26 Q32 32 48 26 L48 20 Q32 17 16 20 Z" fill="${accent}" stroke="${stroke}" stroke-width="1.4"/>`,
                    `<rect x="22" y="34" width="20" height="12" rx="3.5" fill="${accent}" opacity="0.9" stroke="${stroke}" stroke-width="1.3"/>`,
                    id === 'explorer-pack' ? '<rect x="11" y="30" width="5" height="14" rx="2" fill="#1E3A5F" stroke="#0F172A" stroke-width="1.2"/><rect x="48" y="30" width="5" height="14" rx="2" fill="#1E3A5F" stroke="#0F172A" stroke-width="1.2"/>' : ''
                ].join('');
            }
            if (id === 'woven-scarf') {
                return [
                    '<path d="M14 24 Q32 15 50 24 Q50 34 32 34 Q14 34 14 24 Z" fill="#0284C7" stroke="#075985" stroke-width="1.8"/>',
                    '<rect x="35" y="29" width="11" height="23" rx="3" fill="#0284C7" stroke="#075985" stroke-width="1.8"/>',
                    '<rect x="35.5" y="42" width="10" height="4" fill="#FDE68A"/>'
                ].join('');
            }
            if (id === 'campfire-medallion') {
                return [
                    '<path d="M22 10 L32 28 L42 10" fill="none" stroke="#78350F" stroke-width="2.8" stroke-linecap="round"/>',
                    '<circle cx="32" cy="39" r="14" fill="#F59E0B" stroke="#92400E" stroke-width="2"/>',
                    '<path d="M32 30 C36 35 37 39 32 45 C27 39 28 35 32 30 Z" fill="#FEF08A"/>'
                ].join('');
            }
            if (id === 'steward-sash' || id === 'golden-sash') {
                const isGold = id === 'golden-sash';
                const sashFill = isGold ? '#F59E0B' : '#D97706';
                return [
                    `<path d="M16 14 L27 14 L48 50 L37 50 Z" fill="${sashFill}" stroke="#78350F" stroke-width="1.8" stroke-linejoin="round"/>`,
                    `<path d="M20 16 L43 48" stroke="#FEF08A" stroke-width="2" opacity="0.75"/>`,
                    '<polygon points="32,26 35,31 40,32 36,36 37,41 32,38 27,41 28,36 24,32 29,31" fill="#FEF08A" stroke="#92400E" stroke-width="1.2"/>'
                ].join('');
            }
            if (id === 'dawnbreak-cloak' || id === 'ceremonial-cape') {
                const fill = id === 'dawnbreak-cloak' ? '#312E81' : '#B91C1C';
                const dark = id === 'dawnbreak-cloak' ? '#1E1B4B' : '#7F1D1D';
                return [
                    `<path d="M18 16 L46 16 L54 52 Q32 57 10 52 Z" fill="${fill}" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round"/>`,
                    '<path d="M12 48 Q32 53 52 48" fill="none" stroke="#FDE047" stroke-width="3" stroke-linecap="round"/>',
                    '<circle cx="22" cy="18" r="3.5" fill="#F59E0B" stroke="#78350F" stroke-width="1.2"/>',
                    '<circle cx="42" cy="18" r="3.5" fill="#F59E0B" stroke="#78350F" stroke-width="1.2"/>',
                    '<path d="M25 18 Q32 22 39 18" fill="none" stroke="#FDE047" stroke-width="1.8"/>'
                ].join('');
            }
            if (id === 'ribbon-streamer') {
                return [
                    '<path d="M30 22 Q16 34 14 52 L22 50 Q25 36 32 26 Z" fill="#2DD4BF" stroke="#0F766E" stroke-width="1.5"/>',
                    '<path d="M34 22 Q48 34 50 52 L42 50 Q39 36 32 26 Z" fill="#F59E0B" stroke="#B45309" stroke-width="1.5"/>',
                    '<polygon points="32,14 38,20 32,26 26,20" fill="#F59E0B" stroke="#92400E" stroke-width="1.5"/>'
                ].join('');
            }
            return renderBackGearIconBody('trail-pack');
        }

        function renderAuraIconBody(itemId) {
            const id = String(itemId || 'none').trim().toLowerCase();
            if (id === 'none') {
                return [
                    '<circle cx="32" cy="32" r="18" fill="#F0FDFA" stroke="#99F6E4" stroke-width="2" stroke-dasharray="5 4"/>',
                    '<path d="M25 32 H39" stroke="#0F766E" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>'
                ].join('');
            }
            if (id === 'starlight-ring') {
                return [
                    '<circle cx="32" cy="32" r="22" fill="#E0F2FE" opacity="0.5"/>',
                    '<circle cx="32" cy="32" r="16" fill="none" stroke="#0EA5E9" stroke-width="3"/>',
                    '<circle cx="32" cy="32" r="10" fill="none" stroke="#FDE047" stroke-width="2" stroke-dasharray="4 3"/>',
                    '<polygon points="32,11 34,16 39,16 35,19 36,24 32,21 28,24 29,19 25,16 30,16" fill="#F59E0B"/>',
                    '<circle cx="48" cy="36" r="2.6" fill="#38BDF8"/><circle cx="16" cy="38" r="2.4" fill="#FDE047"/>'
                ].join('');
            }
            if (id === 'sunrise-halo') {
                return [
                    '<circle cx="32" cy="32" r="23" fill="#FEF3C7" opacity="0.65"/>',
                    '<circle cx="32" cy="32" r="18" fill="none" stroke="#EA580C" stroke-width="3.2"/>',
                    '<circle cx="32" cy="32" r="12" fill="none" stroke="#F59E0B" stroke-width="2.5"/>',
                    '<circle cx="32" cy="32" r="6" fill="#FDE047"/>',
                    '<path d="M32 7 V12 M32 52 V57 M7 32 H12 M52 32 H57" stroke="#F59E0B" stroke-width="2.4" stroke-linecap="round"/>'
                ].join('');
            }
            // soft-ember
            return [
                '<circle cx="32" cy="32" r="21" fill="#FFEDD5" opacity="0.6"/>',
                '<ellipse cx="32" cy="40" rx="18" ry="8" fill="none" stroke="#EA580C" stroke-width="3.2"/>',
                '<circle cx="22" cy="24" r="3" fill="#F97316"/>',
                '<circle cx="34" cy="17" r="3.5" fill="#F59E0B"/>',
                '<circle cx="44" cy="27" r="2.6" fill="#FDE047"/>'
            ].join('');
        }

        function renderRegaliaIconBody(itemId) {
            const id = String(itemId || '').trim().toLowerCase();
            if (id === 'role-fire-facilitator') {
                // Embroidered woven chest stole (sunrise gold + coastal teal)
                return [
                    '<path d="M18 12 Q32 18 46 12 L48 53 L39 50 L38 22 Q32 25 26 22 L25 50 L16 53 Z" fill="#F59E0B" stroke="#92400E" stroke-width="1.8" stroke-linejoin="round"/>',
                    '<rect x="19" y="27" width="5" height="17" rx="1.5" fill="#0D9488"/>',
                    '<rect x="40" y="27" width="5" height="17" rx="1.5" fill="#0D9488"/>',
                    '<circle cx="21.5" cy="46" r="2" fill="#FEF08A"/><circle cx="42.5" cy="46" r="2" fill="#FEF08A"/>'
                ].join('');
            }
            if (id === 'role-ministry-leader') {
                // Golden shoulder crest pauldron
                return [
                    '<path d="M14 38 C14 20 26 14 40 16 C48 17 52 24 50 36 C46 44 26 48 14 38 Z" fill="#F59E0B" stroke="#92400E" stroke-width="2"/>',
                    '<path d="M18 35 C20 24 28 19 39 20" fill="none" stroke="#FEF08A" stroke-width="2.5" stroke-linecap="round"/>',
                    '<polygon points="34,23 36.5,28 42,29 38,33 39,38 34,35 29,38 30,33 26,29 31.5,28" fill="#FEF08A" stroke="#92400E" stroke-width="1.2"/>'
                ].join('');
            }
            if (id === 'role-event-crew') {
                // Crossbody event crew lanyard + hip satchel
                return [
                    '<path d="M18 11 L44 37" stroke="#0D9488" stroke-width="4.5" stroke-linecap="round"/>',
                    '<path d="M18 11 L44 37" stroke="#99F6E4" stroke-width="1.4" stroke-dasharray="3 3"/>',
                    '<rect x="29" y="31" width="23" height="20" rx="5" fill="#1E3A5F" stroke="#0F172A" stroke-width="1.8"/>',
                    '<path d="M29 38 L52 38 L50 33 L31 33 Z" fill="#F59E0B"/>',
                    '<rect x="13" y="23" width="12" height="15" rx="2.5" fill="#FFFFFF" stroke="#0D9488" stroke-width="1.6"/>',
                    '<line x1="16" y1="29" x2="22" y2="29" stroke="#0D9488" stroke-width="1.8"/>'
                ].join('');
            }
            if (id === 'role-shepherd-steward') {
                // Warm bronze-gold lapel/chest medallion
                return [
                    '<polygon points="24,10 32,20 40,10 38,24 26,24" fill="#0F766E" stroke="#134E4A" stroke-width="1.4"/>',
                    '<circle cx="32" cy="38" r="15" fill="#D97706" stroke="#78350F" stroke-width="2"/>',
                    '<circle cx="32" cy="38" r="10.5" fill="#FDE68A" stroke="#B45309" stroke-width="1.4"/>',
                    '<path d="M32 31 L34.5 36 L40 36.8 L36 40.5 L37 46 L32 43.2 L27 46 L28 40.5 L24 36.8 L29.5 36 Z" fill="#D97706"/>'
                ].join('');
            }
            if (id === 'role-worship-strap') {
                // Woven diagonal music strap with note buckle
                return [
                    '<path d="M15 47 L46 14 L52 20 L21 53 Z" fill="#7C3AED" stroke="#4C1D95" stroke-width="1.8" stroke-linejoin="round"/>',
                    '<path d="M19 47 L46 19" stroke="#FDE047" stroke-width="2.2" stroke-dasharray="4 3"/>',
                    '<circle cx="33" cy="33" r="8" fill="#F59E0B" stroke="#78350F" stroke-width="1.5"/>',
                    '<path d="M32 36 V28 L37 27 V34" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>',
                    '<circle cx="30.5" cy="36" r="1.8" fill="#FFFFFF"/><circle cx="35.5" cy="34.5" r="1.8" fill="#FFFFFF"/>'
                ].join('');
            }
            if (id === 'role-torchlabs-pioneer') {
                // Iridescent teal-gold collar pin
                return [
                    '<polygon points="32,10 50,24 44,48 20,48 14,24" fill="#0D9488" stroke="#134E4A" stroke-width="2" stroke-linejoin="round"/>',
                    '<polygon points="32,16 44,26 40,43 24,43 20,26" fill="#2DD4BF"/>',
                    '<polygon points="32,20 37,31 32,40 27,31" fill="#FDE047" stroke="#D97706" stroke-width="1.3"/>'
                ].join('');
            }
            if (id === 'life-wrist-cuffs') {
                // Twin colorful beaded wrist cuffs
                return [
                    '<rect x="10" y="21" width="19" height="22" rx="6" fill="#0D9488" stroke="#134E4A" stroke-width="1.8"/>',
                    '<rect x="35" y="21" width="19" height="22" rx="6" fill="#EA580C" stroke="#9A3412" stroke-width="1.8"/>',
                    '<circle cx="15" cy="32" r="2.6" fill="#FDE047"/><circle cx="20" cy="32" r="2.6" fill="#FFFFFF"/><circle cx="25" cy="32" r="2.6" fill="#F59E0B"/>',
                    '<circle cx="40" cy="32" r="2.6" fill="#FEF08A"/><circle cx="45" cy="32" r="2.6" fill="#2DD4BF"/><circle cx="50" cy="32" r="2.6" fill="#FFFFFF"/>'
                ].join('');
            }
            if (id === 'life-waist-belt') {
                // Sculpted waist belt with central golden buckle/emblem
                return [
                    '<rect x="7" y="24" width="50" height="16" rx="5" fill="#7C4A22" stroke="#451A03" stroke-width="1.8"/>',
                    '<line x1="10" y1="28" x2="54" y2="28" stroke="#D97706" stroke-width="1.4" stroke-dasharray="4 3"/>',
                    '<rect x="23" y="20" width="18" height="24" rx="4.5" fill="#F59E0B" stroke="#78350F" stroke-width="2"/>',
                    '<polygon points="32,26 36,32 32,38 28,32" fill="#FEF08A"/>'
                ].join('');
            }
            if (id === 'life-shoulder-mantle') {
                // Layered steward shoulder mantle drape
                return [
                    '<path d="M10 38 C12 20 22 14 32 14 C42 14 52 20 54 38 Q42 46 32 42 Q22 46 10 38 Z" fill="#1E3A5F" stroke="#0F172A" stroke-width="1.8"/>',
                    '<path d="M14 36 Q32 43 50 36" fill="none" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>',
                    '<circle cx="32" cy="24" r="5" fill="#F59E0B" stroke="#78350F" stroke-width="1.5"/>',
                    '<circle cx="32" cy="24" r="2.2" fill="#FEF08A"/>'
                ].join('');
            }
            if (id === 'life-torchbearer-crest') {
                // Golden Torchbearer Crest (20+ gatherings)
                return [
                    '<circle cx="32" cy="32" r="23" fill="#FEF3C7" opacity="0.7"/>',
                    '<path d="M12 28 L22 20 L32 28 L42 20 L52 28 L46 46 L32 54 L18 46 Z" fill="#F59E0B" stroke="#9A3412" stroke-width="2" stroke-linejoin="round"/>',
                    '<path d="M32 14 C37 21 39 27 32 35 C25 27 27 21 32 14 Z" fill="#EA580C"/>',
                    '<path d="M32 20 C34.5 24 35.5 28 32 32 C28.5 28 29.5 24 32 20 Z" fill="#FEF08A"/>'
                ].join('');
            }
            return renderRegaliaIconBody('role-shepherd-steward');
        }

        function renderBadgeIconBody(itemId, opts = {}) {
            const tier = String(opts.tier || 'starter').trim().toLowerCase();
            const palette = tier === 'legend'
                ? { bg: '#EA580C', inner: '#FEF3C7', rim: '#9A3412', star: '#EA580C' }
                : tier === 'steward'
                    ? { bg: '#D97706', inner: '#FFFBEB', rim: '#92400E', star: '#D97706' }
                    : tier === 'gatherer'
                        ? { bg: '#0284C7', inner: '#F0F9FF', rim: '#075985', star: '#0284C7' }
                        : tier === 'digital_keepsake'
                            ? { bg: '#0D9488', inner: '#F0FDFA', rim: '#115E59', star: '#0D9488' }
                            : { bg: '#64748B', inner: '#F8FAFC', rim: '#334155', star: '#475569' };
            return [
                `<path d="M32 8 L52 16 V32 C52 44 43 52 32 56 C21 52 12 44 12 32 V16 Z" fill="${palette.bg}" stroke="${palette.rim}" stroke-width="2" stroke-linejoin="round"/>`,
                `<path d="M32 13 L47 19 V31 C47 40 40 47 32 50 C24 47 17 40 17 31 V19 Z" fill="${palette.inner}"/>`,
                `<polygon points="32,20 35.2,27.2 43,28 37.2,33.2 38.8,41 32,37 25.2,41 26.8,33.2 21,28 28.8,27.2" fill="${palette.star}"/>`
            ].join('');
        }

        function renderWardrobeItemIconSvg(category, itemId, opts = {}) {
            const cat = String(category || '').trim().toLowerCase();
            const id = String(itemId || '').trim().toLowerCase();
            const options = opts && typeof opts === 'object' ? opts : {};
            let body = '';

            if (cat === 'shop') {
                const resolvedSlot = options.slot || SHOP_ITEM_SLOT_MAP[id] || 'robeColor';
                return renderWardrobeItemIconSvg(resolvedSlot, id, { ...options, tier: options.tier || 'spark_shop', showTierRim: true });
            }
            if (cat === 'robecolor' || cat === 'robe' || cat === 'outfit') {
                body = renderRobeIconBody(id, options);
            } else if (cat === 'headwear' || cat === 'hat') {
                body = renderHeadwearIconBody(id);
            } else if (cat === 'hairstyle' || cat === 'hair') {
                body = renderHairIconBody(id, options);
            } else if (cat === 'haircolor') {
                body = renderHairColorIconBody(id, options);
            } else if (cat === 'skintone' || cat === 'skin') {
                body = renderSkinIconBody(id, options);
            } else if (cat === 'accessory' || cat === 'prop' || cat === 'gear') {
                body = renderAccessoryIconBody(id);
            } else if (cat === 'backgear' || cat === 'back') {
                body = renderBackGearIconBody(id);
            } else if (cat === 'aura') {
                body = renderAuraIconBody(id);
            } else if (cat === 'regalia' || cat === 'bodyregalia') {
                body = renderRegaliaIconBody(id);
            } else if (cat === 'badge' || cat === 'badges') {
                body = renderBadgeIconBody(id, options);
            } else {
                body = renderRobeIconBody(id, options);
            }

            return wrapIconSvg(body, options);
        }

        /**
         * Renders a charming front-facing chibi/storybook avatar bust portrait SVG (viewBox="0 0 80 80")
         * dynamically assembled from avatarConfig (skinTone, hairStyle, hairColor, robeColor, headwear, regaliaIds, accessory/prop).
         * Safe default explorer portrait when avatarConfig is missing or partial. Zero PII.
         */
        function renderAvatarPortraitSvg(avatarConfig, opts = {}) {
            const cfg = (avatarConfig && typeof avatarConfig === 'object' && !Array.isArray(avatarConfig))
                ? avatarConfig
                : {};
            const options = (opts && typeof opts === 'object') ? opts : {};
            const size = Number.isFinite(Number(options.size)) && Number(options.size) > 0
                ? Math.round(Number(options.size))
                : 48;
            const cls = options.className ? ` class="${escAttr(options.className)}"` : ' class="eh-avatar-portrait-svg"';

            const skinHex = resolveSkinHex(cfg.skinTone || cfg.skin_tone || 'tone-3');
            const skinShadow = shadeHex(skinHex, -14);
            const hairStyle = String(cfg.hairStyle || cfg.hair_style || 'short').trim().toLowerCase();
            const hairHex = resolveHairHex(cfg.hairColor || cfg.hair_color || 'espresso');
            const hairDark = shadeHex(hairHex, -18);
            const hairHi = shadeHex(hairHex, 20);
            const robeId = String(cfg.robeColor || cfg.robe_color || options.fallbackRobeColor || 'ocean-teal').trim().toLowerCase();
            const robeHex = resolveRobeHex(robeId, options.fallbackHex);
            const robeDark = shadeHex(robeHex, -18);
            const headwear = String(cfg.headwear || 'none').trim().toLowerCase();
            const regaliaRaw = Array.isArray(cfg.regaliaIds)
                ? cfg.regaliaIds
                : (Array.isArray(options.regaliaIds) ? options.regaliaIds : []);
            const regaliaSet = new Set(regaliaRaw.map((r) => String(r || '').trim().toLowerCase()));
            const propId = String(cfg.accessory || cfg.prop || 'none').trim().toLowerCase();

            const bgFill = safeHex(options.bgHex, '#E8F8F5');
            const backdrop = options.bare
                ? ''
                : `<circle cx="40" cy="40" r="38" fill="${bgFill}" stroke="#FFFFFF" stroke-width="2.5"/>`;

            // Back hair layer (behind head & shoulders)
            let backHairSvg = '';
            if (hairStyle === 'long') {
                backHairSvg = `<path d="M18 35 C18 14 62 14 62 35 L64 62 Q40 67 16 62 Z" fill="${hairHex}" stroke="${hairDark}" stroke-width="1.6"/>`;
            } else if (hairStyle === 'ponytail') {
                backHairSvg = `<path d="M56 34 Q70 35 67 56 Q61 58 57 48 Z" fill="${hairHex}" stroke="${hairDark}" stroke-width="1.5"/><circle cx="58" cy="35" r="3.6" fill="${robeHex}"/>`;
            } else if (hairStyle === 'curly') {
                backHairSvg = [
                    `<circle cx="20" cy="36" r="9" fill="${hairHex}" stroke="${hairDark}" stroke-width="1.3"/>`,
                    `<circle cx="60" cy="36" r="9" fill="${hairHex}" stroke="${hairDark}" stroke-width="1.3"/>`
                ].join('');
            }

            // Outfit torso / shoulders
            const shouldersSvg = [
                `<path d="M13 75 C15 58 24 53 40 53 C56 53 65 58 67 75 Z" fill="${robeHex}" stroke="${robeDark}" stroke-width="1.8"/>`,
                `<path d="M27 54 Q40 63 53 54" fill="none" stroke="#F5E6C8" stroke-width="3.2" stroke-linecap="round"/>`
            ].join('');

            // Body-worn Regalia accents on collar/shoulders
            const regaliaAccents = [];
            if (regaliaSet.has('life-shoulder-mantle')) {
                regaliaAccents.push('<path d="M15 67 C18 56 26 53 40 53 C54 53 62 56 65 67 Q52 63 40 64 Q28 63 15 67 Z" fill="#1E3A5F" stroke="#F59E0B" stroke-width="1.5"/>');
            }
            if (regaliaSet.has('role-fire-facilitator')) {
                regaliaAccents.push('<path d="M27 55 L32 56 L30 75 L24 75 Z" fill="#F59E0B" stroke="#0D9488" stroke-width="1"/><path d="M53 55 L48 56 L50 75 L56 75 Z" fill="#F59E0B" stroke="#0D9488" stroke-width="1"/>');
            }
            if (regaliaSet.has('role-ministry-leader')) {
                regaliaAccents.push('<ellipse cx="56" cy="59" rx="6.5" ry="4" fill="#F59E0B" stroke="#92400E" stroke-width="1.2"/>');
            }
            if (regaliaSet.has('role-worship-strap')) {
                regaliaAccents.push('<path d="M23 57 L52 74" stroke="#7C3AED" stroke-width="4" stroke-linecap="round"/>');
            }
            if (regaliaSet.has('role-event-crew')) {
                regaliaAccents.push('<path d="M31 55 L40 67 L49 55" fill="none" stroke="#0D9488" stroke-width="2.4"/>');
            }
            if (regaliaSet.has('role-shepherd-steward')) {
                regaliaAccents.push('<circle cx="33" cy="65" r="4" fill="#D97706" stroke="#FEF08A" stroke-width="1.2"/>');
            }
            if (regaliaSet.has('role-torchlabs-pioneer')) {
                regaliaAccents.push('<polygon points="48,60 51,63 48,67 45,63" fill="#2DD4BF" stroke="#F59E0B" stroke-width="1"/>');
            }
            if (regaliaSet.has('life-torchbearer-crest')) {
                regaliaAccents.push('<polygon points="40,58 44,64 40,70 36,64" fill="#FDE047" stroke="#EA580C" stroke-width="1.3"/>');
            }

            // Neck + rounded friendly head
            const headSvg = [
                `<rect x="35" y="47" width="10" height="9" rx="4" fill="${skinShadow}"/>`,
                `<circle cx="40" cy="36" r="17.5" fill="${skinHex}" stroke="${skinShadow}" stroke-width="1.4"/>`,
                // Subtle ears
                `<circle cx="22.5" cy="37" r="3" fill="${skinHex}" stroke="${skinShadow}" stroke-width="1"/>`,
                `<circle cx="57.5" cy="37" r="3" fill="${skinHex}" stroke="${skinShadow}" stroke-width="1"/>`,
                // Expressive eyes + white specular catchlights
                '<circle cx="33" cy="36.5" r="2.7" fill="#1E1B18"/>',
                '<circle cx="32.2" cy="35.5" r="1" fill="#FFFFFF"/>',
                '<circle cx="47" cy="36.5" r="2.7" fill="#1E1B18"/>',
                '<circle cx="46.2" cy="35.5" r="1" fill="#FFFFFF"/>',
                // Soft rosy cheeks
                '<ellipse cx="28" cy="41.5" rx="3.3" ry="1.9" fill="#FB7185" opacity="0.34"/>',
                '<ellipse cx="52" cy="41.5" rx="3.3" ry="1.9" fill="#FB7185" opacity="0.34"/>',
                // Warm joyful smile
                '<path d="M35 43.5 Q40 48.2 45 43.5" fill="none" stroke="#5C3820" stroke-width="2" stroke-linecap="round"/>'
            ].join('');

            // Front hair fringe
            let frontHairSvg = '';
            if (hairStyle === 'curly') {
                frontHairSvg = [
                    `<circle cx="26" cy="24" r="7.5" fill="${hairHex}"/>`,
                    `<circle cx="35" cy="20" r="8" fill="${hairHex}"/>`,
                    `<circle cx="45" cy="20" r="8" fill="${hairHex}"/>`,
                    `<circle cx="54" cy="24" r="7.5" fill="${hairHex}"/>`,
                    `<circle cx="36" cy="18" r="3" fill="${hairHi}" opacity="0.4"/>`
                ].join('');
            } else if (hairStyle === 'cap') {
                frontHairSvg = [
                    `<path d="M21 31 C22 16 58 16 59 31 Z" fill="${robeHex}" stroke="${robeDark}" stroke-width="1.5"/>`,
                    `<path d="M21 30 Q42 26 62 32 Q50 35 28 33 Z" fill="${robeDark}"/>`
                ].join('');
            } else if (hairStyle === 'headband') {
                frontHairSvg = [
                    `<path d="M22 33 C22 15 58 15 58 33 Q40 24 22 33 Z" fill="${hairHex}" stroke="${hairDark}" stroke-width="1.3"/>`,
                    `<path d="M22 27 Q40 21 58 27" fill="none" stroke="${robeHex}" stroke-width="4" stroke-linecap="round"/>`
                ].join('');
            } else {
                // short, long, ponytail front bangs
                frontHairSvg = [
                    `<path d="M22 33 C22 15 58 15 58 33 L55 29 Q40 22 25 29 Z" fill="${hairHex}" stroke="${hairDark}" stroke-width="1.3"/>`,
                    `<path d="M29 24 Q35 29 43 24" fill="${hairHex}"/>`,
                    `<path d="M31 19 Q40 16.5 49 19" fill="none" stroke="${hairHi}" stroke-width="1.8" stroke-linecap="round" opacity="0.45"/>`
                ].join('');
            }

            // Headwear perched cleanly on top
            let headwearSvg = '';
            if (headwear === 'straw-sunhat') {
                headwearSvg = [
                    '<ellipse cx="40" cy="23" rx="26" ry="5.5" fill="#EAB308" stroke="#A16207" stroke-width="1.4"/>',
                    '<path d="M25 21 C26 11 32 9 40 9 C48 9 54 11 55 21 Z" fill="#FACC15" stroke="#A16207" stroke-width="1.4"/>',
                    '<path d="M25.5 19 Q40 23 54.5 19 L55 22 Q40 26 25 22 Z" fill="#0D9488"/>'
                ].join('');
            } else if (headwear === 'bucket-hat') {
                headwearSvg = [
                    '<path d="M18 25 Q40 31 62 25 L55 18 L25 18 Z" fill="#0284C7" stroke="#075985" stroke-width="1.4"/>',
                    '<path d="M25 19 L28 10 Q40 7 52 10 L55 19 Z" fill="#0EA5E9" stroke="#075985" stroke-width="1.4"/>',
                    '<path d="M25.5 17 Q40 20 54.5 17 L55 20 Q40 23 25 20 Z" fill="#FAF8F5"/>'
                ].join('');
            } else if (headwear === 'harbor-beanie') {
                headwearSvg = [
                    '<circle cx="40" cy="8" r="4.2" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.2"/>',
                    '<path d="M22 26 C22 12 30 9 40 9 C50 9 58 12 58 26 Z" fill="#0284C7" stroke="#075985" stroke-width="1.4"/>',
                    '<rect x="20" y="22" width="40" height="7" rx="3.5" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/>'
                ].join('');
            } else if (headwear === 'sunrise-cap') {
                headwearSvg = [
                    '<path d="M22 26 C22 12 30 10 40 10 C50 10 57 12 57 26 Z" fill="#EA580C" stroke="#9A3412" stroke-width="1.4"/>',
                    '<path d="M22 24 Q42 21 63 27 Q52 31 30 28 Z" fill="#C2410C" stroke="#9A3412" stroke-width="1.3"/>',
                    '<polygon points="40,14 42.5,18 40,22 37.5,18" fill="#FDE047"/>'
                ].join('');
            } else if (headwear === 'sailcloth-bandana') {
                headwearSvg = '<path d="M22 26 Q40 20 58 26 L57 31 Q40 26 23 31 Z" fill="#0F766E" stroke="#134E4A" stroke-width="1.3"/><circle cx="57" cy="28" r="3" fill="#CCFBF1"/>';
            } else if (headwear === 'sport-headband') {
                headwearSvg = '<rect x="21" y="23" width="38" height="6.5" rx="3.2" fill="#0D9488" stroke="#115E59" stroke-width="1.2"/><rect x="35" y="24" width="10" height="4.5" rx="1.5" fill="#FFFFFF"/>';
            } else if (headwear === 'spark-visor') {
                headwearSvg = '<path d="M22 29 Q40 25 58 29 L56 37 Q40 40 24 37 Z" fill="#F59E0B" opacity="0.88" stroke="#1E293B" stroke-width="1.5"/>';
            }

            // Tiny prop accent in lower-right if notable
            let propPeekSvg = '';
            if (propId === 'golden-torch') {
                propPeekSvg = '<path d="M64 53 C67 57 67 60 64 63 C61 60 61 57 64 53 Z" fill="#F97316"/><rect x="62.5" y="63" width="3" height="8" rx="1" fill="#D97706"/>';
            } else if (propId === 'lantern') {
                propPeekSvg = '<rect x="60" y="58" width="8" height="10" rx="2" fill="#FDE047" stroke="#44403C" stroke-width="1.4"/>';
            }

            portraitClipSeq = (portraitClipSeq + 1) % 1000000;
            const clipId = `eh-ap-clip-${portraitClipSeq}`;
            return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="${size}" height="${size}"${cls} aria-hidden="true" focusable="false"><defs><clipPath id="${clipId}"><circle cx="40" cy="40" r="37"/></clipPath></defs>${backdrop}<g clip-path="url(#${clipId})">${backHairSvg}${shouldersSvg}${regaliaAccents.join('')}${headSvg}${frontHairSvg}${headwearSvg}${propPeekSvg}</g></svg>`;
        }

        return Object.freeze({
            WARDROBE_ICON_VERSION,
            ROBE_HEX,
            HAIR_HEX,
            SKIN_HEX,
            renderWardrobeItemIconSvg,
            renderAvatarPortraitSvg
        });
    }
);
