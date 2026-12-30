'use strict';

/**
 * FOG Portal v227 — TorchLabs Sandboxed .glb (Binary glTF 2.0) Budget Validator
 * lib/koinonia-glb-validator.js
 *
 * Pure Node.js binary glTF 2.0 parser & mobile budget enforcer (ZERO npm packages,
 * ZERO external network calls). Protects Koinonia 60 FPS mobile WebGL by rejecting:
 * - Non-GLB / malformed headers (magic !== 0x46546C67 or version !== 2)
 * - Oversized payloads (> 350 KB / 358,400 bytes)
 * - Excessive geometry (> 8,000 triangles), materials (> 6), meshes (> 32), nodes (> 64)
 * - Oversized embedded textures (> 512px width or height)
 * - External URIs (allowExternalUris: false), missing image bufferViews, or embedded scripts
 */

const fs = require('node:fs');
const path = require('node:path');

const GLB_MAGIC = 0x46546C67; // 'glTF' little-endian
const GLB_VERSION_SUPPORTED = 2;
const GLB_CHUNK_TYPE_JSON = 0x4E4F534A; // 'JSON'
const GLB_CHUNK_TYPE_BIN = 0x004E4942;  // 'BIN\0'

const TORCHLABS_GLB_BUDGETS = Object.freeze({
    maxFileBytes: 358400, // 350 KB
    maxTriangles: 8000,
    maxMaterials: 6,
    maxTextureDimension: 512,
    maxMeshes: 32,
    maxNodes: 64,
    allowedExtensions: Object.freeze(['.glb']),
    allowExternalUris: false
});

const UNSUPPORTED_REQUIRED_EXTENSIONS = new Set([
    'KHR_draco_mesh_compression',
    'EXT_meshopt_compression',
    'KHR_texture_basisu'
]);

const ALLOWED_SAFE_DATA_URI_PREFIXES = [
    'data:image/png;base64,',
    'data:image/jpeg;base64,',
    'data:image/jpg;base64,',
    'data:application/octet-stream;base64,',
    'data:application/gltf-buffer;base64,'
];

function toBuffer(input) {
    if (Buffer.isBuffer(input)) return input;
    if (input instanceof ArrayBuffer) return Buffer.from(input);
    if (ArrayBuffer.isView(input)) return Buffer.from(input.buffer, input.byteOffset, input.byteLength);
    return null;
}

function readPngDimensions(buf) {
    if (!buf || buf.length < 24) return null;
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    if (
        buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4E || buf[3] !== 0x47 ||
        buf[4] !== 0x0D || buf[5] !== 0x0A || buf[6] !== 0x1A || buf[7] !== 0x0A
    ) {
        return null;
    }
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return { format: 'png', width, height };
}

function readJpegDimensions(buf) {
    if (!buf || buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) return null;
    let offset = 2;
    while (offset + 9 < buf.length) {
        if (buf[offset] !== 0xFF) {
            offset += 1;
            continue;
        }
        const marker = buf[offset + 1];
        offset += 2;
        if (marker === 0xD9 || marker === 0xDA) break;
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) continue;
        if (offset + 2 > buf.length) break;
        const segLen = buf.readUInt16BE(offset);
        if (segLen < 2 || offset + segLen > buf.length) break;
        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        const isSof = (
            (marker >= 0xC0 && marker <= 0xC3) ||
            (marker >= 0xC5 && marker <= 0xC7) ||
            (marker >= 0xC9 && marker <= 0xCB) ||
            (marker >= 0xCD && marker <= 0xCF)
        );
        if (isSof && segLen >= 7) {
            const height = buf.readUInt16BE(offset + 3);
            const width = buf.readUInt16BE(offset + 5);
            return { format: 'jpeg', width, height };
        }
        offset += segLen;
    }
    return null;
}

function inspectImageDimensions(buf) {
    return readPngDimensions(buf) || readJpegDimensions(buf);
}

