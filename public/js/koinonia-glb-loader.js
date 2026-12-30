/* ==========================================================================
   FOG Portal v227 — TorchLabs Sandboxed .glb (glTF 2.0) Client Loader
   public/js/koinonia-glb-loader.js

   100% Self-Contained, Zero-CDN, Mobile-Safe Binary glTF 2.0 Loader:
   - Parses binary .glb ArrayBuffer directly into vendored Three.js
     BufferGeometry + MeshStandardMaterial meshes (POSITION, NORMAL,
     TEXCOORD_0, indices, baseColorFactor, roughnessFactor, metalnessFactor,
     emissiveFactor, and embedded PNG/JPEG bufferView images).
   - Enforces strict TorchLabs mobile budgets before building GPU buffers:
       * <= 350 KB (358,400 bytes)
       * <= 8,000 triangles
       * <= 6 materials
       * <= 512px embedded textures
       * <= 32 meshes, <= 64 nodes
       * Zero external URIs, zero disallowed extensions/scripts
   - Bulletproof Automatic Procedural Fallback:
       If a slot is disabled, offline, 404, oversized, malformed, or running
       in 'eco' mode (unless allowInEco: true), immediately and silently
       invokes fallbackBuilder() with zero console crashes.
   - Complete GPU .dispose() tracking on every BufferGeometry, Material,
     and Texture (NO preserveDrawingBuffer: true).
   ========================================================================== */

export const GLB_LOADER_VERSION = 227;
export const GLB_MAGIC = 0x46546C67; // 'glTF'
export const GLB_VERSION_SUPPORTED = 2;
export const GLB_CHUNK_TYPE_JSON = 0x4E4F534A; // 'JSON'
export const GLB_CHUNK_TYPE_BIN = 0x004E4942;  // 'BIN\0'

export const TORCHLABS_GLB_BUDGETS = Object.freeze({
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

const ACCESSOR_TYPE_COMPONENTS = Object.freeze({
    SCALAR: 1,
    VEC2: 2,
    VEC3: 3,
    VEC4: 4,
    MAT2: 4,
    MAT3: 9,
    MAT4: 16
});

const COMPONENT_ARRAY_CTORS = Object.freeze({
    5120: Int8Array,
    5121: Uint8Array,
    5122: Int16Array,
    5123: Uint16Array,
    5125: Uint32Array,
    5126: Float32Array
});

const COMPONENT_BYTE_SIZES = Object.freeze({
    5120: 1,
    5121: 1,
    5122: 2,
    5123: 2,
    5125: 4,
    5126: 4
});

const manifestCache = new Map();

export function clearTorchLabsManifestCache() {
    manifestCache.clear();
}

function toUint8View(input) {
    if (!input) return null;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) {
        return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    return null;
}

function decodeUtf8(bytes) {
    if (typeof TextDecoder === 'function') {
        return new TextDecoder('utf-8').decode(bytes);
    }
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) {
        out += String.fromCharCode(bytes[i]);
    }
    return out;
}

function readPngDims(bytes) {
    if (!bytes || bytes.length < 24) return null;
    if (
        bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4E || bytes[3] !== 0x47 ||
        bytes[4] !== 0x0D || bytes[5] !== 0x0A || bytes[6] !== 0x1A || bytes[7] !== 0x0A
    ) {
        return null;
    }
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: dv.getUint32(16, false), height: dv.getUint32(20, false), mime: 'image/png' };
}

function readJpegDims(bytes) {
    if (!bytes || bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let off = 2;
    while (off + 9 < bytes.length) {
        if (bytes[off] !== 0xFF) {
            off += 1;
            continue;
        }
        const marker = bytes[off + 1];
        off += 2;
        if (marker === 0xD9 || marker === 0xDA) break;
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) continue;
        if (off + 2 > bytes.length) break;
        const segLen = dv.getUint16(off, false);
        if (segLen < 2 || off + segLen > bytes.length) break;
        const isSof = (
            (marker >= 0xC0 && marker <= 0xC3) ||
            (marker >= 0xC5 && marker <= 0xC7) ||
            (marker >= 0xC9 && marker <= 0xCB) ||
            (marker >= 0xCD && marker <= 0xCF)
        );
        if (isSof && segLen >= 7) {
            return {
                width: dv.getUint16(off + 5, false),
                height: dv.getUint16(off + 3, false),
                mime: 'image/jpeg'
            };
        }
        off += segLen;
    }
    return null;
}

