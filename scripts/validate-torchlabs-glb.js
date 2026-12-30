#!/usr/bin/env node
'use strict';

/**
 * FOG Portal v227 — TorchLabs 3D .glb Mobile Budget Validator CLI
 * Usage:
 *   node scripts/validate-torchlabs-glb.js <path-to.glb> [--slot <slug>] [--json]
 */

const path = require('node:path');
const {
    validateGlbFile,
    readTorchLabsManifest
} = require(path.join(__dirname, '..', 'lib', 'koinonia-glb-validator'));

function parseArgs(argv) {
    const args = { filePath: null, slot: null, json: false };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--json') {
            args.json = true;
        } else if (arg === '--slot' && argv[i + 1]) {
            args.slot = String(argv[i + 1]).trim();
            i += 1;
        } else if (!arg.startsWith('-') && !args.filePath) {
            args.filePath = arg;
        }
    }
    return args;
}

function main() {
    const parsed = parseArgs(process.argv.slice(2));
    if (!parsed.filePath) {
        console.error('Usage: node scripts/validate-torchlabs-glb.js <path-to.glb> [--slot <slug>] [--json]');
        process.exit(1);
    }

    const manifestPath = path.join(__dirname, '..', 'public', 'models', 'torchlabs', 'manifest.json');
    const manifest = readTorchLabsManifest(manifestPath);
    const opts = { budgets: { ...manifest.budgets } };

    let slotMeta = null;
    if (parsed.slot) {
        slotMeta = manifest.slots.find((s) => s.slug === parsed.slot) || null;
        if (!slotMeta) {
            console.error(`Unknown slot "${parsed.slot}". Whitelisted slots: ${manifest.slots.map((s) => s.slug).join(', ')}`);
            process.exit(1);
        }
        opts.maxTriangles = slotMeta.maxTriangles;
    }

    const result = validateGlbFile(parsed.filePath, opts);

    if (parsed.json) {
        console.log(JSON.stringify({
            file: path.basename(parsed.filePath),
            slot: slotMeta ? slotMeta.slug : null,
            budgets: opts.budgets,
            ...result
        }, null, 2));
        process.exit(result.ok ? 0 : 1);
    }

    const kb = (result.stats.fileBytes / 1024).toFixed(2);
    const maxKb = (opts.budgets.maxFileBytes / 1024).toFixed(0);
    const maxTris = opts.maxTriangles || opts.budgets.maxTriangles;

    console.log(`\nTorchLabs 3D Asset Validator — ${path.basename(parsed.filePath)}`);
    if (slotMeta) {
        console.log(`Target Slot : ${slotMeta.label} (${slotMeta.slug})`);
    }
    console.log(`Status      : ${result.ok ? 'PASS (Mobile-Safe)' : 'FAIL (Budget / Validation Violation)'}`);
    console.log(`File Size   : ${kb} KB / ${maxKb} KB (${result.stats.fileBytes} bytes)`);
    console.log(`Triangles   : ${result.stats.triangleCount} / ${maxTris}`);
    console.log(`Materials   : ${result.stats.materialCount} / ${opts.budgets.maxMaterials}`);
    console.log(`Meshes/Nodes: ${result.stats.meshCount} meshes (${opts.budgets.maxMeshes} max), ${result.stats.nodeCount} nodes (${opts.budgets.maxNodes} max)`);
    if (result.stats.maxTextureDimensionFound > 0) {
        console.log(`Max Texture : ${result.stats.maxTextureDimensionFound}px / ${opts.budgets.maxTextureDimension}px`);
    }

    if (result.warnings.length > 0) {
        console.log('\nWarnings:');
        for (const w of result.warnings) console.log(`  - ${w}`);
    }
    if (result.errors.length > 0) {
        console.log('\nErrors:');
        for (const e of result.errors) console.log(`  - ${e}`);
    }
    console.log('');
    process.exit(result.ok ? 0 : 1);
}

main();