function resolveBudgets(opts = {}) {
    const custom = (opts && opts.budgets && typeof opts.budgets === 'object') ? opts.budgets : {};
    return {
        maxFileBytes: Number.isFinite(Number(opts.maxFileBytes))
            ? Number(opts.maxFileBytes)
            : (Number.isFinite(Number(custom.maxFileBytes)) ? Number(custom.maxFileBytes) : TORCHLABS_GLB_BUDGETS.maxFileBytes),
        maxTriangles: Number.isFinite(Number(opts.maxTriangles))
            ? Number(opts.maxTriangles)
            : (Number.isFinite(Number(custom.maxTriangles)) ? Number(custom.maxTriangles) : TORCHLABS_GLB_BUDGETS.maxTriangles),
        maxMaterials: Number.isFinite(Number(opts.maxMaterials))
            ? Number(opts.maxMaterials)
            : (Number.isFinite(Number(custom.maxMaterials)) ? Number(custom.maxMaterials) : TORCHLABS_GLB_BUDGETS.maxMaterials),
        maxTextureDimension: Number.isFinite(Number(opts.maxTextureDimension))
            ? Number(opts.maxTextureDimension)
            : (Number.isFinite(Number(custom.maxTextureDimension)) ? Number(custom.maxTextureDimension) : TORCHLABS_GLB_BUDGETS.maxTextureDimension),
        maxMeshes: Number.isFinite(Number(opts.maxMeshes))
            ? Number(opts.maxMeshes)
            : (Number.isFinite(Number(custom.maxMeshes)) ? Number(custom.maxMeshes) : TORCHLABS_GLB_BUDGETS.maxMeshes),
        maxNodes: Number.isFinite(Number(opts.maxNodes))
            ? Number(opts.maxNodes)
            : (Number.isFinite(Number(custom.maxNodes)) ? Number(custom.maxNodes) : TORCHLABS_GLB_BUDGETS.maxNodes),
        allowedExtensions: Array.isArray(custom.allowedExtensions) && custom.allowedExtensions.length > 0
            ? custom.allowedExtensions.map((e) => String(e).toLowerCase())
            : ['.glb'],
        allowExternalUris: opts.allowExternalUris !== undefined
            ? Boolean(opts.allowExternalUris)
            : (custom.allowExternalUris !== undefined ? Boolean(custom.allowExternalUris) : false)
    };
}