function inspectImageDims(bytes) {
    return readPngDims(bytes) || readJpegDims(bytes);
}

function resolveClientBudgets(opts = {}) {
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
        allowExternalUris: opts.allowExternalUris !== undefined
            ? Boolean(opts.allowExternalUris)
            : (custom.allowExternalUris !== undefined ? Boolean(custom.allowExternalUris) : false)
    };
}

function readAccessorTypedArray(gltf, binBytes, accessorIndex) {
    const acc = gltf.accessors && gltf.accessors[accessorIndex];
    if (!acc) return null;
    const numComponents = ACCESSOR_TYPE_COMPONENTS[acc.type];
    const ArrayCtor = COMPONENT_ARRAY_CTORS[acc.componentType];
    const compBytes = COMPONENT_BYTE_SIZES[acc.componentType];
    const count = Number(acc.count) || 0;
    if (!numComponents || !ArrayCtor || !compBytes || count <= 0) return null;

    if (acc.bufferView === undefined || acc.bufferView === null) {
        return { array: new ArrayCtor(count * numComponents), itemSize: numComponents, count, normalized: Boolean(acc.normalized) };
    }
    const bv = gltf.bufferViews && gltf.bufferViews[acc.bufferView];
    if (!bv || !binBytes) return null;

    const bvOffset = Number(bv.byteOffset) || 0;
    const accOffset = Number(acc.byteOffset) || 0;
    const startByte = bvOffset + accOffset;
    const elemBytes = numComponents * compBytes;
    const byteStride = Number(bv.byteStride) || elemBytes;

    if (startByte < 0 || startByte + (count - 1) * byteStride + elemBytes > binBytes.byteLength) {
        return null;
    }

    const out = new ArrayCtor(count * numComponents);
    if (byteStride === elemBytes) {
        // Copy via aligned temporary buffer to avoid unaligned TypedArray exceptions
        const slice = binBytes.slice(startByte, startByte + count * elemBytes);
        const typed = new ArrayCtor(slice.buffer, slice.byteOffset, count * numComponents);
        out.set(typed);
    } else {
        const dv = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);
        for (let i = 0; i < count; i += 1) {
            const base = startByte + i * byteStride;
            for (let c = 0; c < numComponents; c += 1) {
                const pos = base + c * compBytes;
                let val = 0;
                if (acc.componentType === 5126) val = dv.getFloat32(pos, true);
                else if (acc.componentType === 5123) val = dv.getUint16(pos, true);
                else if (acc.componentType === 5125) val = dv.getUint32(pos, true);
                else if (acc.componentType === 5121) val = dv.getUint8(pos);
                else if (acc.componentType === 5122) val = dv.getInt16(pos, true);
                else if (acc.componentType === 5120) val = dv.getInt8(pos);
                out[i * numComponents + c] = val;
            }
        }
    }

    return {
        array: out,
        itemSize: numComponents,
        count,
        normalized: Boolean(acc.normalized)
    };
}

function createEmbeddedTexture(THREE, imgBytes, mimeType, trackedTextures, trackedObjectUrls) {
    if (!THREE || typeof THREE.Texture !== 'function' || !imgBytes || imgBytes.byteLength === 0) {
        return null;
    }
    if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || typeof Image !== 'function') {
        return null;
    }
    try {
        const blob = new Blob([imgBytes], { type: mimeType || 'image/png' });
        const objectUrl = URL.createObjectURL(blob);
        trackedObjectUrls.add(objectUrl);

        const tex = new THREE.Texture();
        if (THREE.SRGBColorSpace !== undefined) {
            tex.colorSpace = THREE.SRGBColorSpace;
        }
        tex.flipY = false; // glTF 2.0 UV convention
        trackedTextures.add(tex);

        const img = new Image();
        img.onload = () => {
            if (tex.userData && tex.userData._disposed) return;
            tex.image = img;
            tex.needsUpdate = true;
            try { URL.revokeObjectURL(objectUrl); } catch (_e) {}
            trackedObjectUrls.delete(objectUrl);
        };
        img.onerror = () => {
            try { URL.revokeObjectURL(objectUrl); } catch (_e) {}
            trackedObjectUrls.delete(objectUrl);
        };
        img.src = objectUrl;
        return tex;
    } catch (_err) {
        return null;
    }
}

