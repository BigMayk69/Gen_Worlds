import { WorldRenderer } from "/world_renderer.js";

const els = {
  promptInput: document.getElementById("prompt-input"),
  modeSelect: document.getElementById("mode-select"),
  providerSelect: document.getElementById("provider-select"),
  btnGenerate: document.getElementById("btn-generate"),
  refineInput: document.getElementById("refine-input"),
  btnRefine: document.getElementById("btn-refine"),
  presetChips: document.getElementById("preset-chips"),
  providerPill: document.getElementById("provider-pill"),
  worldTitle: document.getElementById("world-title"),
  worldMeta: document.getElementById("world-meta"),
  rendererBadge: document.getElementById("renderer-badge"),
  btnResetCam: document.getElementById("btn-reset-cam"),
  btnViewShore: document.getElementById("btn-view-shore"),
  btnViewAerial: document.getElementById("btn-view-aerial"),
  btnToggleSpin: document.getElementById("btn-toggle-spin"),
  btnSnapshot: document.getElementById("btn-snapshot"),
  btnBenchmark: document.getElementById("btn-benchmark"),
  btnExportJson: document.getElementById("btn-export-json"),
  entityTypeSelect: document.getElementById("entity-type-select"),
  entityCountSelect: document.getElementById("entity-count-select"),
  btnSpawnEntity: document.getElementById("btn-spawn-entity"),
  btnClickPlace: document.getElementById("btn-click-place"),
  metricFidelity: document.getElementById("metric-fidelity"),
  metricCoherence: document.getElementById("metric-coherence"),
  metricEntities: document.getElementById("metric-entities"),
  metricLatency: document.getElementById("metric-latency"),
  correspondenceList: document.getElementById("correspondence-list"),
  repairsList: document.getElementById("repairs-list"),
  reasoningList: document.getElementById("reasoning-list"),
  ragList: document.getElementById("rag-list"),
  compiledPromptPre: document.getElementById("compiled-prompt-pre"),
  sceneJsonPre: document.getElementById("scene-json-pre"),
  benchmarkModal: document.getElementById("benchmark-modal"),
  benchmarkBody: document.getElementById("benchmark-body"),
  btnCloseModal: document.getElementById("btn-close-modal"),
};

let currentScene = null;

const renderer = new WorldRenderer(
  document.getElementById("viewport-container"),
  document.getElementById("fallback-canvas"),
  (badgeText) => {
    els.rendererBadge.textContent = badgeText;
  }
);

async function bootstrap() {
  await renderer.init();
  await Promise.all([loadHealth(), loadPresets()]);
  await generateWorld();
}

async function loadHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    const p = data.providers || {};
    const liveList = [];
    if (p.gemini?.configured) liveList.push("Gemini");
    if (p.ollama?.configured) liveList.push("Ollama");
    if (p.openai_compatible?.configured) liveList.push("OpenAI-Compatible");
    if (liveList.length > 0) {
      els.providerPill.textContent = `Live LLM: ${liveList.join(", ")}`;
      els.providerPill.classList.add("pill-live");
    } else {
      els.providerPill.textContent = `Offline RAG Compiler Ready (${data.knowledge_base.assets} Assets)`;
    }
  } catch {
    els.providerPill.textContent = "Server Check Failed";
  }
}

async function loadPresets() {
  try {
    const res = await fetch("/api/presets");
    const data = await res.json();
    els.presetChips.innerHTML = "";
    for (const item of data.presets || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = item.id.replace(/^P\d+_/, "").replace(/_/g, " ");
      btn.title = item.prompt;
      btn.addEventListener("click", () => {
        els.promptInput.value = item.prompt;
        generateWorld();
      });
      els.presetChips.appendChild(btn);
    }
  } catch {
    // Ignore preset load errors
  }
}

async function generateWorld() {
  const prompt = els.promptInput.value.trim();
  if (!prompt) return;
  setBusy(els.btnGenerate, true, "Compiling 3D World...");
  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        mode: els.modeSelect.value,
        provider: els.providerSelect.value,
      }),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || "Failed to generate");
    applyCompilationResult(payload);
  } catch (err) {
    alert(err.message);
  } finally {
    setBusy(els.btnGenerate, false, "Generate Interactive 3D World");
  }
}