function validateGlbBuffer(rawInput, opts = {}) {
    const budgets = resolveBudgets(opts);
    const errors = [];
    const warnings = [];
    const stats = {
        fileBytes: 0,
        triangleCount: 0,
        materialCount: 0,
        meshCount: 0,
        nodeCount: 0,
        textureCount: 0,
        maxTextureDimensionFound: 0,
        version: null
    };

    const buf = toBuffer(rawInput);
    if (!buf) {
        errors.push('Input is not a valid binary Buffer or ArrayBuffer.');
        return { ok: false, errors, warnings, stats };
    }

    stats.fileBytes = buf.length;

    if (opts.fileName) {
        const ext = path.extname(String(opts.fileName)).toLowerCase();
        if (!budgets.allowedExtensions.includes(ext)) {
            errors.push(`Disallowed file extension "${ext || '(none)'}" — only ${budgets.allowedExtensions.join(', ')} files are allowed.`);
        }
    }

    if (buf.length < 12) {
        errors.push(`File too small (${buf.length} bytes) to contain a valid 12-byte GLB header.`);
        return { ok: false, errors, warnings, stats };
    }

    if (buf.length > budgets.maxFileBytes) {
        const kb = (buf.length / 1024).toFixed(1);
        const maxKb = (budgets.maxFileBytes / 1024).toFixed(0);
        errors.push(`File size ${kb} KB (${buf.length} bytes) exceeds mobile budget of ${maxKb} KB (${budgets.maxFileBytes} bytes).`);
    }

    const magic = buf.readUInt32LE(0);
    const version = buf.readUInt32LE(4);
    const declaredLength = buf.readUInt32LE(8);
    stats.version = version;

    if (magic !== GLB_MAGIC) {
        errors.push(`Invalid GLB magic header 0x${magic.toString(16).toUpperCase()} (expected 0x46546C67 "glTF").`);
        return { ok: false, errors, warnings, stats };
    }
    if (version !== GLB_VERSION_SUPPORTED) {
        errors.push(`Unsupported glTF binary version ${version} (only glTF 2.0 is supported).`);
        return { ok: false, errors, warnings, stats };
    }
    if (declaredLength > buf.length || declaredLength < 20) {
        errors.push(`GLB header length (${declaredLength} bytes) is invalid or truncated for buffer size ${buf.length} bytes.`);
        return { ok: false, errors, warnings, stats };
    }
    if (declaredLength < buf.length) {
        warnings.push(`GLB buffer has ${buf.length - declaredLength} trailing byte(s) past declared header length.`);
    }

    // Parse GLB chunks
    let offset = 12;
    let jsonChunkBuf = null;
    let binChunkBuf = null;
    let chunkIndex = 0;

    while (offset < declaredLength) {
        if (offset + 8 > declaredLength) {
            errors.push(`Truncated GLB chunk header at byte offset ${offset}.`);
            return { ok: false, errors, warnings, stats };
        }
        const chunkLen = buf.readUInt32LE(offset);
        const chunkType = buf.readUInt32LE(offset + 4);
        offset += 8;

        if (offset + chunkLen > declaredLength) {
            errors.push(`GLB chunk #${chunkIndex} length (${chunkLen} bytes) overflows declared file length.`);
            return { ok: false, errors, warnings, stats };
        }

        const slice = buf.subarray(offset, offset + chunkLen);
        if (chunkIndex === 0) {
            if (chunkType !== GLB_CHUNK_TYPE_JSON) {
                errors.push('First GLB chunk must be a JSON chunk (0x4E4F534A).');
                return { ok: false, errors, warnings, stats };
            }
            jsonChunkBuf = slice;
        } else if (chunkType === GLB_CHUNK_TYPE_BIN) {
            if (binChunkBuf) {
                errors.push('Multiple BIN chunks found in GLB; only one BIN chunk is allowed.');
            } else {
                binChunkBuf = slice;
            }
        } else {
            warnings.push(`Ignored non-standard GLB chunk type 0x${chunkType.toString(16).toUpperCase()}.`);
        }

        offset += chunkLen;
        chunkIndex += 1;
    }

    if (!jsonChunkBuf) {
        errors.push('Missing required glTF JSON chunk.');
        return { ok: false, errors, warnings, stats };
    }

    const rawJsonText = jsonChunkBuf.toString('utf8').replace(/\0+$/g, '').trim();
    if (/<script\b|javascript:/i.test(rawJsonText)) {
        errors.push('Disallowed script payload detected inside glTF JSON metadata.');
    }

    let gltf;
    try {
        gltf = JSON.parse(rawJsonText);
    } catch (err) {
        errors.push(`Malformed glTF JSON chunk: ${err.message}`);
        return { ok: false, errors, warnings, stats };
    }

    if (!gltf || typeof gltf !== 'object' || Array.isArray(gltf)) {
        errors.push('glTF JSON root must be an object.');
        return { ok: false, errors, warnings, stats };
    }

    const assetVersion = gltf.asset && typeof gltf.asset.version === 'string' ? gltf.asset.version : '';
    if (!assetVersion.startsWith('2.')) {
        errors.push(`glTF asset.version must be 2.x (found "${assetVersion || 'missing'}").`);
    }

    // Check required / used extensions
    const extensionsRequired = Array.isArray(gltf.extensionsRequired) ? gltf.extensionsRequired : [];
    const extensionsUsed = Array.isArray(gltf.extensionsUsed) ? gltf.extensionsUsed : [];
    for (const extName of extensionsRequired) {
        if (UNSUPPORTED_REQUIRED_EXTENSIONS.has(extName)) {
            errors.push(`Unsupported required glTF extension "${extName}" (export uncompressed standard glTF 2.0 .glb).`);
        }
    }
    for (const extName of extensionsUsed) {
        if (extName === 'KHR_lights_punctual') {
            warnings.push('Model includes KHR_lights_punctual lights; disable Punctual Lights in Blender export so Koinonia island lighting stays consistent.');
        }
    }

    // Validate buffers (no external URIs!)
    const buffers = Array.isArray(gltf.buffers) ? gltf.buffers : [];
    const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
    const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
    const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
    const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
    const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
    const images = Array.isArray(gltf.images) ? gltf.images : [];
    const textures = Array.isArray(gltf.textures) ? gltf.textures : [];

    for (let i = 0; i < buffers.length; i += 1) {
        const b = buffers[i] || {};
        if (typeof b.uri === 'string' && b.uri.trim().length > 0) {
            const uriLower = b.uri.trim().toLowerCase();
            if (!budgets.allowExternalUris && !uriLower.startsWith('data:')) {
                errors.push(`Buffer #${i} uses disallowed external URI "${b.uri.slice(0, 80)}". Export self-contained binary .glb only.`);
            } else if (uriLower.startsWith('data:') && !ALLOWED_SAFE_DATA_URI_PREFIXES.some((p) => uriLower.startsWith(p))) {
                errors.push(`Buffer #${i} uses disallowed data URI MIME type.`);
            }
        } else {
            // Standard GLB binary chunk reference
            const reqBytes = Number(b.byteLength) || 0;
            if (reqBytes > 0 && (!binChunkBuf || reqBytes > binChunkBuf.length)) {
                errors.push(`Buffer #${i} declares ${reqBytes} bytes but BIN chunk has ${binChunkBuf ? binChunkBuf.length : 0} bytes.`);
            }
        }
    }

    // Validate bufferViews bounds against BIN chunk when buffer 0 has no URI
    for (let i = 0; i < bufferViews.length; i += 1) {
        const bv = bufferViews[i] || {};
        const bIdx = Number(bv.buffer);
        const byteOffset = Number(bv.byteOffset) || 0;
        const byteLength = Number(bv.byteLength) || 0;
        if (!Number.isInteger(bIdx) || bIdx < 0 || bIdx >= buffers.length) {
            errors.push(`bufferView #${i} references invalid buffer index ${bv.buffer}.`);
            continue;
        }
        const targetBuf = buffers[bIdx];
        if (!targetBuf.uri && binChunkBuf) {
            if (byteOffset < 0 || byteLength < 0 || byteOffset + byteLength > binChunkBuf.length) {
                errors.push(`bufferView #${i} range [${byteOffset}..${byteOffset + byteLength}] exceeds BIN chunk size (${binChunkBuf.length} bytes).`);
            }
        }
    }

    // Validate images (no external URIs, must have bufferView or safe data: URI, check <= 512px)
    for (let i = 0; i < images.length; i += 1) {
        const img = images[i] || {};
        let imgBytes = null;
        if (typeof img.uri === 'string' && img.uri.trim().length > 0) {
            const uriStr = img.uri.trim();
            const uriLower = uriStr.toLowerCase();
            if (!budgets.allowExternalUris && !uriLower.startsWith('data:')) {
                errors.push(`Image #${i} uses disallowed external URI "${uriStr.slice(0, 80)}". All textures must be embedded inside .glb.`);
                continue;
            }
            if (uriLower.startsWith('data:')) {
                if (!ALLOWED_SAFE_DATA_URI_PREFIXES.some((p) => uriLower.startsWith(p))) {
                    errors.push(`Image #${i} uses disallowed data URI MIME type (only embedded PNG/JPEG allowed).`);
                    continue;
                }
                const commaIdx = uriStr.indexOf(',');
                if (commaIdx > 0) {
                    imgBytes = Buffer.from(uriStr.slice(commaIdx + 1), 'base64');
                }
            }
        } else if (Number.isInteger(img.bufferView) && img.bufferView >= 0 && img.bufferView < bufferViews.length) {
            const bv = bufferViews[img.bufferView];
            if (binChunkBuf) {
                const start = Number(bv.byteOffset) || 0;
                const end = start + (Number(bv.byteLength) || 0);
                if (start >= 0 && end <= binChunkBuf.length) {
                    imgBytes = binChunkBuf.subarray(start, end);
                }
            }
        } else {
            errors.push(`Image #${i} is missing a valid embedded bufferView.`);
            continue;
        }

        if (imgBytes) {
            const dims = inspectImageDimensions(imgBytes);
            if (dims) {
                const maxDim = Math.max(dims.width, dims.height);
                if (maxDim > stats.maxTextureDimensionFound) {
                    stats.maxTextureDimensionFound = maxDim;
                }
                if (dims.width > budgets.maxTextureDimension || dims.height > budgets.maxTextureDimension) {
                    errors.push(`Image #${i} resolution ${dims.width}x${dims.height}px exceeds mobile texture budget of ${budgets.maxTextureDimension}x${budgets.maxTextureDimension}px.`);
                }
            }
        }
    }

    // Count meshes, nodes, materials, textures & triangles
    stats.meshCount = meshes.length;
    stats.nodeCount = nodes.length;
    stats.materialCount = materials.length;
    stats.textureCount = Math.max(textures.length, images.length);

    if (stats.meshCount === 0) {
        errors.push('Model contains 0 meshes.');
    }
    if (stats.meshCount > budgets.maxMeshes) {
        errors.push(`Mesh count (${stats.meshCount}) exceeds budget of ${budgets.maxMeshes} meshes.`);
    }
    if (stats.nodeCount > budgets.maxNodes) {
        errors.push(`Node count (${stats.nodeCount}) exceeds budget of ${budgets.maxNodes} nodes.`);
    }
    if (stats.materialCount > budgets.maxMaterials) {
        errors.push(`Material count (${stats.materialCount}) exceeds mobile budget of ${budgets.maxMaterials} materials.`);
    }

    let totalTriangles = 0;
    for (let m = 0; m < meshes.length; m += 1) {
        const mesh = meshes[m] || {};
        const primitives = Array.isArray(mesh.primitives) ? mesh.primitives : [];
        for (let p = 0; p < primitives.length; p += 1) {
            const prim = primitives[p] || {};
            const mode = prim.mode !== undefined ? Number(prim.mode) : 4; // 4 = TRIANGLES
            const attrs = prim.attributes && typeof prim.attributes === 'object' ? prim.attributes : {};
            let elemCount = 0;

            if (prim.indices !== undefined && prim.indices !== null) {
                const acc = accessors[prim.indices];
                if (!acc || !Number.isFinite(Number(acc.count))) {
                    errors.push(`Mesh #${m} primitive #${p} references invalid indices accessor ${prim.indices}.`);
                    continue;
                }
                elemCount = Number(acc.count);
            } else if (attrs.POSITION !== undefined) {
                const acc = accessors[attrs.POSITION];
                if (!acc || !Number.isFinite(Number(acc.count))) {
                    errors.push(`Mesh #${m} primitive #${p} references invalid POSITION accessor ${attrs.POSITION}.`);
                    continue;
                }
                elemCount = Number(acc.count);
            } else {
                errors.push(`Mesh #${m} primitive #${p} has no POSITION attribute.`);
                continue;
            }

            if (mode === 4) {
                totalTriangles += Math.floor(elemCount / 3);
            } else if (mode === 5 || mode === 6) {
                totalTriangles += Math.max(0, elemCount - 2);
            }
        }
    }

    stats.triangleCount = totalTriangles;
    if (totalTriangles <= 0) {
        errors.push('Model contains 0 renderable triangles.');
    } else if (totalTriangles > budgets.maxTriangles) {
        errors.push(`Triangle count (${totalTriangles.toLocaleString('en-US')}) exceeds mobile budget of ${budgets.maxTriangles.toLocaleString('en-US')} triangles.`);
    }

    if (Array.isArray(gltf.cameras) && gltf.cameras.length > 0) {
        warnings.push(`Model includes ${gltf.cameras.length} camera(s); uncheck Cameras in Blender glTF export.`);
    }

    return {
        ok: errors.length === 0,
        errors,
        warnings,
        stats
    };
}

