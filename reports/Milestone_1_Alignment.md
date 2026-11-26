# Milestone 1 Form Alignment & Submission Reference (SCSE4041)

This file maps every Milestone 1 form requirement directly to the implemented system and artifacts so the team can verify 100% alignment during evaluation.

| Form Question | Submitted Content Summary | Where Implemented in Repo |
| :--- | :--- | :--- |
| **Q6. Project Title & Use Case** | *Generative Worlds - players can generate game worlds by writing prompts.* | [README.md](file:///c:/Users/ASUS/Downloads/Prompt%20Project/README.md), [web/index.html](file:///c:/Users/ASUS/Downloads/Prompt%20Project/web/index.html) |
| **Q7–Q8. Source & ID** | Self Defined, inspired by watching actual games | [reports/Project_Report.md](file:///c:/Users/ASUS/Downloads/Prompt%20Project/reports/Project_Report.md) |
| **Q10. Background & Link** | Building 3D worlds takes time/effort; NVIDIA Research Project Lyra (`https://nv-tlabs.github.io/Project-Lyra/`) | [reports/Project_Report.md](file:///c:/Users/ASUS/Downloads/Prompt%20Project/reports/Project_Report.md) |
| **Q13. Input & Output** | Text description (environment, theme, object, setting) -> Interactive 3D world | [src/generative_worlds/compiler.py](file:///c:/Users/ASUS/Downloads/Prompt%20Project/src/generative_worlds/compiler.py) |
| **Q14. Models & Tools** | Gemini / Google AI Studio, Open-source model (Llama/Mistral), No-code builder (n8n), RAG / document grounding, Custom web app | [src/generative_worlds/llm_providers.py](file:///c:/Users/ASUS/Downloads/Prompt%20Project/src/generative_worlds/llm_providers.py), [src/generative_worlds/rag.py](file:///c:/Users/ASUS/Downloads/Prompt%20Project/src/generative_worlds/rag.py), [workflows/n8n_generative_worlds_workflow.json](file:///c:/Users/ASUS/Downloads/Prompt%20Project/workflows/n8n_generative_worlds_workflow.json), [web/world_renderer.js](file:///c:/Users/ASUS/Downloads/Prompt%20Project/web/world_renderer.js) |
| **Q17. Existing Solutions & Gap** | DeepMind Genie 3 & NVIDIA Lyra 2.0 vs accessible prompt-to-world without 3D modeling skills | [reports/Project_Report.md](file:///c:/Users/ASUS/Downloads/Prompt%20Project/reports/Project_Report.md) |
| **Q18. Baseline Prompt & Output** | `"Construct a 3D world that is placed in a medieval village in peace. There should be stone houses, wooden bridge, trees, river, mountains in the back, and a clear day sky."` | [prompts/v0_baseline.txt](file:///c:/Users/ASUS/Downloads/Prompt%20Project/prompts/v0_baseline.txt), [benchmarks/eval_prompts.json](file:///c:/Users/ASUS/Downloads/Prompt%20Project/benchmarks/eval_prompts.json) |
| **Q19. Mentor Feedback** | Keep UX simple; worlds must clearly correspond with the input prompt | [web/index.html](file:///c:/Users/ASUS/Downloads/Prompt%20Project/web/index.html) (`Prompt-to-World Checklist` & `Fidelity Score`) |

## Team Roster Placeholders (Update in `Project_Report.md` Before Submission)
- **Team Name:** `[Insert Meaningful Tech Team Name]`
- **Team Member 1 (Leader):** `[Full Name]` | `[Official Email]` | `[Admission No]` — *System Architecture & Prompt Pipeline (`v2`)*
- **Team Member 2:** `[Full Name]` | `[Official Email]` | `[Admission No]` — *RAG Knowledge Base (`biomes`, `assets`, `spatial_rules`)*
- **Team Member 3:** `[Full Name]` | `[Official Email]` | `[Admission No]` — *Interactive 3D WebGL Renderer & UX*
- **Team Member 4:** `[Full Name]` | `[Official Email]` | `[Admission No]` — *Benchmarking, n8n Workflow & Documentation*
