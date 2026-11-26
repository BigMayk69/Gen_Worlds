# Generative Worlds: Prompt-Engineered Interactive 3D Game World Synthesis

**Course:** Prompt Engineering (`SCSE4041`) — Mini-Project Report  
**Project Title:** Generative Worlds — Players Can Generate Game Worlds by Writing Prompts  
**Problem Source:** Self-Defined (Inspired by interactive games and recent neural world models)  
**Team Details:** `[Team Name]` · `[Team Leader & Members — Fill Before Submission]`

---

## Abstract

Creating interactive 3D virtual worlds traditionally requires specialized expertise in 3D modeling, shaders, level layout, and game engines such as Blender, Unity, or Unreal Engine. While frontier research systems such as Google DeepMind's **Genie 3** and NVIDIA Research's **Project Lyra / Lyra 2.0** demonstrate prompt-driven 3D world generation, they remain high-compute research systems inaccessible to everyday students, indie creators, and non-technical users. **Generative Worlds** bridges this usability gap through a structured **Prompt Engineering + Retrieval-Augmented Generation (RAG) + Spatial Critic** pipeline that compiles natural-language descriptions directly into deterministic, spatially coherent, interactive 3D WebGL game worlds. Across a 10-world ablation benchmark (`benchmarks/eval_prompts.json`), upgrading from a naive zero-shot baseline (`v0_baseline`) to our CoT + RAG + Spatial Critic pipeline (`v2_cot_rag`) improves strict JSON schema validity from **0.0% to 100.0%**, raises average prompt-to-world fidelity from **25.3% to 100.0%**, and achieves **94.6%** spatial coherence while rendering explorable Three.js worlds in real time.

---

## 1. Problem Identification & Real-World Context

### 1.1 Real-World Problem
Building virtual 3D worlds requires steep technical skills (geometry, UV mapping, lighting, collision physics), specialized software, and significant development time. This excludes students, educators, hobbyists, and game designers who want to rapidly prototype or explore a scene simply by describing it in natural language.

### 1.2 Background & Research Context
Recent advances in generative AI and world models—such as NVIDIA Research's [Project Lyra](https://nv-tlabs.github.io/Project-Lyra/) and Google DeepMind's Genie 3—show that text prompts can drive interactive 3D scene synthesis. However, pure end-to-end neural world models demand massive GPU clusters and offer limited structural control or object-level correspondence. By combining **prompt engineering**, **RAG grounding over procedural 3D assets**, and **spatial constraint validation**, lightweight language models (Gemini, Llama/Mistral) can compile user prompts into structured Scene Graphs rendered smoothly inside any standard browser.

### 1.3 Affected Stakeholders
- **Students & Beginners:** Learning game design or storytelling without prior 3D modeling experience.
- **Game Programmers & Level Designers:** Needing rapid gray-box / vertical-slice world prototyping from text briefs.
- **Artists & Indie Creators:** Iterating quickly on atmosphere, biomes, and spatial compositions.

---

## 2. Existing Solutions & Identified Gap

| System / Approach | Capabilities | Remaining Gap Addressed by Generative Worlds |
| :--- | :--- | :--- |
| **Traditional 3D Engines (Unity, Unreal, Blender)** | Full control, photorealistic rendering | High learning curve; requires manual modeling, scripting, and asset placement. |
| **Google DeepMind Genie 3 / NVIDIA Lyra 2.0** | Prompt-driven neural world simulation | High-level research software; closed/heavy compute; lacks simple editable scene graphs for novices. |
| **Naive Zero-Shot LLM Prompting (`v0`)** | Generates descriptive text ideas | Produces unrenderable prose, hallucinated asset names, and overlapping/water-clipped objects. |
| **Generative Worlds (Ours)** | **Prompt -> RAG -> Validated 3D WebGL** | Lightweight, browser-native, zero-modeling UX with verifiable **1-to-1 prompt correspondence** and live iterative editing (`v3`). |

---

## 3. Mentor Feedback & Design Principles

During Milestone 1 review, our mentor/professor highlighted two critical requirements:
1. **Keep the User Experience Simple:** Users should not face complex CAD/engine controls—just a clean natural-language prompt input, quick presets, and immediate 3D exploration (`WASD`/mouse orbit).
2. **Ensure Clear Prompt-to-World Correspondence:** Every item requested in the prompt must visibly and accurately appear in the generated world.