function validateGlbFile(filePath, opts = {}) {
    const resolved = path.resolve(String(filePath || ''));
    const fileName = path.basename(resolved);
    if (!fs.existsSync(resolved)) {
        return {
            ok: false,
            errors: [`File not found: ${fileName}`],
            warnings: [],
            stats: {
                fileBytes: 0,
                triangleCount: 0,
                materialCount: 0,
                meshCount: 0,
                nodeCount: 0,
                textureCount: 0,
                maxTextureDimensionFound: 0,
                version: null
            }
        };
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
        return {
            ok: false,
            errors: [`Target path is not a regular file: ${fileName}`],
            warnings: [],
            stats: {
                fileBytes: 0,
                triangleCount: 0,
                materialCount: 0,
                meshCount: 0,
                nodeCount: 0,
                textureCount: 0,
                maxTextureDimensionFound: 0,
                version: null
            }
        };
    }
    const buf = fs.readFileSync(resolved);
    return validateGlbBuffer(buf, { ...opts, fileName });
}

function readTorchLabsManifest(manifestPath) {
    const fallback = {
        schemaVersion: 1,
        release: 'v227',
        budgets: { ...TORCHLABS_GLB_BUDGETS, allowedExtensions: [...TORCHLABS_GLB_BUDGETS.allowedExtensions] },
        slots: []
    };
    if (!manifestPath || !fs.existsSync(manifestPath)) return fallback;
    try {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (!parsed || typeof parsed !== 'object') return fallback;
        return {
            schemaVersion: Number(parsed.schemaVersion) || 1,
            release: String(parsed.release || 'v227'),
            budgets: resolveBudgets({ budgets: parsed.budgets }),
            slots: Array.isArray(parsed.slots) ? parsed.slots : []
        };
    } catch (_err) {
        return fallback;
    }
}

