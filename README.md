# Generative Worlds — Prompt-Engineered Interactive 3D World Studio

**Course:** Prompt Engineering (`SCSE4041`) — Mini-Project  
**Category:** Self-Defined (Inspired by Interactive Games & World Models)  
**Tech Stack:** Python 3.13, `scikit-learn` (TF-IDF RAG), Three.js (WebGL 3D), Gemini API / Ollama (Llama, Mistral) / Deterministic Spatial Compiler, n8n Workflow

---

## Overview

**Generative Worlds** turns plain-English descriptions of virtual environments (theme, objects, water bodies, mountains, lighting, and atmosphere) into **interactive, explorable 3D game worlds** in real time—without requiring Blender, Unity, Unreal Engine, or 3D modeling skills.

Unlike naive zero-shot prompting—which produces unrenderable prose, hallucinated asset names, or overlapping objects—Generative Worlds implements a **4-stage Prompt Engineering & RAG-Grounded Compilation Pipeline**:

1. **Intent & Entity Extraction (`v2_cot_rag`)**: Identifies biome, sky/lighting preset, water bodies, horizon mountains, and explicit object quantities.
2. **RAG Knowledge Grounding (`src/generative_worlds/rag.py`)**: Uses TF-IDF + cosine similarity over a curated knowledge base (`8` biomes, `34` 3D assets, `6` spatial grammar rules) to constrain the model to valid renderable primitives.
3. **Chain-of-Thought Spatial Planning (`src/generative_worlds/compiler.py`)**: Assigns non-overlapping 3D coordinates, aligns bridges perpendicularly across river/canal channels, and anchors background mountains on the horizon.
4. **Schema Validation & Spatial Critic (`src/generative_worlds/schema.py`)**: Enforces JSON schema compliance, repairs water-clearance or collision issues, and computes a **Prompt Fidelity Score** verifying 1-to-1 correspondence with the user's request.
5. **Interactive Animated Entities & 3D Web Studio**: Features live walking villagers, patrolling knights, soaring seagulls, swimming dolphins, trotting dogs, and cruising airships with hierarchical limb/wing animations, plus a manual "Add Animated Entity" toolbar and 3D Click-to-Place mode.

---

## Project Structure

```text
Prompt Project/
├── server.py                        # ThreadingHTTPServer serving Web UI + REST API
├── run_benchmark.py                 # 10-world ablation benchmark & matplotlib chart generator
├── requirements.txt                 # Optional/core Python packages
├── knowledge_base/                  # RAG corpus (biomes, 3D assets, spatial rules)
│   ├── biomes.json
│   ├── assets.json
│   └── spatial_rules.json
├── prompts/                         # Versioned prompt engineering templates
│   ├── v0_baseline.txt
│   ├── v1_structured_fewshot.txt
│   ├── v2_cot_rag_grounded.txt
│   └── v3_iterative_refinement.txt
├── src/generative_worlds/           # Core Python package
│   ├── __init__.py
│   ├── rag.py                       # TF-IDF + cosine similarity retriever
│   ├── schema.py                    # Schema validator, spatial critic & auto-repair
│   ├── llm_providers.py             # Gemini, Ollama/Open-Source & offline adapter
│   ├── compiler.py                  # Multi-stage prompt compiler & fidelity scorer
│   └── evaluator.py                 # Ablation benchmark & chart exporter
├── web/                             # Interactive 3D Web Studio (Three.js + HUD)
│   ├── index.html
│   ├── styles.css
│   ├── world_renderer.js
│   └── app.js
├── workflows/                       # No-code builder integration
│   └── n8n_generative_worlds_workflow.json
├── benchmarks/
│   └── eval_prompts.json            # 10-prompt evaluation suite
├── tests/
│   └── test_generative_worlds.py    # Unit & HTTP integration tests
├── docs/                            # Engineering documentation
│   ├── ARCHITECTURE.md
│   ├── PROMPT_ENGINEERING_LOG.md
│   └── API_REFERENCE.md
└── reports/                         # Academic report, benchmark outputs & Milestone 1 docs
    ├── Project_Report.md
    ├── Milestone_1_Alignment.md
    └── figures/
```

---

## Quick Start

### 1. Run the Interactive 3D Web Studio
The core application runs out of the box on Python 3.13 with **zero external setup** (and automatically upgrades to live LLMs when environment variables are set):

```powershell
python server.py
```
Then open **http://127.0.0.1:8000** in your browser.

### 2. Optional: Connect Live LLMs (Gemini or Open-Source Ollama)
- **Google Gemini API:**
  ```powershell
  $env:GEMINI_API_KEY="your_api_key_here"
  python server.py
  ```
- **Local Open-Source Model (Llama / Mistral via Ollama):**
  ```powershell
  ollama pull llama3.1
  python server.py
  ```
- **OpenAI / OpenRouter:**
  ```powershell
  $env:OPENROUTER_API_KEY="your_key"
  python server.py
  ```

### 3. Run Tests & Ablation Benchmark
```powershell
python -m unittest discover -s tests -v
python run_benchmark.py
```

---

## Controls in the 3D Viewport
- **Left-Click + Drag**: Orbit camera around the world
- **Scroll Wheel**: Zoom in / out
- **Right-Click + Drag**: Pan camera
- **`W` / `A` / `S` / `D` or Arrow Keys**: Walk / fly through the generated world
- **Camera Perspective Buttons**: Shoreline, Aerial, Reset Camera
- **📸 Capture Render**: Download high-resolution PNG snapshots directly from the canvas
- **Cinematic Orbit**: Smooth trailer flyover around the scene
- **3. Add Animated Entity**: Select entity (Villager, Knight, Seagull, Dolphin, Dog, Airship), pick quantity, and click **Spawn Entity** or toggle **Click-to-Place Mode** to drop entities directly onto the 3D ground!
- **Apply Refinement (`v3`)**: Add, remove, or change lighting/objects conversationally (e.g., *"Add 3 villagers walking on the beach and 2 dolphins in the water"*).

---

## Mentor Feedback Addressed
Per Milestone 1 mentor feedback:
1. **Simple UX**: Single natural-language prompt box + one-click presets + clean HUD.
2. **Strict Prompt Correspondence**: Every generated world includes a live **Prompt-to-World Checklist** and **Fidelity Score** mapping each requested noun/atmosphere cue to spawned 3D objects.