function buildLinearHexFromFactor(factor) {
    const r = Math.max(0, Math.min(1, Number(factor[0]) || 0));
    const g = Math.max(0, Math.min(1, Number(factor[1]) || 0));
    const b = Math.max(0, Math.min(1, Number(factor[2]) || 0));
    const ri = Math.round(r * 255);
    const gi = Math.round(g * 255);
    const bi = Math.round(b * 255);
    return (ri << 16) | (gi << 8) | bi;
}

/**
 * Parses and validates a binary glTF 2.0 (.glb) ArrayBuffer into a Three.js Group
 * with deterministic GPU resource disposal tracking.
 */
export function parseGlbArrayBuffer(THREE, arrayBuffer, opts = {}) {
    const budgets = resolveClientBudgets(opts);
    const errors = [];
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

    const fail = (msg) => {
        if (msg) errors.push(msg);
        return {
            ok: false,
            error: errors[0] || 'Invalid GLB',
            errors,
            stats,
            group: null,
            meshes: [],
            dispose() {}
        };
    };

    if (!THREE || typeof THREE.Group !== 'function' || typeof THREE.BufferGeometry !== 'function') {
        return fail('Valid Three.js module reference is required.');
    }

    const bytes = toUint8View(arrayBuffer);
    if (!bytes || bytes.byteLength < 12) {
        return fail('GLB buffer is empty or smaller than 12-byte header.');
    }
    stats.fileBytes = bytes.byteLength;

    if (bytes.byteLength > budgets.maxFileBytes) {
        return fail(`GLB size (${bytes.byteLength} bytes) exceeds mobile budget (${budgets.maxFileBytes} bytes).`);
    }

    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = dv.getUint32(0, true);
    const version = dv.getUint32(4, true);
    const declaredLength = dv.getUint32(8, true);
    stats.version = version;

    if (magic !== GLB_MAGIC) {
        return fail(`Invalid GLB magic header 0x${magic.toString(16).toUpperCase()}.`);
    }
    if (version !== GLB_VERSION_SUPPORTED) {
        return fail(`Unsupported GLB version ${version}.`);
    }
    if (declaredLength > bytes.byteLength || declaredLength < 20) {
        return fail('GLB declared length is invalid or truncated.');
    }

    let offset = 12;
    let jsonBytes = null;
    let binBytes = null;
    let chunkIdx = 0;

    while (offset < declaredLength) {
        if (offset + 8 > declaredLength) {
            return fail('Truncated GLB chunk header.');
        }
        const chunkLen = dv.getUint32(offset, true);
        const chunkType = dv.getUint32(offset + 4, true);
        offset += 8;
        if (offset + chunkLen > declaredLength) {
            return fail('GLB chunk length overflows buffer.');
        }
        const slice = bytes.subarray(offset, offset + chunkLen);
        if (chunkIdx === 0) {
            if (chunkType !== GLB_CHUNK_TYPE_JSON) {
                return fail('First GLB chunk must be JSON.');
            }
            jsonBytes = slice;
        } else if (chunkType === GLB_CHUNK_TYPE_BIN) {
            if (binBytes) return fail('Multiple BIN chunks are not allowed.');
            binBytes = slice;
        }
        offset += chunkLen;
        chunkIdx += 1;
    }

    if (!jsonBytes) return fail('Missing GLB JSON chunk.');

    const rawJson = decodeUtf8(jsonBytes).replace(/\0+$/g, '').trim();
    if (/<script\b|javascript:/i.test(rawJson)) {
        return fail('Disallowed script content inside GLB metadata.');
    }

    let gltf;
    try {
        gltf = JSON.parse(rawJson);
    } catch (_err) {
        return fail('Malformed GLB JSON chunk.');
    }

    if (!gltf || typeof gltf !== 'object' || Array.isArray(gltf)) {
        return fail('GLB JSON root must be an object.');
    }

    const assetVer = gltf.asset && typeof gltf.asset.version === 'string' ? gltf.asset.version : '';
    if (!assetVer.startsWith('2.')) {
        return fail(`Unsupported glTF asset.version "${assetVer || 'missing'}".`);
    }

    const extReq = Array.isArray(gltf.extensionsRequired) ? gltf.extensionsRequired : [];
    for (let i = 0; i < extReq.length; i += 1) {
        if (UNSUPPORTED_REQUIRED_EXTENSIONS.has(extReq[i])) {
            return fail(`Unsupported required glTF extension "${extReq[i]}".`);
        }
    }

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
            if (!budgets.allowExternalUris && !b.uri.trim().toLowerCase().startsWith('data:')) {
                return fail(`Buffer #${i} references disallowed external URI.`);
            }
        }
    }

    // Validate images & extract embedded slices
    const embeddedImageSlices = new Array(images.length).fill(null);
    for (let i = 0; i < images.length; i += 1) {
        const img = images[i] || {};
        let imgSlice = null;
        if (typeof img.uri === 'string' && img.uri.trim().length > 0) {
            const uri = img.uri.trim();
            if (!budgets.allowExternalUris && !uri.toLowerCase().startsWith('data:')) {
                return fail(`Image #${i} references disallowed external URI.`);
            }
            if (uri.toLowerCase().startsWith('data:')) {
                const comma = uri.indexOf(',');
                if (comma > 0 && typeof atob === 'function') {
                    try {
                        const binStr = atob(uri.slice(comma + 1));
                        const arr = new Uint8Array(binStr.length);
                        for (let k = 0; k < binStr.length; k += 1) arr[k] = binStr.charCodeAt(k);
                        imgSlice = arr;
                    } catch (_e) {}
                }
            }
        } else if (Number.isInteger(img.bufferView) && img.bufferView >= 0 && img.bufferView < bufferViews.length) {
            const bv = bufferViews[img.bufferView];
            const start = Number(bv.byteOffset) || 0;
            const len = Number(bv.byteLength) || 0;
            if (!binBytes || start < 0 || len < 0 || start + len > binBytes.byteLength) {
                return fail(`Image #${i} bufferView exceeds BIN chunk.`);
            }
            imgSlice = binBytes.subarray(start, start + len);
        } else {
            return fail(`Image #${i} is missing an embedded bufferView.`);
        }

        if (imgSlice) {
            const dims = inspectImageDims(imgSlice);
            if (dims) {
                const maxDim = Math.max(dims.width, dims.height);
                if (maxDim > stats.maxTextureDimensionFound) stats.maxTextureDimensionFound = maxDim;
                if (dims.width > budgets.maxTextureDimension || dims.height > budgets.maxTextureDimension) {
                    return fail(`Image #${i} (${dims.width}x${dims.height}px) exceeds ${budgets.maxTextureDimension}px budget.`);
                }
            }
            embeddedImageSlices[i] = { bytes: imgSlice, mimeType: img.mimeType || (dims ? dims.mime : 'image/png') };
        }
    }

    stats.meshCount = meshes.length;
    stats.nodeCount = nodes.length;
    stats.materialCount = materials.length;
    stats.textureCount = Math.max(textures.length, images.length);

    if (stats.meshCount === 0) return fail('Model contains 0 meshes.');
    if (stats.meshCount > budgets.maxMeshes) return fail(`Mesh count (${stats.meshCount}) exceeds budget (${budgets.maxMeshes}).`);
    if (stats.nodeCount > budgets.maxNodes) return fail(`Node count (${stats.nodeCount}) exceeds budget (${budgets.maxNodes}).`);
    if (stats.materialCount > budgets.maxMaterials) return fail(`Material count (${stats.materialCount}) exceeds budget (${budgets.maxMaterials}).`);

    // Pre-check triangle count before allocating any GPU buffers
    let totalTriangles = 0;
    for (let m = 0; m < meshes.length; m += 1) {
        const prims = Array.isArray(meshes[m] && meshes[m].primitives) ? meshes[m].primitives : [];
        for (let p = 0; p < prims.length; p += 1) {
            const prim = prims[p] || {};
            const mode = prim.mode !== undefined ? Number(prim.mode) : 4;
            let count = 0;
            if (prim.indices !== undefined && prim.indices !== null) {
                const acc = accessors[prim.indices];
                count = acc ? Number(acc.count) || 0 : 0;
            } else if (prim.attributes && prim.attributes.POSITION !== undefined) {
                const acc = accessors[prim.attributes.POSITION];
                count = acc ? Number(acc.count) || 0 : 0;
            }
            if (mode === 4) totalTriangles += Math.floor(count / 3);
            else if (mode === 5 || mode === 6) totalTriangles += Math.max(0, count - 2);
        }
    }
    stats.triangleCount = totalTriangles;
    if (totalTriangles <= 0) return fail('Model contains 0 triangles.');
    if (totalTriangles > budgets.maxTriangles) {
        return fail(`Triangle count (${totalTriangles}) exceeds mobile budget (${budgets.maxTriangles}).`);
    }

    // Track all GPU resources for deterministic disposal
    const trackedGeos = new Set();
    const trackedMats = new Set();
    const trackedTexs = new Set();
    const trackedObjectUrls = new Set();
    const builtMeshes = [];

    // Build Three.js materials
    const builtTextures = new Map();
    const getTextureByIndex = (texIdx) => {
        if (!Number.isInteger(texIdx) || texIdx < 0 || texIdx >= textures.length) return null;
        if (builtTextures.has(texIdx)) return builtTextures.get(texIdx);
        const texDef = textures[texIdx] || {};
        const imgEntry = Number.isInteger(texDef.source) ? embeddedImageSlices[texDef.source] : null;
        const tex = imgEntry
            ? createEmbeddedTexture(THREE, imgEntry.bytes, imgEntry.mimeType, trackedTexs, trackedObjectUrls)
            : null;
        builtTextures.set(texIdx, tex);
        return tex;
    };

    const builtMaterials = materials.map((matDef) => {
        const pbr = (matDef && matDef.pbrMetallicRoughness) || {};
        const bcf = Array.isArray(pbr.baseColorFactor) ? pbr.baseColorFactor : [1, 1, 1, 1];
        const alpha = bcf.length >= 4 && Number.isFinite(Number(bcf[3])) ? Number(bcf[3]) : 1;
        const roughness = pbr.roughnessFactor !== undefined ? Number(pbr.roughnessFactor) : 0.85;
        const metalness = pbr.metalnessFactor !== undefined ? Number(pbr.metalnessFactor) : 0.05;
        const matOpts = {
            color: buildLinearHexFromFactor(bcf),
            roughness: Math.max(0, Math.min(1, Number.isFinite(roughness) ? roughness : 0.85)),
            metalness: Math.max(0, Math.min(1, Number.isFinite(metalness) ? metalness : 0.05))
        };
        if (Array.isArray(matDef && matDef.emissiveFactor) && matDef.emissiveFactor.length >= 3) {
            matOpts.emissive = buildLinearHexFromFactor(matDef.emissiveFactor);
        }
        if (matDef && matDef.doubleSided && THREE.DoubleSide !== undefined) {
            matOpts.side = THREE.DoubleSide;
        }
        if ((matDef && matDef.alphaMode === 'BLEND') || alpha < 0.999) {
            matOpts.transparent = true;
            matOpts.opacity = Math.max(0, Math.min(1, alpha));
        } else if (matDef && matDef.alphaMode === 'MASK') {
            matOpts.alphaTest = Number.isFinite(Number(matDef.alphaCutoff)) ? Number(matDef.alphaCutoff) : 0.5;
        }
        if (pbr.baseColorTexture && Number.isInteger(pbr.baseColorTexture.index)) {
            const tex = getTextureByIndex(pbr.baseColorTexture.index);
            if (tex) matOpts.map = tex;
        }
        const mat = new THREE.MeshStandardMaterial(matOpts);
        if (matDef && matDef.name) mat.name = String(matDef.name);
        trackedMats.add(mat);
        return mat;
    });

    let defaultMat = null;
    const getMaterial = (matIdx) => {
        if (Number.isInteger(matIdx) && matIdx >= 0 && matIdx < builtMaterials.length) {
            return builtMaterials[matIdx];
        }
        if (!defaultMat) {
            defaultMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.82, metalness: 0.05 });
            trackedMats.add(defaultMat);
        }
        return defaultMat;
    };

    const buildMeshObject = (meshIdx) => {
        const meshDef = meshes[meshIdx];
        if (!meshDef || !Array.isArray(meshDef.primitives)) return null;
        const container = new THREE.Group();
        if (meshDef.name) container.name = String(meshDef.name);

        for (let p = 0; p < meshDef.primitives.length; p += 1) {
            const prim = meshDef.primitives[p] || {};
            const attrs = prim.attributes || {};
            const posData = attrs.POSITION !== undefined ? readAccessorTypedArray(gltf, binBytes, attrs.POSITION) : null;
            if (!posData) continue;

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(posData.array, posData.itemSize, posData.normalized));

            if (attrs.NORMAL !== undefined) {
                const normData = readAccessorTypedArray(gltf, binBytes, attrs.NORMAL);
                if (normData) {
                    geo.setAttribute('normal', new THREE.BufferAttribute(normData.array, normData.itemSize, normData.normalized));
                }
            }
            if (attrs.TEXCOORD_0 !== undefined) {
                const uvData = readAccessorTypedArray(gltf, binBytes, attrs.TEXCOORD_0);
                if (uvData) {
                    geo.setAttribute('uv', new THREE.BufferAttribute(uvData.array, uvData.itemSize, uvData.normalized));
                }
            }
            if (prim.indices !== undefined && prim.indices !== null) {
                const idxData = readAccessorTypedArray(gltf, binBytes, prim.indices);
                if (idxData) {
                    geo.setIndex(new THREE.BufferAttribute(idxData.array, 1));
                }
            }
            if (!attrs.NORMAL && typeof geo.computeVertexNormals === 'function') {
                geo.computeVertexNormals();
            }

            trackedGeos.add(geo);
            const mat = getMaterial(prim.material);
            const mesh = new THREE.Mesh(geo, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData = mesh.userData || {};
            mesh.userData.isTorchLabsGlbMesh = true;
            builtMeshes.push(mesh);
            container.add(mesh);
        }
        return container;
    };

    const buildNodeObject = (nodeIdx, depth = 0) => {
        if (depth > 32 || !Number.isInteger(nodeIdx) || nodeIdx < 0 || nodeIdx >= nodes.length) return null;
        const nodeDef = nodes[nodeIdx] || {};
        const nodeGroup = new THREE.Group();
        if (nodeDef.name) nodeGroup.name = String(nodeDef.name);

        if (Array.isArray(nodeDef.translation) && nodeDef.translation.length >= 3 && nodeGroup.position) {
            nodeGroup.position.set(
                Number(nodeDef.translation[0]) || 0,
                Number(nodeDef.translation[1]) || 0,
                Number(nodeDef.translation[2]) || 0
            );
        }
        if (Array.isArray(nodeDef.scale) && nodeDef.scale.length >= 3 && nodeGroup.scale) {
            nodeGroup.scale.set(
                Number(nodeDef.scale[0]) || 1,
                Number(nodeDef.scale[1]) || 1,
                Number(nodeDef.scale[2]) || 1
            );
        }
        if (Array.isArray(nodeDef.rotation) && nodeDef.rotation.length >= 4 && nodeGroup.quaternion && typeof nodeGroup.quaternion.set === 'function') {
            nodeGroup.quaternion.set(
                Number(nodeDef.rotation[0]) || 0,
                Number(nodeDef.rotation[1]) || 0,
                Number(nodeDef.rotation[2]) || 0,
                Number(nodeDef.rotation[3]) !== undefined ? Number(nodeDef.rotation[3]) : 1
            );
        }

        if (Number.isInteger(nodeDef.mesh)) {
            const meshObj = buildMeshObject(nodeDef.mesh);
            if (meshObj) nodeGroup.add(meshObj);
        }
        if (Array.isArray(nodeDef.children)) {
            for (let c = 0; c < nodeDef.children.length; c += 1) {
                const childObj = buildNodeObject(nodeDef.children[c], depth + 1);
                if (childObj) nodeGroup.add(childObj);
            }
        }
        return nodeGroup;
    };

    const rootGroup = new THREE.Group();
    rootGroup.name = 'TorchLabsGlbRoot';
    rootGroup.userData = rootGroup.userData || {};
    rootGroup.userData.isTorchLabsGlb = true;
    rootGroup.userData.glbStats = stats;

    const scenes = Array.isArray(gltf.scenes) ? gltf.scenes : [];
    const activeSceneIdx = Number.isInteger(gltf.scene) ? gltf.scene : 0;
    const activeScene = scenes[activeSceneIdx];

    if (activeScene && Array.isArray(activeScene.nodes) && activeScene.nodes.length > 0) {
        for (let i = 0; i < activeScene.nodes.length; i += 1) {
            const obj = buildNodeObject(activeScene.nodes[i], 0);
            if (obj) rootGroup.add(obj);
        }
    } else if (nodes.length > 0) {
        const obj = buildNodeObject(0, 0);
        if (obj) rootGroup.add(obj);
    } else {
        for (let m = 0; m < meshes.length; m += 1) {
            const obj = buildMeshObject(m);
            if (obj) rootGroup.add(obj);
        }
    }

    if (builtMeshes.length === 0) {
        for (const g of trackedGeos) { try { g.dispose(); } catch (_e) {} }
        for (const m of trackedMats) { try { m.dispose(); } catch (_e) {} }
        for (const t of trackedTexs) { try { t.dispose(); } catch (_e) {} }
        return fail('GLB contained no constructible mesh primitives.');
    }

    let disposed = false;
    const dispose = () => {
        if (disposed) return;
        disposed = true;
        for (const g of trackedGeos) {
            if (g && typeof g.dispose === 'function') {
                try { g.dispose(); } catch (_e) {}
            }
        }
        trackedGeos.clear();
        for (const m of trackedMats) {
            if (m && typeof m.dispose === 'function') {
                try { m.dispose(); } catch (_e) {}
            }
        }
        trackedMats.clear();
        for (const t of trackedTexs) {
            if (t) {
                t.userData = t.userData || {};
                t.userData._disposed = true;
                if (typeof t.dispose === 'function') {
                    try { t.dispose(); } catch (_e) {}
                }
            }
        }
        trackedTexs.clear();
        if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
            for (const u of trackedObjectUrls) {
                try { URL.revokeObjectURL(u); } catch (_e) {}
            }
        }
        trackedObjectUrls.clear();
        if (rootGroup.parent && typeof rootGroup.parent.remove === 'function') {
            rootGroup.parent.remove(rootGroup);
        }
    };

    return {
        ok: true,
        error: null,
        errors: [],
        stats,
        group: rootGroup,
        meshes: builtMeshes,
        dispose
    };
}