async function refineWorld() {
  const refinement_prompt = els.refineInput.value.trim();
  if (!refinement_prompt || !currentScene) return;
  setBusy(els.btnRefine, true, "Refining World...");
  try {
    const res = await fetch("/api/refine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scene: currentScene,
        refinement_prompt,
        provider: els.providerSelect.value,
      }),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || "Failed to refine");
    applyCompilationResult(payload);
    els.refineInput.value = "";
  } catch (err) {
    alert(err.message);
  } finally {
    setBusy(els.btnRefine, false, "Apply Refinement");
  }
}

function applyCompilationResult(data) {
  currentScene = data.scene;
  renderer.renderScene(currentScene);

  els.worldTitle.textContent = currentScene.title || "Generated World";
  els.worldMeta.textContent = `Strategy: ${data.mode} · Engine: ${data.model_name} · Biome: ${currentScene.biome}`;

  const fid = Math.round((data.fidelity_report?.fidelity_score ?? 1) * 100);
  const coh = Math.round((data.spatial_metrics?.coherence_score ?? 1) * 100);
  els.metricFidelity.textContent = `${fid}%`;
  els.metricCoherence.textContent = `${coh}%`;
  els.metricEntities.textContent = `${(currentScene.entities || []).length}`;
  els.metricLatency.textContent = `${Math.round(data.latency_ms || 0)} ms`;

  // Correspondence checklist
  els.correspondenceList.innerHTML = "";
  const checks = data.fidelity_report?.checks || [];
  if (checks.length === 0) {
    els.correspondenceList.innerHTML = `<li class="check-item"><span>No explicit asset checks triggered</span><span class="status-ok">OK</span></li>`;
  } else {
    for (const c of checks) {
      const li = document.createElement("li");
      li.className = "check-item";
      li.innerHTML = `<span><strong>${escapeHtml(c.element)}</strong> &rarr; <code>${escapeHtml(c.target)}</code></span><span class="${c.matched ? "status-ok" : "status-miss"}">${c.matched ? "MATCHED" : "MISSING"}</span>`;
      els.correspondenceList.appendChild(li);
    }
  }

  // Repairs
  els.repairsList.innerHTML = "";
  const repairs = data.repairs_applied || [];
  if (repairs.length === 0) {
    els.repairsList.innerHTML = `<li class="muted">Zero spatial violations detected.</li>`;
  } else {
    for (const r of repairs) {
      const li = document.createElement("li");
      li.textContent = "• " + r;
      els.repairsList.appendChild(li);
    }
  }

  // Reasoning
  els.reasoningList.innerHTML = "";
  for (const step of currentScene.reasoning || ["No CoT reasoning in this strategy mode."]) {
    const li = document.createElement("li");
    li.textContent = step;
    els.reasoningList.appendChild(li);
  }

  // RAG chunks
  els.ragList.innerHTML = "";
  if ((data.rag_chunks || []).length === 0) {
    els.ragList.innerHTML = `<p class="muted">RAG retrieval disabled in ${escapeHtml(data.mode)} mode.</p>`;
  } else {
    for (const ch of data.rag_chunks) {
      const div = document.createElement("div");
      div.className = "rag-item";
      div.innerHTML = `<strong>[${escapeHtml(ch.kind.toUpperCase())}] ${escapeHtml(ch.title)}</strong> (sim: ${ch.score})<br/>${escapeHtml(ch.content)}`;
      els.ragList.appendChild(div);
    }
  }

  els.compiledPromptPre.textContent = data.rendered_prompt || "";
  els.sceneJsonPre.textContent = data.raw_llm_output || JSON.stringify(currentScene, null, 2);
}

