# System Architecture — Generative Worlds

## 1. End-to-End Pipeline

```text
User Text Prompt
       │
       ▼
[1. RAG Retriever (src/generative_worlds/rag.py)]
   • Queries knowledge_base/biomes.json (8 biomes)
   • Queries knowledge_base/assets.json (34 3D assets, including animated characters & creatures)
   • Queries knowledge_base/spatial_rules.json (6 spatial constraints)
   • TF-IDF bigrams + cosine similarity + alias boost
       │
       ▼
[2. Prompt Template Assembler (prompts/v2_cot_rag_grounded.txt)]
   • Injects retrieved RAG chunks + allowed_asset_ids
   • Enforces 4-step Chain-of-Thought + strict JSON Scene Graph schema
       │
       ▼
[3. Model Execution Layer (src/generative_worlds/llm_providers.py)]
   • Gemini API (GEMINI_API_KEY)
   • Open-Source Ollama (Llama / Mistral) or OpenAI-compatible
   • Deterministic RAG-Spatial Compiler (zero-dependency offline fallback)
       │
       ▼
[4. Spatial Critic & Schema Validator (src/generative_worlds/schema.py)]
   • Validates required keys, biome IDs, sky presets, asset grounding
   • Aligns bridges perpendicularly over water channels (z = z_center)
   • Enforces dry-ground river clearance & resolves pairwise collisions
   • Computes Fidelity Score (prompt-element recall) & Spatial Coherence
       │
       ▼
[5. Interactive 3D WebGL Studio (web/world_renderer.js)]
   • Procedural Three.js geometry for 34 asset types with hierarchical limb/wing/tail animations
   • Dynamic PBR terrain, animated shader water with foam & specular glitter, rear mountains
   • Live animated characters (patrolling villagers, knights, seagulls, dolphins, dogs, airships)
   • Manual "Add Animated Entity" UI toolbar + Click-to-Place 3D Raycasting
   • Dynamic terrain, animated river/lava/ocean, rear/perimeter mountains
   • Sky dome, directional shadows, ambient particles, WASD + Orbit controls
   • Canvas 2.5D fallback if WebGL/CDN is unavailable
```

## 2. Canonical Scene Graph Schema

Every compiled world conforms to this JSON structure:

| Field | Type | Description |
| :--- | :--- | :--- |
| `reasoning` | `string[]` | 4-step Chain-of-Thought compilation trace |
| `title` | `string` | Human-readable world name |
| `biome` | `string` | Grounded biome ID from `biomes.json` |
| `sky_preset` | `enum` | `clear_day`, `golden_sunset`, `neon_night`, `twilight_aurora`, `crisp_winter`, `ember_dusk`, `celestial_dawn` |
| `terrain` | `object` | `{style, ground_color, secondary_color, roughness}` |
| `water` | `object` | `{enabled, kind, z_center, width}` |
| `mountains` | `object` | `{enabled, position, height, snow_caps}` |
| `ambient_particles` | `enum` | `leaves`, `fireflies`, `snow`, `rain`, `embers`, `dust`, `none` |
| `entities` | `object[]` | Array of `{id, type, label, x, z, rotation_y, scale, source_phrase}` |
| `player_spawn` | `object` | `{x, y, z, look_at}` safe starting camera/avatar point |
| `prompt_correspondence` | `object[]` | 1-to-1 mapping of requested phrases to generated elements |

## 3. Spatial Constraint Solver Rules
1. **River-Bridge Alignment**: When `water.kind` is a linear channel (`river`, `canal`, `lava_river`, `frozen_river`), any bridge entity (`wooden_bridge`, `stone_bridge`, `bridge_metal`) is locked to `z = water.z_center` with `rotation_y = 0.0`.
2. **Dry-Ground Water Clearance**: Assets with `avoid_water: true` are pushed outside `half_water + footprint_radius * 0.75 + 1.5` units from water edges.
3. **Collision Avoidance**: Pairwise Euclidean distances between entities are enforced to exceed `(r_i + r_j) * 0.85` within bounds `[-62, 62]`.
4. **Horizon Framing**: Background mountains (`mountains.position == "back"`) are placed along `z <= -68` so they frame the scene without blocking navigation.
