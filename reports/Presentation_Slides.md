# Generative Worlds: Project Presentation Slide Deck Outline

**Course:** Prompt Engineering (`SCSE4041`)  
**Project:** Generative Worlds — Players Can Generate Game Worlds by Writing Prompts  
**Team:** NeuroWorld AI  

---

### Slide 1: Title & Team
- **Title:** Generative Worlds
- **Subtitle:** Prompt-Engineered Interactive 3D Game World Synthesis
- **Course:** SCSE4041 (Prompt Engineering) — Milestone 1 & 2
- **Team Members:**
  - Team Leader: [Name] (Architecture & Prompt Pipeline)
  - Member 2: [Name] (RAG Knowledge Base & Biomes)
  - Member 3: [Name] (Interactive 3D WebGL Engine & UX)
  - Member 4: [Name] (Benchmarking, n8n Workflow & Evals)

---

### Slide 2: The Problem
- **The Challenge:** Building 3D virtual worlds requires steep expertise (Blender, Unity, Unreal), complex UV mapping, lighting, and days of development.
- **The Target Users:** Students, game designers, educators, indie developers who want to rapidly prototype scenes from text alone.
- **The Gap:** Frontier neural models (Genie 3, Lyra 2.0) are compute-heavy research prototypes; naive zero-shot LLM prompts return unrenderable text or broken layouts.

---

### Slide 3: Our Solution & Innovation
- **Concept:** Describe any world in plain English -> Get an interactive, explorable 3D WebGL world in seconds.
- **Key Prompt Engineering Innovations:**
  1. **RAG Grounding:** Curated corpus of 8 biomes, 28 assets, and 6 spatial rules.
  2. **Chain-of-Thought (CoT):** 4-step spatial planning (biome classification -> noun extraction -> asset grounding -> collision-free layout).
  3. **Spatial Critic:** Enforces bridge-river alignment, dry-ground clearance, and zero asset overlap.
  4. **Stateful Iterative Refinement (`v3`):** Add/remove assets and change lighting conversationally without re-generating from scratch.

---

### Slide 4: System Architecture
```text
[User Prompt] ──> [TF-IDF RAG Retriever] ──> [Prompt Compiler (v2 CoT)]
                          │                              │
                          ▼                              ▼
                 [Knowledge Base]               [LLM / Deterministic]
                 (8 Biomes, 28 Assets)                   │
                                                         ▼
                                               [Spatial Critic Pass]
                                                         │
                                                         ▼
                                               [Interactive 3D WebGL]
```

---

### Slide 5: Mentor Feedback & How We Solved It
- **Mentor Feedback 1: "Keep the user experience simple"**
  - *Solution:* Minimalist natural-language input box, one-click preset buttons, and intuitive mouse-orbit + WASD walk/fly controls.
- **Mentor Feedback 2: "Ensure clear prompt-to-world correspondence"**
  - *Solution:* Built a live **Prompt-to-World Checklist** and **Fidelity Score** right in the UI, proving 100% of requested nouns are rendered in 3D.

---

### Slide 6: Benchmark & Quantitative Results
- **Evaluated Across 10 Diverse World Prompts (`run_benchmark.py`):**
  - **`v0` Baseline (Zero-Shot):** 0% Schema Validity, 25.3% Fidelity, 2 entities avg.
  - **`v1` Structured Few-Shot:** 100% Schema Validity, 82.6% Fidelity, 34.0% Spatial Coherence (severe overlaps).
  - **`v2` Pipeline (CoT + RAG + Critic):** **100% Schema Validity**, **100% Fidelity**, **94.6% Spatial Coherence**, 18 entities avg.

---

### Slide 7: Live Demonstration
- Showcase 1: **Milestone 1 Medieval Village Baseline** (stone houses, wooden bridge over river, trees, mountains in the back, clear day sky).
- Showcase 2: **Sunset Beach Huts** (tropical stilted bamboo cottages, swaying palm trees, beach bonfire with dynamic flicker, and ocean sailboats).
- Showcase 3: **Iterative Refinement** ("Add a castle tower and change the sky to golden sunset").

---

### Slide 8: Future Work & Conclusion
- Integration with external 3D asset libraries (`.gltf` / `.glb`).
- First-person physics walking mode with heightmap collision.
- Multi-user collaborative prompt-building rooms.
- **Summary:** Generative Worlds turns prompt engineering into a practical creative tool for interactive 3D media.
