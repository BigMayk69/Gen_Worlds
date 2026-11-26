# Prompt Engineering Iteration Log

This document records the systematic evolution of prompts from the Milestone 1 baseline (`v0`) to the final RAG-grounded iterative pipeline (`v3`).

---

## Iteration 0 — `v0_baseline.txt` (Milestone 1 Baseline)
**Prompt:**
```text
Construct a 3D world that is placed in a medieval village in peace. There should be stone houses, wooden bridge, trees, river, mountains in the back, and a clear day sky.
```
**Observed Failure Modes:**
1. **Unstructured Output:** Raw zero-shot LLMs return descriptive prose rather than machine-readable coordinates or JSON scene graphs.
2. **Hallucinated Asset Names:** Without an asset catalog, models invent non-existent mesh names (`medieval_bakery_v2`, `oak_sapling_large`).
3. **Spatial Incoherence:** Bridges appear away from rivers; houses spawn inside water channels; mountains clip into the play area.

---

## Iteration 1 — `v1_structured_fewshot.txt` (Few-Shot JSON Compiler)
**Techniques Added:**
- Role framing (`3D Game World Architect`)
- Explicit JSON-only output instruction
- Coordinate bounds (`[-60, 60]`)
- One-shot Desert Oasis example demonstrating desired JSON shape

**Remaining Gaps:**
- Without RAG grounding, unseen biomes/assets still drift outside supported 3D renderer primitives.
- Complex prompts with multiple constraints (bridge + river + rear mountains) sometimes omit elements or violate water clearance.

---

## Iteration 2 — `v2_cot_rag_grounded.txt` (CoT + RAG + Spatial Critic)
**Techniques Added:**
1. **Dynamic RAG Context Injection**: Top-2 biomes, top-8 assets (with exact `footprint_radius` and `avoid_water` flags), and all 6 spatial rules retrieved via TF-IDF cosine similarity.
2. **Closed Asset Vocabulary**: `allowed_asset_ids` list prevents unrenderable asset hallucinations.
3. **4-Step Chain-of-Thought (`reasoning`)**: Forces the model to classify biome/sky, extract nouns, map to asset IDs, and verify spatial coordinates before emitting `entities`.
4. **Prompt Correspondence Array**: Forces explicit accountability for every requested phrase (directly addressing Milestone 1 mentor feedback).
5. **Post-Compilation Spatial Critic (`enforce_spatial_constraints`)**: Deterministic verifier guarantees 0% water overlaps and aligned bridges.

---

## Iteration 3 — `v3_iterative_refinement.txt` (Conversational World Editing)
**Techniques Added:**
- Injects `current_scene_json` + new RAG chunks for the follow-up instruction.
- Instructs preservation of untouched entities while applying additions, removals, or sky/mood changes, followed by spatial re-validation.
