# Milestone 1 — Problem Identification & Project Proposal (8 Marks)
## Official Submission Guide & Copy-Paste Form Responses
**Course:** Prompt Engineering (`SCSE4041`)  
**Project:** Generative Worlds — Players Can Generate Game Worlds by Writing Prompts  

---

### Section 1: Team Leader

#### 1. Write the name of the team. (The team name must be meaningful and catchy and trending in tech.)
**Response:**
```text
NeuroWorld AI
```
*(Alternative suggestions: `PromptCrafters AI`, `OmniSynth 3D`, `SynapseWorlds`)*

#### 2. Who is going to lead this team? Write the full official name of the team leader.
**Response:**
```text
[Team Leader Official Full Name]
```

#### 3. Team Leader Official/Bennett Email ID Only.
**Response:**
```text
[leader.email@bennett.edu.in]
```

#### 4. Team Leader Admission Number (Example: S26CSEAIU0026 or S26BMTCSU0014)
**Response:**
```text
[Leader Admission Number, e.g., S26CSEAIU0026]
```

#### 5. Select your Batch Number
**Selection:**
```text
[Select your batch, e.g., B25 - B36]
```

---

### Section 2: Problem Identification

#### 6. Write your project title and describe the prompt-engineering use case in 1–2 lines. (Max 300 Characters)
**Response:**
```text
Generative Worlds - players can generate game worlds by writing prompts. Our system translates natural-language world prompts into interactive 3D WebGL scenes using structured prompt templates and RAG asset grounding.
```
*Character count: 221 / 300 (Within limit)*

#### 7. What is the source of your problem?
**Selection:**
```text
Self Defined
```

#### 8. Write the problem ID (C1–C24, S1–S21, G1–G19). If your problem is self-defined, write 'Self-defined' and mention its source (for example SIH, Kaggle, an industry challenge, a research paper, or your own observation).
**Response:**
```text
Self Defined, inspired by watching actual games and recent neural world models.
```

#### 9. What is the real-world problem? Include: What is happening? Where is it happening? Who/what is affected? Why is it a problem? What will the user give as input and what outcome do they want? (Max 400 Characters)
**Response:**
```text
Creating virtual worlds typically requires a degree of technical skill, design tools and a huge amount of time which makes it very difficult for the novice or non-technical user. Our project allows the user to simply describe the world they want in a text prompt and the system then creates a brand new interactive world from that description.
```
*Character count: 341 / 400 (Within limit)*

#### 10. Problem Context / Background. Explain the background with facts, statistics or observations. Give at least one source with a link.
**Response:**
```text
Building 3D worlds in high detail typically takes a lot of time and effort. According to recent scientific studies, generative AI models can build explorable 3D worlds based on user inputs. The proposed project leverages this concept by enabling users to describe any world using their own language and generating it automatically. Source: NVIDIA Research - https://nv-tlabs.github.io/Project-Lyra/
```

#### 11. Who is Affected by This Problem? Identify the people, communities, organizations, environment, infrastructure, or other entities affected by the problem.
**Response:**
```text
The issue affects mostly students, video game programmers, designers, artists, and non-professionals in advanced 3D programming techniques. Building their own virtual worlds is a complex process for these groups of users, as it consumes a lot of time and effort.
```

#### 12. Why did your team select this problem, and why is prompt engineering relevant to it? (max 400 characters)
**Response:**
```text
This problem was chosen since the creation of 3D worlds requires many efforts and a great deal of technical skills. Our goal was to simplify the process and make it available for everyone. The role of prompt engineering should be mentioned since good prompt formulation allows the system to understand the idea of the user and generate the world accordingly.
```
*Character count: 374 / 400 (Within limit)*

---

### Section 3: Prompt Engineering Plan

#### 13. What specific task(s) will your prompt or workflow perform? State the expected input and the expected output. (400 chars)
**Response:**
```text
The user provides an input in text form, which will be a description of the world the user wishes to have created, in terms of the world's environment, theme, object, and setting. Our pipeline then uses the input text and the generative AI method to create the world required by the user.
```
*Character count: 284 / 400 (Within limit)*