To operationalize this feedback directly in software:
- We built a clean studio UI ([web/index.html](file:///c:/Users/ASUS/Downloads/Prompt%20Project/web/index.html)) centered on the 3D viewport.
- We added an explicit **`prompt_correspondence`** verification pass (`evaluate_prompt_fidelity` in [src/generative_worlds/compiler.py](file:///c:/Users/ASUS/Downloads/Prompt%20Project/src/generative_worlds/compiler.py)) that displays a live **Prompt-to-World Checklist** and **Fidelity Score** in the side panel.

---

## 4. System Architecture & Technology Stack

Detailed diagrams and schema specifications are documented in [docs/ARCHITECTURE.md](file:///c:/Users/ASUS/Downloads/Prompt%20Project/docs/ARCHITECTURE.md).

### 4.1 Core Components
1. **Curated RAG Knowledge Base (`knowledge_base/`):**
   - `biomes.json`: 8 rich biomes (`medieval_village`, `cyberpunk_city`, `enchanted_forest`, `desert_oasis`, `alpine_outpost`, `volcanic_citadel`, `coastal_harbor`, `floating_sky_islands`).
   - `assets.json`: 28 procedural 3D assets with aliases, `footprint_radius`, `avoid_water` flags, and placement rules.
   - `spatial_rules.json`: 6 explicit layout and composition rules (e.g., bridge-to-water alignment, dry-ground clearance, rear mountain framing).
2. **TF-IDF RAG Retriever (`src/generative_worlds/rag.py`):**
   - Uses `scikit-learn`'s `TfidfVectorizer` (1–2 n-grams) + cosine similarity with exact-alias boosting to retrieve top-2 biomes, top-8 assets, and spatial rules for every prompt.
3. **Multi-Provider LLM Layer (`src/generative_worlds/llm_providers.py`):**
   - Supports **Google Gemini API** (`GEMINI_API_KEY`), **Open-Source Models** via Ollama (`Llama`, `Mistral`) or OpenAI-compatible APIs, and a built-in **Deterministic RAG-Spatial Compiler** so the system runs offline with zero external setup.
4. **Spatial Critic & Validator (`src/generative_worlds/schema.py`):**
   - Validates JSON schema conformance (`validate_scene_schema`), repairs river/ocean overlaps and bridge orientation (`enforce_spatial_constraints`), and scores spatial coherence (`check_spatial_coherence`).
5. **Interactive 3D WebGL Renderer (`web/world_renderer.js`):**
   - Renders procedural Three.js geometry for all 28 assets, animated rivers/lava/oceans, horizon mountain ridges with snow caps, sky domes, fog, and ambient particle systems (fireflies, snow, rain, embers, leaves), with an automatic Canvas 2.5D fallback.
6. **No-Code Workflow Integration (`workflows/n8n_generative_worlds_workflow.json`):**
   - Importable **n8n** webhook-to-compiler pipeline validating Scene Graph outputs via conditional branching.

---

## 5. Prompt Engineering Methodology (`v0` → `v3`)

Full prompt templates reside in `prompts/` and iteration notes in [docs/PROMPT_ENGINEERING_LOG.md](file:///c:/Users/ASUS/Downloads/Prompt%20Project/docs/PROMPT_ENGINEERING_LOG.md).

| Version | Strategy | Key Prompt Engineering Techniques |
| :--- | :--- | :--- |
| **`v0_baseline.txt`** | Zero-Shot Baseline | Minimal instruction (`Construct a 3D world...`); demonstrates unstructured output & missing spatial rules. |
| **`v1_structured_fewshot.txt`** | Role + Few-Shot JSON | Assigns `3D Game World Architect` persona, strict JSON-only output, coordinate bounds, and a 1-shot Desert Oasis example. |
| **`v2_cot_rag_grounded.txt`** | CoT + RAG + Closed Vocabulary | Injects retrieved RAG biome/asset chunks, `allowed_asset_ids` grounding list, 4-step `reasoning` Chain-of-Thought, and `prompt_correspondence` schema. |
| **`v3_iterative_refinement.txt`** | Stateful World Editing | Passes current Scene Graph JSON + refinement instruction to add/remove objects or alter sky presets without breaking existing layout. |

### 5.1 Milestone 1 Baseline Case Study
- **Input Prompt:** *"Construct a 3D world that is placed in a medieval village in peace. There should be stone houses, wooden bridge, trees, river, mountains in the back, and a clear day sky."*
- **`v2_cot_rag` Output Behavior:**
  - Classifies biome as `medieval_village` and sky as `clear_day`.
  - Enables `water` (`kind: "river"`, `z_center: 0.0`, `width: 10.5`) and `mountains` (`enabled: true`, `position: "back"`).
  - Spawns stone houses (`stone_house`), broadleaf oak trees (`oak_tree`) on dry riverbanks, ambient path lanterns (`lantern`), and centers the `wooden_bridge` directly across the river at `(x=0.0, z=0.0, rotation_y=0.0)`.
  - Achieves **100% Prompt Fidelity (`1.0`)** and **100% Spatial Coherence (`1.0`)** with **0 schema errors**.

---

## 6. Quantitative Evaluation & Ablation Study

We evaluated all three generation strategies across the 10-prompt benchmark suite ([benchmarks/eval_prompts.json](file:///c:/Users/ASUS/Downloads/Prompt%20Project/benchmarks/eval_prompts.json)) spanning Medieval, Sci-Fi, Fantasy, Desert, Arctic, Volcanic, Maritime, and Minimal scenes (`python run_benchmark.py`).

| Prompt Strategy | Schema Validity Rate | Avg Prompt Fidelity | Avg Spatial Coherence | Avg Entities Spawned | Avg Latency (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`v0_baseline` (Zero-Shot)** | 0.0% | 25.3% | 92.8%* | 2.0 | 3.55 |
| **`v1_structured` (Few-Shot JSON)** | 100.0% | 82.6% | 34.0% | 9.2 | 3.71 |
| **`v2_cot_rag` (CoT + RAG + Critic)** | **100.0%** | **100.0%** | **94.6%** | **17.9** | 6.18 |

*\*Note: `v0_baseline` scores high spatial coherence only trivially because it spawns just 2 generic objects with no water channel enabled, failing 74.7% of requested prompt elements. `v1_structured` spawns more requested objects (82.6% fidelity) but suffers severe water overlaps and entity collisions (34.0% coherence) due to missing RAG rules and spatial validation. `v2_cot_rag` achieves both **100% schema validity** and **100% prompt fidelity** while maintaining **94.6% spatial coherence** across dense 18-entity worlds.*

![Prompt Strategy Ablation Chart](file:///c:/Users/ASUS/Downloads/Prompt%20Project/reports/figures/prompt_strategy_comparison.png)

---

## 7. Data Privacy & Ethical Considerations

In alignment with Milestone 1 guidelines:
- **Zero Personal/Sensitive Data:** Prompts describe purely fictional 3D scenes (biomes, trees, buildings, weather). No user PII, credentials, or personal documents are collected or stored.
- **Safety & Grounding:** Closing the asset vocabulary to curated `assets.json` IDs prevents arbitrary code execution or unsafe asset injection in the browser renderer.

---

## 8. Limitations & Future Scope

1. **Procedural Primitives vs. Custom Meshes:** Current 3D geometry is built from stylized Three.js primitives; future versions can map each `asset_id` to `.glb`/`.gltf` assets or AI-generated meshes.
2. **Terrain Elevation Physics:** Adding full A* pathfinding and heightmap collision for first-person avatar walking.
3. **Multi-Turn Memory:** Extending `v3` refinement with undo/redo history and multi-user collaborative world sharing.

---

## 9. Verification Summary

- **Automated Tests:** All 7 unit and HTTP handler tests in [tests/test_generative_worlds.py](file:///c:/Users/ASUS/Downloads/Prompt%20Project/tests/test_generative_worlds.py) passed (`Ran 7 tests in 0.195s - OK`).
- **Reproducible Benchmarks:** Generated [reports/benchmark_results.json](file:///c:/Users/ASUS/Downloads/Prompt%20Project/reports/benchmark_results.json) and [reports/figures/prompt_strategy_comparison.png](file:///c:/Users/ASUS/Downloads/Prompt%20Project/reports/figures/prompt_strategy_comparison.png) via `python run_benchmark.py`.

---

## References
1. NVIDIA Research — *Project Lyra: Generative 3D World Models*, https://nv-tlabs.github.io/Project-Lyra/
2. Google DeepMind — *Genie: Generative Interactive Environments*
3. Wei et al. (2022) — *Chain-of-Thought Prompting Elicits Reasoning in Large Language Models*
4. Lewis et al. (2020) — *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*
