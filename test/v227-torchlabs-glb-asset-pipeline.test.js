'use strict';

/**
 * FOG Portal v227 — TorchLabs Sandboxed .glb Landmark Asset Pipeline,
 * Mobile Budget Enforcement, Zero-CDN Client Loader with Automatic Procedural Fallback,
 * Leader Controls "🎨 3D Assets" Inspector API & Tab, Contributor Guide & v227 Parity
 * test/v227-torchlabs-glb-asset-pipeline.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');

const ROOT = path.resolve(__dirname, '..');
const MODELS_DIR = path.join(ROOT, 'public', 'models', 'torchlabs');
const SAMPLE_GLB_PATH = path.join(MODELS_DIR, 'sample-lantern-marker.glb');
const MANIFEST_PATH = path.join(MODELS_DIR, 'manifest.json');

const {
    GLB_MAGIC,
    GLB_CHUNK_TYPE_JSON,
    GLB_CHUNK_TYPE_BIN,
    TORCHLABS_GLB_BUDGETS,
    validateGlbBuffer,
    validateGlbFile,
    scanTorchLabsAssetsDirectory
} = require(path.join(ROOT, 'lib', 'koinonia-glb-validator'));
const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { mountKoinoniaRoutes } = require(path.join(ROOT, 'routes', 'koinonia'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(ROOT, 'lib', 'help-faq'));

function buildSyntheticGlb(gltfObj, binBuf = Buffer.alloc(0)) {
    const jsonRaw = Buffer.from(JSON.stringify(gltfObj), 'utf8');
    const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
    const jsonChunk = jsonPad ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw;

    const binPad = (4 - (binBuf.length % 4)) % 4;
    const binChunk = binPad ? Buffer.concat([binBuf, Buffer.alloc(binPad, 0)]) : binBuf;

    const hasBin = binChunk.length > 0;
    const totalLength = 12 + 8 + jsonChunk.length + (hasBin ? 8 + binChunk.length : 0);

    const header = Buffer.alloc(12);
    header.writeUInt32LE(GLB_MAGIC, 0);
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(totalLength, 8);

    const jHdr = Buffer.alloc(8);
    jHdr.writeUInt32LE(jsonChunk.length, 0);
    jHdr.writeUInt32LE(GLB_CHUNK_TYPE_JSON, 4);

    if (!hasBin) return Buffer.concat([header, jHdr, jsonChunk]);

    const bHdr = Buffer.alloc(8);
    bHdr.writeUInt32LE(binChunk.length, 0);
    bHdr.writeUInt32LE(GLB_CHUNK_TYPE_BIN, 4);
    return Buffer.concat([header, jHdr, jsonChunk, bHdr, binChunk]);
}

function createFakePngHeader(width, height) {
    const buf = Buffer.alloc(32);
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(buf, 0);
    buf.writeUInt32BE(13, 8);
    buf.write('IHDR', 12, 'ascii');
    buf.writeUInt32BE(width, 16);
    buf.writeUInt32BE(height, 20);
    return buf;
}

function createTrackingMockThree() {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
    }
    class Quaternion {
        constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; }
        set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
    }
    class Object3D {
        constructor() {
            this.name = '';
            this.position = new Vector3();
            this.rotation = new Vector3();
            this.quaternion = new Quaternion();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.visible = true;
            this.userData = {};
            this.matrix = {};
        }
        add(...objs) {
            for (const o of objs) {
                if (o) {
                    o.parent = this;
                    this.children.push(o);
                }
            }
            return this;
        }
        remove(o) {
            const idx = this.children.indexOf(o);
            if (idx >= 0) this.children.splice(idx, 1);
            if (o && o.parent === this) o.parent = null;
        }
        updateMatrix() {}
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
    }
    class Group extends Object3D {}
    class BufferAttribute {
        constructor(array, itemSize, normalized = false) {
            this.array = array;
            this.itemSize = itemSize;
            this.normalized = normalized;
            this.count = Math.floor(array.length / itemSize);
        }
    }
    class BufferGeometry {
        constructor() {
            this.attributes = {};
            this.index = null;
            this.disposed = false;
            geos.add(this);
        }
        setAttribute(k, v) { this.attributes[k] = v; }
        setIndex(idx) { this.index = idx; }
        computeVertexNormals() { this._computedNormals = true; }
        dispose() { this.disposed = true; geos.delete(this); }
    }
    class MeshStandardMaterial {
        constructor(opts = {}) {
            this.opts = opts;
            this.color = new Color(opts.color !== undefined ? opts.color : 0xffffff);
            this.roughness = opts.roughness !== undefined ? opts.roughness : 0.85;
            this.metalness = opts.metalness !== undefined ? opts.metalness : 0.05;
            this.disposed = false;
            mats.add(this);
        }
        dispose() { this.disposed = true; mats.delete(this); }
    }
    class Texture {
        constructor() { this.userData = {}; this.disposed = false; texs.add(this); }
        dispose() { this.disposed = true; texs.delete(this); }
    }
    class Mesh extends Object3D {
        constructor(geo, mat) {
            super();
            this.isMesh = true;
            this.geometry = geo;
            this.material = mat;
        }
    }

    return {
        THREE: {
            SRGBColorSpace: 'srgb',
            DoubleSide: 2,
            Vector3,
            Quaternion,
            Color,
            Object3D,
            Group,
            BufferAttribute,
            BufferGeometry,
            MeshStandardMaterial,
            Texture,
            Mesh
        },
        geos,
        mats,
        texs
    };
}

function loadGlbLoaderInVm(extraGlobals = {}) {
    const filePath = path.join(ROOT, 'public', 'js', 'koinonia-glb-loader.js');
    let src = fs.readFileSync(filePath, 'utf8');
    const exportedNames = [];
    const re = /\bexport\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/g;
    let m;
    while ((m = re.exec(src)) !== null) exportedNames.push(m[1]);

    src = src.replace(/\bexport\s+(async\s+)?(const|let|var|function|class)\s+/g, '$1$2 ');
    const tail = exportedNames.map((n) => `module.exports.${n} = ${n};`).join('\n');

    const sandbox = {
        module: { exports: {} },
        exports: {},
        console,
        Math,
        Number,
        Object,
        Array,
        String,
        Boolean,
        RegExp,
        Error,
        Map,
        Set,
        Promise,
        ArrayBuffer,
        DataView,
        Uint8Array,
        Int8Array,
        Uint16Array,
        Int16Array,
        Uint32Array,
        Float32Array,
        TextDecoder,
        encodeURIComponent,
        ...extraGlobals
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(`${src}\n${tail}`, sandbox, { filename: filePath });
    return sandbox.module.exports;
}

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function httpJson(baseUrl, method, urlPath, { headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const req = http.request({
            method,
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            headers
        }, (res) => {
            let raw = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { raw += c; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(raw); } catch (_e) {}
                resolve({ status: res.statusCode, headers: res.headers, text: raw, json });
            });
        });
        req.on('error', reject);
        req.end();
    });
}

// =========================================================================
// 1. GLB VALIDATOR, MANIFEST & BUDGET ENFORCEMENT PROOF
// =========================================================================
test('v227 — 1. GLB Validator & Budget Enforcement: sample fixture passes, CLI passes, oversized/high-tri/bad-magic/external-URI/large-texture rejected', () => {
    // 1a. Manifest contract: budgets + all 7 whitelisted slots defaulting to enabled: false
    assert.ok(fs.existsSync(MANIFEST_PATH), 'public/models/torchlabs/manifest.json must exist');
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    assert.equal(manifest.budgets.maxFileBytes, 358400);
    assert.equal(manifest.budgets.maxTriangles, 8000);
    assert.equal(manifest.budgets.maxMaterials, 6);
    assert.equal(manifest.budgets.maxTextureDimension, 512);
    assert.deepEqual(manifest.budgets.allowedExtensions, ['.glb']);
    assert.equal(manifest.budgets.allowExternalUris, false);

    const expectedSlots = [
        'harbor_chapel',
        'coastal_lighthouse',
        'nipa_cottage',
        'sports_pavilion',
        'campfire_hearth',
        'harbor_sailboat',
        'welcome_arch'
    ];
    assert.deepEqual(manifest.slots.map((s) => s.slug), expectedSlots);
    for (const slot of manifest.slots) {
        assert.equal(slot.enabled, false, `Slot "${slot.slug}" must default to enabled: false`);
        assert.equal(slot.file, null, `Slot "${slot.slug}" must default to file: null`);
    }

    // 1b. Sample fixture validation
    assert.ok(fs.existsSync(SAMPLE_GLB_PATH), 'sample-lantern-marker.glb fixture must exist');
    const sampleRes = validateGlbFile(SAMPLE_GLB_PATH);
    assert.equal(sampleRes.ok, true, `Sample GLB must pass validation: ${sampleRes.errors.join('; ')}`);
    assert.equal(sampleRes.stats.version, 2);
    assert.ok(sampleRes.stats.fileBytes > 200 && sampleRes.stats.fileBytes < 4096, 'Sample GLB must be < 4 KB');
    assert.equal(sampleRes.stats.triangleCount, 14);
    assert.equal(sampleRes.stats.materialCount, 1);
    assert.equal(sampleRes.stats.meshCount, 1);
    assert.equal(sampleRes.stats.nodeCount, 1);

    // 1c. Permanent CLI validator passes on sample fixture
    const cliOut = execFileSync(process.execPath, [
        path.join(ROOT, 'scripts', 'validate-torchlabs-glb.js'),
        SAMPLE_GLB_PATH
    ], { encoding: 'utf8' });
    assert.ok(cliOut.includes('PASS (Mobile-Safe)'), 'CLI must print PASS (Mobile-Safe)');
    assert.ok(cliOut.includes('14 / 8000'), 'CLI must report exact triangle count');

    // 1d. Reject invalid magic bytes
    const badMagic = Buffer.from(fs.readFileSync(SAMPLE_GLB_PATH));
    badMagic.writeUInt32LE(0xDEADBEEF, 0);
    const badMagicRes = validateGlbBuffer(badMagic);
    assert.equal(badMagicRes.ok, false);
    assert.ok(badMagicRes.errors.some((e) => /magic/i.test(e)));

    // 1e. Reject oversized files (> 350 KB)
    const oversizedBin = Buffer.alloc(TORCHLABS_GLB_BUDGETS.maxFileBytes + 4096);
    const oversizedGlb = buildSyntheticGlb({
        asset: { version: '2.0' },
        buffers: [{ byteLength: oversizedBin.length }],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 4 }] }],
        nodes: [{ mesh: 0 }]
    }, oversizedBin);
    const oversizedRes = validateGlbBuffer(oversizedGlb);
    assert.equal(oversizedRes.ok, false);
    assert.ok(oversizedRes.errors.some((e) => /exceeds mobile budget/i.test(e)));

    // 1f. Reject excessive triangle count (> 8,000 tris)
    const highTriGlb = buildSyntheticGlb({
        asset: { version: '2.0' },
        buffers: [{ byteLength: 36 }],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
        accessors: [
            { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
            { bufferView: 0, componentType: 5123, count: 24003, type: 'SCALAR' } // 8,001 triangles
        ],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }],
        nodes: [{ mesh: 0 }]
    }, Buffer.alloc(36));
    const highTriRes = validateGlbBuffer(highTriGlb);
    assert.equal(highTriRes.ok, false);
    assert.equal(highTriRes.stats.triangleCount, 8001);
    assert.ok(highTriRes.errors.some((e) => /triangle count/i.test(e)));

    // 1g. Reject external texture URIs (allowExternalUris: false)
    const extUriGlb = buildSyntheticGlb({
        asset: { version: '2.0' },
        buffers: [{ byteLength: 36 }],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
        images: [{ uri: 'https://cdn.example.com/roof.png' }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 4 }] }],
        nodes: [{ mesh: 0 }]
    }, Buffer.alloc(36));
    const extUriRes = validateGlbBuffer(extUriGlb);
    assert.equal(extUriRes.ok, false);
    assert.ok(extUriRes.errors.some((e) => /external URI/i.test(e)));

    // 1h. Reject oversized embedded PNG (> 512px) and > 6 materials
    const bigPng = createFakePngHeader(1024, 1024);
    const binWithPng = Buffer.concat([Buffer.alloc(36), bigPng]);
    const bigTexGlb = buildSyntheticGlb({
        asset: { version: '2.0' },
        buffers: [{ byteLength: binWithPng.length }],
        bufferViews: [
            { buffer: 0, byteOffset: 0, byteLength: 36 },
            { buffer: 0, byteOffset: 36, byteLength: bigPng.length }
        ],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
        images: [{ bufferView: 1, mimeType: 'image/png' }],
        materials: Array.from({ length: 7 }, (_, i) => ({ name: `M${i}` })),
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 4 }] }],
        nodes: [{ mesh: 0 }]
    }, binWithPng);
    const bigTexRes = validateGlbBuffer(bigTexGlb);
    assert.equal(bigTexRes.ok, false);
    assert.ok(bigTexRes.errors.some((e) => /1024x1024px/i.test(e)));
    assert.ok(bigTexRes.errors.some((e) => /material count/i.test(e)));

    // 1i. Reject disallowed extension & embedded script payload
    const badExtRes = validateGlbBuffer(fs.readFileSync(SAMPLE_GLB_PATH), { fileName: 'chapel.gltf' });
    assert.equal(badExtRes.ok, false);
    assert.ok(badExtRes.errors.some((e) => /extension/i.test(e)));

    const xssGlb = buildSyntheticGlb({
        asset: { version: '2.0', extras: { note: '<script>alert(1)</script>' } },
        buffers: [{ byteLength: 36 }],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 4 }] }],
        nodes: [{ mesh: 0 }]
    }, Buffer.alloc(36));
    const xssRes = validateGlbBuffer(xssGlb);
    assert.equal(xssRes.ok, false);
    assert.ok(xssRes.errors.some((e) => /script/i.test(e)));
});

// =========================================================================
// 2. CLIENT LOADER & AUTOMATIC PROCEDURAL FALLBACK PROOF (NODE VM)
// =========================================================================
test('v227 — 2. Client GLB Loader (Node VM): parses sample-lantern-marker.glb into Three.js meshes + clean dispose, and auto-falls back on missing/disabled/invalid/eco', async () => {
    const mock = createTrackingMockThree();
    const loader = loadGlbLoaderInVm();
    const sampleBuf = fs.readFileSync(SAMPLE_GLB_PATH);
    const sampleAb = sampleBuf.buffer.slice(sampleBuf.byteOffset, sampleBuf.byteOffset + sampleBuf.byteLength);

    // 2a. Direct parseGlbArrayBuffer on sample-lantern-marker.glb
    const parsed = loader.parseGlbArrayBuffer(mock.THREE, sampleAb);
    assert.equal(parsed.ok, true, `parseGlbArrayBuffer failed: ${parsed.error}`);
    assert.ok(parsed.group && parsed.group.userData.isTorchLabsGlb === true);
    assert.equal(parsed.meshes.length, 1);
    assert.equal(parsed.stats.triangleCount, 14);
    assert.equal(parsed.stats.materialCount, 1);
    const mesh = parsed.meshes[0];
    assert.ok(mesh.geometry.attributes.position && mesh.geometry.attributes.position.count === 10);
    assert.ok(mesh.geometry.attributes.normal && mesh.geometry.attributes.normal.count === 10);
    assert.ok(mesh.geometry.attributes.uv && mesh.geometry.attributes.uv.count === 10);
    assert.ok(mesh.geometry.index && mesh.geometry.index.count === 42);
    assert.equal(mock.geos.size, 1);
    assert.equal(mock.mats.size, 1);

    // Deterministic & idempotent .dispose()
    parsed.dispose();
    parsed.dispose();
    assert.equal(mock.geos.size, 0, 'dispose() must free all BufferGeometries');
    assert.equal(mock.mats.size, 0, 'dispose() must free all Materials');

    // 2b. Successful loadTorchLabsLandmark when slot enabled + valid .glb served
    const enabledManifest = {
        budgets: { ...TORCHLABS_GLB_BUDGETS },
        slots: [
            { slug: 'harbor_chapel', label: 'Harbor Chapel', targetScale: 1.25, maxTriangles: 8000, enabled: true, file: 'sample-lantern-marker.glb' },
            { slug: 'nipa_cottage', label: 'Nipa Cottage', targetScale: 1.0, maxTriangles: 6000, enabled: false, file: null }
        ]
    };
    const okLoaded = await loader.loadTorchLabsLandmark(mock.THREE, {
        slotSlug: 'harbor_chapel',
        manifest: enabledManifest,
        graphicsMode: 'standard',
        fetchFn: async () => ({
            ok: true,
            status: 200,
            headers: { get: () => String(sampleAb.byteLength) },
            arrayBuffer: async () => sampleAb
        }),
        fallbackBuilder: () => { throw new Error('Should not invoke fallback on valid GLB'); }
    });
    assert.equal(okLoaded.source, 'glb');
    assert.equal(okLoaded.fallbackReason, null);
    assert.equal(okLoaded.group.scale.x, 1.25);
    assert.equal(okLoaded.stats.triangleCount, 14);
    okLoaded.dispose();
    assert.equal(mock.geos.size, 0);
    assert.equal(mock.mats.size, 0);

    // 2c. Automatic Procedural Fallback on: disabled slot, eco mode (zero fetches), 404 missing file, invalid buffer
    const fallbackLog = [];
    const makeFallback = () => {
        const g = new mock.THREE.Group();
        g.userData.isProceduralFallback = true;
        return g;
    };

    // Disabled slot
    let fetchCalls = 0;
    const disabledRes = await loader.loadTorchLabsLandmark(mock.THREE, {
        slotSlug: 'nipa_cottage',
        manifest: enabledManifest,
        graphicsMode: 'standard',
        fetchFn: async () => { fetchCalls += 1; return { ok: false, status: 404 }; },
        fallbackBuilder: makeFallback,
        onFallback: (info) => fallbackLog.push(info.reason)
    });
    assert.equal(disabledRes.source, 'procedural');
    assert.equal(disabledRes.fallbackReason, 'slot_disabled');
    assert.equal(disabledRes.group.userData.isProceduralFallback, true);
    assert.equal(fetchCalls, 0, 'Disabled slot must trigger zero network fetches');

    // Eco mode (zero fetches!)
    const ecoRes = await loader.loadTorchLabsLandmark(mock.THREE, {
        slotSlug: 'harbor_chapel',
        manifest: enabledManifest,
        graphicsMode: 'eco',
        fetchFn: async () => { fetchCalls += 1; return { ok: true, arrayBuffer: async () => sampleAb }; },
        fallbackBuilder: makeFallback,
        onFallback: (info) => fallbackLog.push(info.reason)
    });
    assert.equal(ecoRes.source, 'procedural');
    assert.equal(ecoRes.fallbackReason, 'eco_mode');
    assert.equal(fetchCalls, 0, 'Eco mode must skip network fetches and immediately use procedural fallback');

    // Missing file (404)
    const missingRes = await loader.loadTorchLabsLandmark(mock.THREE, {
        slotSlug: 'harbor_chapel',
        manifest: enabledManifest,
        graphicsMode: 'standard',
        fetchFn: async () => ({ ok: false, status: 404 }),
        fallbackBuilder: makeFallback,
        onFallback: (info) => fallbackLog.push(info.reason)
    });
    assert.equal(missingRes.source, 'procedural');
    assert.equal(missingRes.fallbackReason, 'fetch_failed');

    // Corrupt / invalid binary buffer
    const corruptBuf = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C]).buffer;
    const corruptRes = await loader.loadTorchLabsLandmark(mock.THREE, {
        slotSlug: 'harbor_chapel',
        manifest: enabledManifest,
        graphicsMode: 'standard',
        fetchFn: async () => ({ ok: true, status: 200, arrayBuffer: async () => corruptBuf }),
        fallbackBuilder: makeFallback,
        onFallback: (info) => fallbackLog.push(info.reason)
    });
    assert.equal(corruptRes.source, 'procedural');
    assert.equal(corruptRes.fallbackReason, 'validation_failed');

    // Path traversal filename guard
    const traversalManifest = {
        budgets: { ...TORCHLABS_GLB_BUDGETS },
        slots: [{ slug: 'harbor_chapel', enabled: true, file: '../../secret.glb' }]
    };
    const travRes = await loader.loadTorchLabsLandmark(mock.THREE, {
        slotSlug: 'harbor_chapel',
        manifest: traversalManifest,
        graphicsMode: 'standard',
        fetchFn: async () => { fetchCalls += 1; return { ok: true, arrayBuffer: async () => sampleAb }; },
        fallbackBuilder: makeFallback,
        onFallback: (info) => fallbackLog.push(info.reason)
    });
    assert.equal(travRes.source, 'procedural');
    assert.equal(travRes.fallbackReason, 'invalid_file_name');
    assert.equal(fetchCalls, 0);

    assert.deepEqual(fallbackLog, ['slot_disabled', 'eco_mode', 'fetch_failed', 'validation_failed', 'invalid_file_name']);
});

// =========================================================================
// 3. LEADER API RBAC, UI TAB, CONTRIBUTOR GUIDE, 31 TABLES & v227 PARITY
// =========================================================================
test('v227 — 3. Leader API RBAC (401/403/200), UI Inspector Tab, Contributor Guide, Exact 31 Tables & fog-portal-v240 Parity', async () => {
    // 3a. Live Express + SQLite RBAC test for GET /api/koinonia/torchlabs/assets
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v227-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'v227.sqlite'));
    let httpServer = null;
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await runSql(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, meeting_schedule TEXT, venue TEXT, group_type TEXT, games_enabled INTEGER, created_at TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);

        // Exact 31 koinonia_* SQLite tables (ZERO new tables!)
        const tables = await allSql(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC");
        assert.equal(tables.length, 31, `Expected exact 31 koinonia_* tables, found ${tables.length}`);

        const app = express();
        app.use(express.json());
        const usersByToken = new Map([
            ['member-tok', { userId: 10, youthId: 10, username: 'member', role: 'member', permissions: [] }],
            ['leader-tok', { userId: 1, youthId: 1, username: 'admin', role: 'superadmin', isSuperAdmin: true, permissions: ['manage_koinonia_features'] }]
        ]);
        const requireAuth = (req, res, next) => {
            const m = String(req.headers.cookie || '').match(/sid=([^;]+)/);
            const auth = m ? usersByToken.get(m[1]) : null;
            if (!auth) return res.status(401).json({ ok: false, error: 'Auth required' });
            req.auth = auth;
            return next();
        };
        mountKoinoniaRoutes(app, { db, requireAuth, getManilaTime: () => '2026-12-30 18:00:00' });

        httpServer = http.createServer(app);
        await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
        const baseUrl = `http://127.0.0.1:${httpServer.address().port}`;

        // 401 unauthenticated
        const unauthRes = await httpJson(baseUrl, 'GET', '/api/koinonia/torchlabs/assets');
        assert.equal(unauthRes.status, 401);

        // 403 ordinary member
        const memberRes = await httpJson(baseUrl, 'GET', '/api/koinonia/torchlabs/assets', {
            headers: { Cookie: 'sid=member-tok' }
        });
        assert.equal(memberRes.status, 403);
        assert.equal(memberRes.json.code, 'FORBIDDEN');

        // 200 authorized leader
        const leaderRes = await httpJson(baseUrl, 'GET', '/api/koinonia/torchlabs/assets', {
            headers: { Cookie: 'sid=leader-tok' }
        });
        assert.equal(leaderRes.status, 200);
        assert.ok(String(leaderRes.headers['cache-control'] || '').includes('no-store'));
        assert.equal(leaderRes.json.ok, true);
        assert.equal(leaderRes.json.budgets.maxFileBytes, 358400);
        assert.equal(leaderRes.json.budgets.maxTriangles, 8000);
        assert.equal(leaderRes.json.slots.length, 7);
        assert.ok(leaderRes.json.slots.every((s) => s.status === 'procedural_storybook'));
        const sampleFileEntry = leaderRes.json.files.find((f) => f.fileName === 'sample-lantern-marker.glb');
        assert.ok(sampleFileEntry, 'API must report validated sample-lantern-marker.glb');
        assert.equal(sampleFileEntry.ok, true);
        assert.equal(sampleFileEntry.stats.triangleCount, 14);
    } finally {
        if (httpServer) await new Promise((r) => httpServer.close(r));
        await new Promise((r) => db.close(() => r()));
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 3b. Contributor Guide exists with key onboarding sections
    const guidePath = path.join(ROOT, 'docs', 'TORCHLABS_3D_CONTRIBUTOR_GUIDE.md');
    assert.ok(fs.existsSync(guidePath), 'docs/TORCHLABS_3D_CONTRIBUTOR_GUIDE.md must exist');
    const guide = fs.readFileSync(guidePath, 'utf8');
    assert.ok(guide.includes('Storybook'), 'Guide must describe Storybook art palette');
    assert.ok(guide.includes('350 KB') && guide.includes('8,000'), 'Guide must state mobile KB & triangle budgets');
    assert.ok(guide.includes('validate-torchlabs-glb.js'), 'Guide must document CLI validator command');
    assert.ok(guide.includes('+Y Up') && guide.includes('512'), 'Guide must document Blender export settings');

    // 3c. Leader Controls 🎨 3D Assets UI tab & Main Island hook wiring
    const ehJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const wmJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
    const obbyJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');

    assert.ok(ehJs.includes('🎨 3D Assets'), 'Leader Controls must include 🎨 3D Assets tab');
    assert.ok(ehJs.includes('/api/koinonia/torchlabs/assets'), 'ember-haven-3d.js must fetch /api/koinonia/torchlabs/assets');
    assert.ok(ehJs.includes('data-eh-copy-glb-cli="1"'), '3D Assets tab must provide delegated copy CLI button');
    assert.ok(ehJs.includes('mountTorchLabsGlbOverrides'), 'ember-haven-3d.js must invoke mountTorchLabsGlbOverrides');
    assert.ok(ehJs.includes("from './koinonia-glb-loader.js?v=240'"), 'ember-haven-3d.js must import koinonia-glb-loader.js?v=240');
    assert.ok(wmJs.includes('export function mountTorchLabsGlbOverrides'), 'koinonia-world-map.js must export mountTorchLabsGlbOverrides');

    // Exact 3 top-level ESM imports preserved in koinonia-obby-core.js
    const obbyImports = obbyJs.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm) || [];
    assert.equal(obbyImports.length, 3, `Expected exact 3 top-level ESM imports in koinonia-obby-core.js, found ${obbyImports.length}`);

    // 3d. Release v227 SW, FAQ, HTML, CSS guardrails & zero stale ?v=226
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v240';"), 'SW must use fog-portal-v240');
    assert.ok(sw.includes("'/js/koinonia-glb-loader.js?v=240'"), 'SW must precache /js/koinonia-glb-loader.js?v=240');
    assert.equal(sw.includes('?v=226'), false, 'SW must have zero stale ?v=226 refs');
    assert.equal(indexHtml.includes('?v=226'), false, 'index.html must have zero stale ?v=226 refs');
    assert.equal(playHtml.includes('?v=226'), false, 'play.html must have zero stale ?v=226 refs');
    assert.equal(playJoinHtml.includes('?v=226'), false, 'play-join.html must have zero stale ?v=226 refs');

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=226'), false, `public/js/${f} must not contain stale ?v=226`);
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must NOT set preserveDrawingBuffer: true`);
    }

    assert.equal(FAQ_ASSET_VERSION, '240');
    assert.ok(faqJs.includes('?v=240'));
    assert.ok(faqHtml.includes('Synced · v240'));
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must stay byte-synced with renderFaqPageHtml()');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape media query');

    // Verify directory scanner helper directly as well
    const scanned = scanTorchLabsAssetsDirectory();
    assert.equal(scanned.ok, true);
    assert.equal(scanned.slots.length, 7);
    assert.ok(scanned.files.some((f) => f.fileName === 'sample-lantern-marker.glb' && f.ok === true));
});