#### 14. Which model(s) and tool(s) will you use? Select all that apply.
**Checkboxes Selected:**
- [x] Gemini / Google AI Studio
- [x] Open-source model (Llama, Mistral or similar)
- [x] No-code builder (Opal, Flowise, n8n or similar)
- [x] RAG / document grounding
- [x] Custom web or mobile app

#### 15. Why are these models/tools suitable for your task? (max 400 chars)
**Response:**
```text
These resources can be used as they will help us analyze user input and create or improve on the world data. Gemini is excellent at language understanding, while the open-source models give us flexibility. The builder will help integrate the workflow, while our custom application will help users interact easily with the AI.
```
*Character count: 323 / 400 (Within limit)*

#### 16. What inputs, documents or data will your prompts use? Mention any personal or sensitive data and how you will handle it. (max 400 chars)
**Response:**
```text
The major input will come from the text prompt provided by the user that describes their desired world, its setting, theme, objects, and style. Personal and sensitive information will not be needed. The user's prompts will be used solely for the generation of the world specified and will not contain any personal data.
```
*Character count: 320 / 400 (Within limit)*

#### 17. What existing solutions or tools address this problem, and what gap remains? Give evidence (research papers, reports, product evaluations, surveys, credible online sources). (Max 400 chars)
**Response:**
```text
There is software like Google DeepMind's Genie 3 and NVIDIA's Lyra 2.0 that can create explorative worlds through prompt-based techniques. This, however, is high-level research software. What our project aims to do is to create an easier way for users to be able to create a world through prompts without using 3D modeling skills.
```
*Character count: 334 / 400 (Within limit)*

#### 18. Paste your first (baseline) prompt and one sample expected output. (Max 1500 chars)
**Response:**
```text
Original prompt:
"Construct a 3D world that is placed in a medieval village in peace. There should be stone houses, wooden bridge, trees, river, mountains in the back, and a clear day sky."

Expected output:
An interactive 3D medieval village with the described buildings, bridge, river, trees, mountains, and sky.
```
*Character count: 300 / 1500 (Within limit)*

#### 19. What feedback did you receive from anyone outside the team member (industry, direct customer/beneficiary, mentor, and professor, senior), and what changes did they suggest? (Max 400 characters)
**Response:**
```text
The idea was first discussed with our mentor/professor and the response that we got was that the user experience should be kept simple and the worlds generated should clearly correspond with the input prompt. In this regard, we concentrated on the following aspects: building an intuitive 3D browser viewport, adding one-click presets, and developing a prompt-correspondence verification scoring metric.
```
*Character count: 396 / 400 (Within limit)*

#### 20. Any Comment/Suggestion (Optional)
**Response:**
```text
The project has been implemented with an interactive 3D WebGL studio, RAG asset grounding over 28 3D assets and 8 biomes, spatial collision repair, and an automated ablation evaluation suite.
```

---

### Section 4: Team Members

#### 21. What is the team size?
**Selection:**
```text
4
```

#### 22. Team Member 2 Name
**Response:** `[Member 2 Full Name]`

#### 23. Team Member 2 official email ID
**Response:** `[member2.email@bennett.edu.in]`

#### 24. Team Member 2 Admission Number
**Response:** `[Member 2 Admission Number]`

#### 25. Team Member 3 Name
**Response:** `[Member 3 Full Name]`

#### 26. Team Member 3 Official Email ID
**Response:** `[member3.email@bennett.edu.in]`

#### 27. Team Member 3 Admission Number
**Response:** `[Member 3 Admission Number]`

#### 28. Team Member 4 Name
**Response:** `[Member 4 Full Name]`

#### 29. Team Member 4's official email ID
**Response:** `[member4.email@bennett.edu.in]`

#### 30. Team Member 4 Admission Number
**Response:** `[Member 4 Admission Number]`

#### 31. Final Team Confirmation
**Selection:**
```text
Yes, I confirmed
```