async function runBenchmarkModal() {
  els.benchmarkModal.classList.remove("hidden");
  els.benchmarkBody.innerHTML = `<p class="muted">Running 10-world ablation benchmark across v0, v1, and v2...</p>`;
  try {
    const res = await fetch("/api/benchmark");
    const data = await res.json();
    const strats = data.strategies || {};
    const rows = ["v0_baseline", "v1_structured", "v2_cot_rag"]
      .map((k) => {
        const s = strats[k];
        return `<tr>
          <td><strong>${k}</strong></td>
          <td>${(s.schema_validity_rate * 100).toFixed(1)}%</td>
          <td>${(s.avg_fidelity_score * 100).toFixed(1)}%</td>
          <td>${(s.avg_spatial_coherence * 100).toFixed(1)}%</td>
          <td>${s.avg_entity_count}</td>
          <td>${s.avg_latency_ms} ms</td>
        </tr>`;
      })
      .join("");

    els.benchmarkBody.innerHTML = `
      <p class="muted">Evaluated across 10 diverse prompts (including the Milestone 1 Medieval Village baseline).</p>
      <table class="bench-table">
        <thead>
          <tr><th>Strategy</th><th>Schema Valid</th><th>Prompt Fidelity</th><th>Spatial Coherence</th><th>Avg Entities</th><th>Avg Latency</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  } catch (err) {
    els.benchmarkBody.innerHTML = `<p class="status-miss">Benchmark failed: ${escapeHtml(err.message)}</p>`;
  }
}

function setBusy(btn, busy, label) {
  btn.disabled = busy;
  btn.textContent = label;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// Event bindings
els.btnGenerate.addEventListener("click", generateWorld);
els.btnRefine.addEventListener("click", refineWorld);
els.btnResetCam.addEventListener("click", () => renderer.setCameraView("default"));
if (els.btnViewShore) els.btnViewShore.addEventListener("click", () => renderer.setCameraView("shore"));
if (els.btnViewAerial) els.btnViewAerial.addEventListener("click", () => renderer.setCameraView("aerial"));
if (els.btnSnapshot) {
  els.btnSnapshot.addEventListener("click", () => {
    const dataUrl = renderer.takeScreenshot();
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${currentScene?.biome || "world"}_render_snapshot.png`;
    a.click();
  });
}
els.btnToggleSpin.addEventListener("click", () => {
  const on = renderer.toggleAutoSpin();
  els.btnToggleSpin.textContent = `Cinematic Orbit: ${on ? "On" : "Off"}`;
});
els.btnBenchmark.addEventListener("click", runBenchmarkModal);
els.btnCloseModal.addEventListener("click", () => els.benchmarkModal.classList.add("hidden"));
els.btnExportJson.addEventListener("click", () => {
  if (!currentScene) return;
  const blob = new Blob([JSON.stringify(currentScene, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${(currentScene.biome || "world")}_scene.json`;
  a.click();
});

for (const tab of document.querySelectorAll(".tab")) {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
  });
}

let clickToPlaceActive = false;

function onEntitySpawned(addedEntities) {
  if (!addedEntities || addedEntities.length === 0) return;
  els.metricEntities.textContent = `${(currentScene?.entities || []).length}`;
  els.sceneJsonPre.textContent = JSON.stringify(currentScene, null, 2);

  for (const ent of addedEntities) {
    const li = document.createElement("li");
    li.className = "check-item";
    li.innerHTML = `<span><strong>${escapeHtml(ent.label)}</strong> (Animated) &rarr; <code>[${ent.x}, ${ent.z}]</code></span><span class="status-ok">SPAWNED</span>`;
    els.correspondenceList.prepend(li);
  }
}

if (els.btnSpawnEntity) {
  els.btnSpawnEntity.addEventListener("click", () => {
    const type = els.entityTypeSelect.value;
    const count = parseInt(els.entityCountSelect.value, 10) || 1;
    const added = renderer.addAnimatedEntity(type, { count });
    onEntitySpawned(added);
  });
}

if (els.btnClickPlace) {
  els.btnClickPlace.addEventListener("click", () => {
    clickToPlaceActive = !clickToPlaceActive;
    if (clickToPlaceActive) {
      els.btnClickPlace.textContent = "📍 Click 3D Ground to Place (Active)";
      els.btnClickPlace.style.background = "rgba(56, 189, 248, 0.25)";
      els.btnClickPlace.style.borderColor = "var(--accent)";
    } else {
      els.btnClickPlace.textContent = "📍 Click-to-Place Mode: Off";
      els.btnClickPlace.style.background = "";
      els.btnClickPlace.style.borderColor = "";
    }
  });

  const viewportEl = document.getElementById("viewport-container");
  if (viewportEl) {
    viewportEl.addEventListener("click", (e) => {
      if (!clickToPlaceActive) return;
      const hit = renderer.getTerrainIntersection(e.clientX, e.clientY);
      if (hit) {
        const type = els.entityTypeSelect.value;
        const added = renderer.addAnimatedEntity(type, { count: 1, x: hit.x, z: hit.z });
        onEntitySpawned(added);
      }
    });
  }
}

bootstrap();
