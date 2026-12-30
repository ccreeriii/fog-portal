# TorchLabs 3D Artist & Builder Contributor Guide (Blender → Koinonia)

Welcome to **TorchLabs**, the volunteer 3D creative studio for **Koinonia Island**!
This guide walks you through modeling, optimizing, exporting, validating, and submitting lightweight **`.glb` (Binary glTF 2.0)** hero landmarks that run at a smooth **60 FPS on everyday mobile phones** — with automatic procedural fallback so the island never breaks.

---

## 1. Koinonia Storybook Art Direction & Color Palette

Koinonia uses a warm, sunlit **Filipino coastal Storybook 3D** look (stylized low-poly geometry, readable silhouettes, crisp lighting, zero grimdark or hyper-realistic grime):

| Surface / Accent | Hex Swatches | Material Feel |
| :--- | :--- | :--- |
| **Warm Golden Sand & Plaster** | `#FFF7E6`, `#EAD2A2`, `#E7DDD1` | Matte (`Roughness 0.85–0.92`, `Metallic 0.0`) |
| **Terracotta & Sunset Coral** | `#EA580C`, `#C2410C`, `#D97706` | Warm roof tiles, banners, trims (`Roughness 0.70–0.85`) |
| **Tropical Teal & Harbor Water** | `#0D9488`, `#0EA5E9`, `#38BDF8` | Coastal shutters, painted trim, lanterns (`Roughness 0.35–0.60`) |
| **Sunlit Timber & Nipa Thatch** | `#9A6B44`, `#8A4E24`, `#6B4423` | Planks, docks, pillars, nipa roofs (`Roughness 0.82–0.90`) |
| **Sunlit Meadow & Palms** | `#52B862`, `#5EA363`, `#22C55E` | Foliage accents (`Roughness 0.78–0.86`) |
| **Warm Lantern Glow** | `#FEF08A`, `#FDBA74`, `#F59E0B` | Subtle emissive windows/lanterns (`Emissive Strength <= 1.0`) |

**Modeling Tips:**
- Favor **flat/stylized bevels and clean silhouettes** over tiny sub-millimeter details.
- Use **solid vertex/material color blocks** or tiny **256×256 / 512×512** hand-painted/flat textures rather than 2K/4K photo textures.
- Never place external text, watermarks, or personal names on textures.

---

## 2. Hard Mobile 60 FPS Budgets (Automatically Enforced)

Every `.glb` placed in `public/models/torchlabs/` is validated both offline (CLI) and at runtime by Koinonia's zero-CDN loader (`public/js/koinonia-glb-loader.js`):

| Budget Rule | Hard Limit | Why It Matters |
| :--- | :--- | :--- |
| **File Format** | **`.glb` only** (glTF 2.0 binary) | Single self-contained file; zero external `.bin` or image URLs |
| **Max File Size** | **`<= 350 KB`** (`358,400 bytes`) | Fast load on 3G/4G mobile data & small Service Worker footprint |
| **Max Triangles** | **`<= 8,000` tris** (slot caps 5k–8k) | Keeps budget Android & iPhone GPUs locked at 60 FPS |
| **Max Materials** | **`<= 6` materials** | Minimizes WebGL draw calls and shader switches |
| **Max Texture Size** | **`<= 512 × 512 px`** (embedded PNG/JPEG) | Prevents mobile WebGL VRAM spikes and context loss |
| **Max Meshes / Nodes** | **`<= 32` meshes / `<= 64` nodes** | Keeps scene graph traversal lightweight |
| **External URIs / Scripts** | **Forbidden (`allowExternalUris: false`)** | 100% self-hosted, offline-safe, zero CDN dependencies |
| **Compression** | **Uncompressed standard glTF 2.0** | Do **not** enable Draco, Meshopt, or KTX2/Basis (zero external WASM decoders) |

---

## 3. Whitelisted Landmark Slots (`public/models/torchlabs/manifest.json`)

Only whitelisted slots in `public/models/torchlabs/manifest.json` can be swapped on Main Island:

| Slot Slug | Landmark Label | Target District | Max Triangles | Default |
| :--- | :--- | :--- | ---: | :--- |
| `harbor_chapel` | Harbor Chapel | `ministry_harbor` | 8,000 | Procedural Storybook |
| `coastal_lighthouse` | Coastal Lighthouse | `outreach_lighthouse` | 8,000 | Procedural Storybook |
| `nipa_cottage` | Nipa Cottage | `youth_hangout_cove` | 6,000 | Procedural Storybook |
| `sports_pavilion` | Sports Pavilion | `sports-fest-grounds` | 8,000 | Procedural Storybook |
| `campfire_hearth` | Campfire Hearth | `home_sanctuary` | 6,000 | Procedural Storybook |
| `harbor_sailboat` | Harbor Sailboat | `alpha_youth_pier` | 5,000 | Procedural Storybook |
| `welcome_arch` | Welcome Arch | `saturday_gig_plaza` | 6,000 | Procedural Storybook |

> **Automatic Procedural Fallback Guarantee:** If a slot is `enabled: false`, a `.glb` file is missing/404, the user is offline or in **Eco Graphics Mode**, or a model exceeds any budget, Koinonia automatically and silently renders the built-in `v225` Storybook procedural landmark with zero crashes.

---

## 4. Exact Blender Export Settings (glTF 2.0 `.glb`)

Before exporting from Blender (3.6+ / 4.x):

1. **Units & Scale:** Work at **1 Blender unit = 1 meter**. Keep building footprints proportional to Koinonia's island scale (~3–6 meters wide).
2. **Origin at Ground Center (`y = 0` in Three.js / `z = 0` in Blender):** Place the model's resting base centered at `(0, 0, 0)` so it sits flush on the island grass without floating or sinking.
3. **Apply Transforms:** Select all objects → press **`Ctrl + A` → All Transforms** (Scale = `1, 1, 1`, Rotation = `0, 0, 0`).
4. **Clean Up:** Delete default **Camera** and **Lights**, remove unused materials (`File → Clean Up → Unused Data-Blocks`), and verify face orientation (no inverted normals).
5. **Materials:** Use **Principled BSDF** with Base Color (solid color or embedded `<= 512px` PNG/JPEG), Roughness, Metallic, and optional Emission. Avoid procedural Blender-only shader nodes (Noise/Musgrave) unless baked into a `<= 512px` image.
6. **Export (`File → Export → glTF 2.0 (.glb/.gltf)`):**
   - **Format:** `glTF Binary (.glb)`
   - **Include:** Check `Selected Objects` (or visible meshes only); **uncheck** `Cameras` and `Punctual Lights`
   - **Transform:** Check **`+Y Up`**
   - **Data → Mesh:** Check **`Apply Modifiers`**, **`UVs`**, **`Normals`**; **uncheck `Compression` (Draco)**
   - **Data → Material:** `Export` (Images: `Automatic` or `JPEG` for smaller file size, max `512px`)

---

## 5. Validate Locally Before Submitting

Drop your exported file into `public/models/torchlabs/` (lowercase letters, numbers, dashes only — e.g. `harbor-chapel.glb`) and run the built-in validator CLI from the repository root:

```bash
node scripts/validate-torchlabs-glb.js public/models/torchlabs/your-model.glb
```

To check against a specific slot's triangle limit (e.g. `nipa_cottage` at 6,000 tris):

```bash
node scripts/validate-torchlabs-glb.js public/models/torchlabs/nipa-cottage.glb --slot nipa_cottage
```

You should see **`Status : PASS (Mobile-Safe)`** with exact KB, triangle, material, mesh, and node counts.

You can also verify the included sample fixture anytime:

```bash
node scripts/validate-torchlabs-glb.js public/models/torchlabs/sample-lantern-marker.glb
```

---

## 6. Leader Inspection & PR Testing Checklist

Before opening a Pull Request to enable a landmark slot:

- [ ] `node scripts/validate-torchlabs-glb.js public/models/torchlabs/<your-file>.glb --slot <slot_slug>` exits `0` (**PASS**)
- [ ] File size is **`<= 350 KB`**, triangles within slot budget, materials **`<= 6`**, textures **`<= 512px`**
- [ ] Origin sits cleanly at ground center (`y = 0`) with `+Y Up` and applied transforms
- [ ] If enabling live in `public/models/torchlabs/manifest.json`, set `"enabled": true` and `"file": "<your-file>.glb"` for that single slot only
- [ ] Leaders can inspect live status, KB, and triangle counts inside **Koinonia → Leader Controls → 🎨 3D Assets**
- [ ] Run automated verification: `node --test test/v227-torchlabs-glb-asset-pipeline.test.js` (0 failures)
