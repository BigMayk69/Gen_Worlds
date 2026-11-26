# REST API Reference

Base URL: `http://127.0.0.1:8000`

## `GET /api/health`
Returns server status, configured LLM providers (`gemini`, `ollama`, `openai_compatible`, `deterministic_compiler`), and knowledge base item counts.

## `GET /api/knowledge`
Returns the full RAG corpus (`biomes`, `assets`, `spatial_rules`).

## `GET /api/presets`
Returns the 10 curated evaluation/preset prompts from `benchmarks/eval_prompts.json`.

## `POST /api/generate`
Compile a natural-language world description into a 3D Scene Graph.
- **Request Body:**
  ```json
  {
    "prompt": "Construct a 3D world that is placed in a medieval village in peace...",
    "mode": "v2_cot_rag",
    "provider": "auto"
  }
  ```
- **Supported `mode`:** `v0_baseline`, `v1_structured`, `v2_cot_rag`
- **Supported `provider`:** `auto`, `gemini`, `ollama`, `deterministic`

## `POST /api/refine`
Incrementally modify an existing Scene Graph (`v3_refine`).
- **Request Body:**
  ```json
  {
    "scene": { "...": "current scene graph" },
    "refinement_prompt": "Add a castle tower and switch sky to golden sunset",
    "provider": "auto"
  }
  ```

## `GET /api/benchmark`
Runs the 10-prompt ablation benchmark comparing `v0_baseline`, `v1_structured`, and `v2_cot_rag` and returns aggregate metrics plus per-case scores.