function isSafeSingleSegmentGlbFile(fileName) {
    if (typeof fileName !== 'string') return false;
    const trimmed = fileName.trim();
    if (!trimmed || trimmed.length > 120) return false;
    if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes(':')) {
        return false;
    }
    return /^[a-z0-9._-]+\.glb$/i.test(trimmed);
}

function resolveModelUrl(manifestUrl, safeFile) {
    const base = String(manifestUrl || '/models/torchlabs/manifest.json');
    const cleanBase = base.split('?')[0];
    const slashIdx = cleanBase.lastIndexOf('/');
    const dir = slashIdx >= 0 ? cleanBase.slice(0, slashIdx + 1) : '/models/torchlabs/';
    return `${dir}${encodeURIComponent(safeFile)}`;
}

/**
 * Loads a whitelisted TorchLabs .glb landmark with automatic, silent procedural fallback.
 * Never throws uncaught errors — always returns a valid renderable handle or procedural fallback.
 */
export async function loadTorchLabsLandmark(THREE, {
    slotSlug,
    manifestUrl = '/models/torchlabs/manifest.json',
    manifest = null,
    graphicsMode = 'standard',
    allowInEco = false,
    fetchFn = null,
    fallbackBuilder = null,
    onFallback = null,
    targetScale = null
} = {}) {
    const runFallback = (reason, detail = null) => {
        if (typeof onFallback === 'function') {
            try { onFallback({ slotSlug, reason, detail }); } catch (_e) {}
        }
        let built = null;
        if (typeof fallbackBuilder === 'function') {
            try { built = fallbackBuilder({ slotSlug, reason, detail }); } catch (_e) { built = null; }
        }
        const group = built && built.group ? built.group : built;
        const dispose = () => {
            if (built && typeof built.dispose === 'function') {
                try { built.dispose(); } catch (_e) {}
            }
        };
        return {
            source: 'procedural',
            slotSlug: String(slotSlug || ''),
            file: null,
            fallbackReason: reason,
            group: group || null,
            handle: built,
            stats: null,
            dispose
        };
    };

    try {
        const mode = String(graphicsMode || 'standard').toLowerCase();
        if (mode === 'eco' && !allowInEco) {
            return runFallback('eco_mode');
        }
        if (!slotSlug || typeof slotSlug !== 'string') {
            return runFallback('invalid_slot');
        }

        const activeFetch = typeof fetchFn === 'function'
            ? fetchFn
            : (typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

        // Respect browser offline state cleanly without noisy network failures
        if (!manifest && typeof navigator !== 'undefined' && navigator && navigator.onLine === false) {
            return runFallback('offline');
        }

        let resolvedManifest = manifest;
        if (!resolvedManifest) {
            if (manifestCache.has(manifestUrl)) {
                resolvedManifest = manifestCache.get(manifestUrl);
            } else {
                if (!activeFetch) return runFallback('fetch_unavailable');
                const mRes = await activeFetch(manifestUrl, { credentials: 'same-origin', cache: 'no-cache' });
                if (!mRes || !mRes.ok) {
                    return runFallback('manifest_unavailable', mRes ? mRes.status : null);
                }
                resolvedManifest = await mRes.json();
                if (resolvedManifest && typeof resolvedManifest === 'object') {
                    manifestCache.set(manifestUrl, resolvedManifest);
                }
            }
        }

        if (!resolvedManifest || !Array.isArray(resolvedManifest.slots)) {
            return runFallback('invalid_manifest');
        }

        const slot = resolvedManifest.slots.find((s) => s && s.slug === slotSlug);
        if (!slot) {
            return runFallback('slot_not_whitelisted');
        }
        if (!slot.enabled || !slot.file) {
            return runFallback('slot_disabled');
        }
        if (!isSafeSingleSegmentGlbFile(slot.file)) {
            return runFallback('invalid_file_name', slot.file);
        }

        if (!activeFetch) {
            return runFallback('fetch_unavailable');
        }

        const budgets = resolveClientBudgets({
            budgets: resolvedManifest.budgets,
            maxTriangles: Number.isFinite(Number(slot.maxTriangles)) ? Number(slot.maxTriangles) : undefined
        });

        const modelUrl = resolveModelUrl(manifestUrl, slot.file);
        const res = await activeFetch(modelUrl, { credentials: 'same-origin' });
        if (!res || !res.ok) {
            return runFallback('fetch_failed', res ? res.status : null);
        }

        if (res.headers && typeof res.headers.get === 'function') {
            const contentLen = Number(res.headers.get('content-length'));
            if (Number.isFinite(contentLen) && contentLen > budgets.maxFileBytes) {
                return runFallback('oversized_file', contentLen);
            }
        }

        const arrayBuf = await res.arrayBuffer();
        const parsed = parseGlbArrayBuffer(THREE, arrayBuf, {
            budgets,
            maxTriangles: budgets.maxTriangles
        });
        if (!parsed || !parsed.ok || !parsed.group) {
            return runFallback('validation_failed', parsed ? parsed.errors : null);
        }

        const scaleVal = (targetScale !== null && targetScale !== undefined && Number.isFinite(Number(targetScale)))
            ? Number(targetScale)
            : ((slot.targetScale !== null && slot.targetScale !== undefined && Number.isFinite(Number(slot.targetScale))) ? Number(slot.targetScale) : 1.0);
        if (scaleVal !== 1.0 && parsed.group.scale) {
            if (typeof parsed.group.scale.setScalar === 'function') {
                parsed.group.scale.setScalar(scaleVal);
            } else if (typeof parsed.group.scale.set === 'function') {
                parsed.group.scale.set(scaleVal, scaleVal, scaleVal);
            }
        }

        parsed.group.userData = parsed.group.userData || {};
        parsed.group.userData.torchLabsSlot = slot.slug;
        parsed.group.userData.torchLabsFile = slot.file;

        return {
            source: 'glb',
            slotSlug: slot.slug,
            file: slot.file,
            fallbackReason: null,
            group: parsed.group,
            handle: parsed,
            stats: parsed.stats,
            dispose: parsed.dispose
        };
    } catch (err) {
        return runFallback('unexpected_error', err && err.message ? err.message : String(err));
    }
}

if (typeof window !== 'undefined') {
    window.KoinoniaGlbLoader = {
        GLB_LOADER_VERSION,
        TORCHLABS_GLB_BUDGETS,
        parseGlbArrayBuffer,
        loadTorchLabsLandmark,
        clearTorchLabsManifestCache
    };
}