function scanTorchLabsAssetsDirectory({
    modelsDir = path.resolve(__dirname, '..', 'public', 'models', 'torchlabs'),
    manifestPath = null
} = {}) {
    const resolvedDir = path.resolve(modelsDir);
    const resolvedManifest = manifestPath ? path.resolve(manifestPath) : path.join(resolvedDir, 'manifest.json');
    const manifest = readTorchLabsManifest(resolvedManifest);

    const files = [];
    if (fs.existsSync(resolvedDir)) {
        const entries = fs.readdirSync(resolvedDir, { withFileTypes: true })
            .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.glb'))
            .sort((a, b) => a.name.localeCompare(b.name));

        for (const entry of entries) {
            const fullPath = path.join(resolvedDir, entry.name);
            const result = validateGlbFile(fullPath, { budgets: manifest.budgets });
            files.push({
                fileName: entry.name,
                url: `/models/torchlabs/${encodeURIComponent(entry.name)}`,
                ok: result.ok,
                errors: result.errors,
                warnings: result.warnings,
                stats: result.stats
            });
        }
    }

    const fileByName = new Map(files.map((f) => [f.fileName, f]));
    const slots = manifest.slots.map((slot) => {
        const safeFile = typeof slot.file === 'string' && slot.file.trim()
            ? path.basename(slot.file.trim())
            : null;
        const matched = safeFile ? fileByName.get(safeFile) || null : null;
        const activeGlb = Boolean(slot.enabled && safeFile && matched && matched.ok);
        return {
            slug: String(slot.slug || ''),
            label: String(slot.label || slot.slug || 'Landmark'),
            districtSlug: slot.districtSlug ? String(slot.districtSlug) : null,
            targetScale: Number.isFinite(Number(slot.targetScale)) ? Number(slot.targetScale) : 1.0,
            maxTriangles: Number.isFinite(Number(slot.maxTriangles)) ? Number(slot.maxTriangles) : manifest.budgets.maxTriangles,
            enabled: Boolean(slot.enabled),
            file: safeFile,
            status: activeGlb ? 'active_glb' : 'procedural_storybook',
            statusLabel: activeGlb ? 'Active .glb' : 'Procedural Storybook',
            validationOk: matched ? matched.ok : null
        };
    });

    return {
        ok: true,
        budgets: manifest.budgets,
        slots,
        files
    };
}

/**
 * Generates a compact (< 4 KB), 100% spec-compliant glTF 2.0 binary (.glb)
 * sample lantern marker mesh (octahedral glowing lantern + stone pedestal, 16 triangles)
 * for automated testing and contributor CLI validation.
 */
function buildSampleLanternGlbBuffer() {
    // 10 vertices: 6 for upper lantern crystal (octahedron) + 4 for base pyramid pedestal
    const positions = new Float32Array([
        // Upper lantern octahedron (y = 0.45 .. 1.35)
         0.0,  1.35,  0.0,   // 0 top tip
         0.32, 0.90,  0.0,   // 1 +X
         0.0,  0.90,  0.32,  // 2 +Z
        -0.32, 0.90,  0.0,   // 3 -X
         0.0,  0.90, -0.32,  // 4 -Z
         0.0,  0.45,  0.0,   // 5 bottom tip
        // Base pedestal square pyramid (y = 0.0 .. 0.45)
        -0.38, 0.0,  -0.38,  // 6 NW
         0.38, 0.0,  -0.38,  // 7 NE
         0.38, 0.0,   0.38,  // 8 SE
        -0.38, 0.0,   0.38   // 9 SW
    ]);

    const normals = new Float32Array([
         0.0,  1.0,  0.0,
         1.0,  0.0,  0.0,
         0.0,  0.0,  1.0,
        -1.0,  0.0,  0.0,
         0.0,  0.0, -1.0,
         0.0, -1.0,  0.0,
        -0.6,  0.53, -0.6,
         0.6,  0.53, -0.6,
         0.6,  0.53,  0.6,
        -0.6,  0.53,  0.6
    ]);

    const uvs = new Float32Array([
        0.5, 1.0,
        1.0, 0.5,
        0.5, 0.5,
        0.0, 0.5,
        0.5, 0.5,
        0.5, 0.0,
        0.0, 0.0,
        1.0, 0.0,
        1.0, 1.0,
        0.0, 1.0
    ]);

    // 14 triangles total (8 lantern faces + 4 pedestal slopes + 2 base floor)
    const indices = new Uint16Array([
        // Lantern top 4
        0, 2, 1,
        0, 3, 2,
        0, 4, 3,
        0, 1, 4,
        // Lantern bottom 4
        5, 1, 2,
        5, 2, 3,
        5, 3, 4,
        5, 4, 1,
        // Pedestal sides 4 (apex = vertex 5)
        5, 7, 6,
        5, 8, 7,
        5, 9, 8,
        5, 6, 9,
        // Pedestal underside 2
        6, 7, 8,
        6, 8, 9
    ]);

    const posBuf = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
    const normBuf = Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength);
    const uvBuf = Buffer.from(uvs.buffer, uvs.byteOffset, uvs.byteLength);
    const idxRaw = Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength);
    const idxPadLen = (4 - (idxRaw.length % 4)) % 4;
    const idxBuf = idxPadLen ? Buffer.concat([idxRaw, Buffer.alloc(idxPadLen)]) : idxRaw;

    const posOffset = 0;
    const normOffset = posBuf.length;
    const uvOffset = normOffset + normBuf.length;
    const idxOffset = uvOffset + uvBuf.length;
    const binChunk = Buffer.concat([posBuf, normBuf, uvBuf, idxBuf]);

    const gltf = {
        asset: {
            version: '2.0',
            generator: 'TorchLabs-Koinonia-v227'
        },
        scene: 0,
        scenes: [{ name: 'SampleLanternMarker', nodes: [0] }],
        nodes: [{ name: 'TorchLabsLanternMarker', mesh: 0 }],
        materials: [
            {
                name: 'StorybookAmberLantern',
                pbrMetallicRoughness: {
                    baseColorFactor: [0.96, 0.72, 0.25, 1.0],
                    metallicFactor: 0.15,
                    roughnessFactor: 0.45
                },
                emissiveFactor: [0.35, 0.18, 0.04]
            }
        ],
        meshes: [
            {
                name: 'LanternMarkerMesh',
                primitives: [
                    {
                        attributes: {
                            POSITION: 0,
                            NORMAL: 1,
                            TEXCOORD_0: 2
                        },
                        indices: 3,
                        material: 0,
                        mode: 4
                    }
                ]
            }
        ],
        buffers: [{ byteLength: binChunk.length }],
        bufferViews: [
            { buffer: 0, byteOffset: posOffset, byteLength: posBuf.length, target: 34962 },
            { buffer: 0, byteOffset: normOffset, byteLength: normBuf.length, target: 34962 },
            { buffer: 0, byteOffset: uvOffset, byteLength: uvBuf.length, target: 34962 },
            { buffer: 0, byteOffset: idxOffset, byteLength: idxRaw.length, target: 34963 }
        ],
        accessors: [
            {
                bufferView: 0,
                componentType: 5126, // FLOAT
                count: 10,
                type: 'VEC3',
                min: [-0.38, 0.0, -0.38],
                max: [0.38, 1.35, 0.38]
            },
            {
                bufferView: 1,
                componentType: 5126,
                count: 10,
                type: 'VEC3'
            },
            {
                bufferView: 2,
                componentType: 5126,
                count: 10,
                type: 'VEC2'
            },
            {
                bufferView: 3,
                componentType: 5123, // UNSIGNED_SHORT
                count: indices.length,
                type: 'SCALAR',
                min: [0],
                max: [9]
            }
        ]
    };

    const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
    const jsonPadLen = (4 - (jsonRaw.length % 4)) % 4;
    const jsonChunk = jsonPadLen
        ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPadLen, 0x20)])
        : jsonRaw;

    const totalLength = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
    const header = Buffer.alloc(12);
    header.writeUInt32LE(GLB_MAGIC, 0);
    header.writeUInt32LE(GLB_VERSION_SUPPORTED, 4);
    header.writeUInt32LE(totalLength, 8);

    const jsonHeader = Buffer.alloc(8);
    jsonHeader.writeUInt32LE(jsonChunk.length, 0);
    jsonHeader.writeUInt32LE(GLB_CHUNK_TYPE_JSON, 4);

    const binHeader = Buffer.alloc(8);
    binHeader.writeUInt32LE(binChunk.length, 0);
    binHeader.writeUInt32LE(GLB_CHUNK_TYPE_BIN, 4);

    return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}

module.exports = {
    GLB_MAGIC,
    GLB_VERSION_SUPPORTED,
    GLB_CHUNK_TYPE_JSON,
    GLB_CHUNK_TYPE_BIN,
    TORCHLABS_GLB_BUDGETS,
    validateGlbBuffer,
    validateGlbFile,
    readTorchLabsManifest,
    scanTorchLabsAssetsDirectory,
    buildSampleLanternGlbBuffer
};
