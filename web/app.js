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
  btnTogglePaths: document.getElementById("btn-toggle-paths"),
  btnToggleSim: document.getElementById("btn-toggle-sim"),
  btnTogglePhysics: document.getElementById("btn-toggle-physics"),
  npcSelect: document.getElementById("npc-select"),
  npcObjectivePrompt: document.getElementById("npc-objective-prompt"),
  btnParseObjective: document.getElementById("btn-parse-objective"),
  npcObjectiveType: document.getElementById("npc-objective-type"),
  objGroupTarget: document.getElementById("obj-group-target"),
  objGroupSecondary: document.getElementById("obj-group-secondary"),
  objGroupFollow: document.getElementById("obj-group-follow"),
  objGroupWaypoints: document.getElementById("obj-group-waypoints"),
  npcTargetEntity: document.getElementById("npc-target-entity"),
  npcSecondaryEntity: document.getElementById("npc-secondary-entity"),
  npcFollowTarget: document.getElementById("npc-follow-target"),
  btnPickWaypoints: document.getElementById("btn-pick-waypoints"),
  btnClearWaypoints: document.getElementById("btn-clear-waypoints"),
  npcWaypointList: document.getElementById("npc-waypoint-list"),
  npcSpeedSelect: document.getElementById("npc-speed-select"),
  npcLoopCheck: document.getElementById("npc-loop-check"),
  btnApplyObjective: document.getElementById("btn-apply-objective"),
  btnResetObjective: document.getElementById("btn-reset-objective"),
  btnApplyAllType: document.getElementById("btn-apply-all-type"),
  npcRosterCount: document.getElementById("npc-roster-count"),
  npcRosterList: document.getElementById("npc-roster-list"),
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
let baseRendererBadge = "WebGL 3D";

const renderer = new WorldRenderer(
  document.getElementById("viewport-container"),
  document.getElementById("fallback-canvas"),
  (badgeText) => {
    baseRendererBadge = badgeText;
    els.rendererBadge.textContent = `${baseRendererBadge} · ${renderer.physicsStatus}`;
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
  refreshSandboxControls();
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
let pickWaypointsActive = false;
let draftWaypoints = [];
const NPC_TYPES = new Set(["villager", "knight", "dog", "seagull", "dolphin", "airship"]);

function setClickPlaceMode(active) {
  clickToPlaceActive = active;
  if (clickToPlaceActive && pickWaypointsActive) {
    setPickWaypointsMode(false);
  }
  if (!els.btnClickPlace) return;
  if (clickToPlaceActive) {
    els.btnClickPlace.textContent = "📍 Click 3D Ground to Place (Active)";
    els.btnClickPlace.style.background = "rgba(56, 189, 248, 0.25)";
    els.btnClickPlace.style.borderColor = "var(--accent)";
  } else {
    els.btnClickPlace.textContent = "📍 Click-to-Place Mode: Off";
    els.btnClickPlace.style.background = "";
    els.btnClickPlace.style.borderColor = "";
  }
}

function setPickWaypointsMode(active) {
  pickWaypointsActive = active;
  if (pickWaypointsActive && clickToPlaceActive) {
    setClickPlaceMode(false);
  }
  if (!els.btnPickWaypoints) return;
  if (pickWaypointsActive) {
    els.btnPickWaypoints.textContent = "🎯 Click 3D Ground to Add Points (Active)";
    els.btnPickWaypoints.style.background = "rgba(34, 211, 238, 0.22)";
    els.btnPickWaypoints.style.borderColor = "var(--accent)";
  } else {
    els.btnPickWaypoints.textContent = "🎯 Pick Waypoints on 3D Ground: Off";
    els.btnPickWaypoints.style.background = "";
    els.btnPickWaypoints.style.borderColor = "";
  }
}

function syncObjectiveFieldVisibility() {
  const objType = els.npcObjectiveType?.value || "wander";
  els.objGroupTarget?.classList.toggle("hidden", !["guard_asset", "gather_resource"].includes(objType));
  els.objGroupSecondary?.classList.toggle("hidden", objType !== "gather_resource");
  els.objGroupFollow?.classList.toggle("hidden", objType !== "follow_npc");
  els.objGroupWaypoints?.classList.toggle("hidden", !["patrol_route", "go_to"].includes(objType));
  if (!["patrol_route", "go_to"].includes(objType) && pickWaypointsActive) {
    setPickWaypointsMode(false);
  }
}

function renderWaypointChips() {
  if (!els.npcWaypointList) return;
  els.npcWaypointList.innerHTML = "";
  if (draftWaypoints.length === 0) {
    els.npcWaypointList.innerHTML = `<span class="muted" style="font-size:10px;">No waypoints yet — enable ground picking &amp; click in 3D.</span>`;
    return;
  }
  draftWaypoints.forEach((wp, idx) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "wp-chip";
    chip.title = "Click to remove waypoint";
    chip.textContent = `WP${idx + 1} (${wp.x}, ${wp.z}) ×`;
    chip.addEventListener("click", () => {
      draftWaypoints.splice(idx, 1);
      renderer.setDraftWaypoints(draftWaypoints);
      renderWaypointChips();
    });
    els.npcWaypointList.appendChild(chip);
  });
}

function loadSelectedNpcIntoForm() {
  const npcId = els.npcSelect?.value;
  renderer.setSelectedNpc(npcId || null);
  if (!npcId || !currentScene) {
    refreshNpcRoster();
    return;
  }

  // Populate follow-target options excluding selected NPC
  if (els.npcFollowTarget) {
    const prevFollow = els.npcFollowTarget.value;
    els.npcFollowTarget.innerHTML = "";
    const otherNpcs = (currentScene.entities || []).filter((e) => NPC_TYPES.has(e.type) && e.id !== npcId);
    if (otherNpcs.length === 0) {
      els.npcFollowTarget.innerHTML = `<option value="">Spawn another NPC to follow</option>`;
    } else {
      for (const o of otherNpcs) {
        const opt = document.createElement("option");
        opt.value = o.id;
        opt.textContent = `${o.label || o.type} (${o.type})`;
        els.npcFollowTarget.appendChild(opt);
      }
      if ([...els.npcFollowTarget.options].some((o) => o.value === prevFollow)) {
        els.npcFollowTarget.value = prevFollow;
      }
    }
  }

  const ent = (currentScene.entities || []).find((e) => e.id === npcId);
  const obj = ent?.objective || { type: "wander", speed: 1.0, loop: true, waypoints: [] };
  if (els.npcObjectiveType) els.npcObjectiveType.value = obj.type || "wander";
  if (els.npcSpeedSelect) els.npcSpeedSelect.value = String(obj.speed || 1.0);
  if (els.npcLoopCheck) els.npcLoopCheck.checked = obj.loop !== false;
  if (obj.target_id && els.npcTargetEntity && [...els.npcTargetEntity.options].some((o) => o.value === obj.target_id)) {
    els.npcTargetEntity.value = obj.target_id;
  }
  if (obj.secondary_id && els.npcSecondaryEntity && [...els.npcSecondaryEntity.options].some((o) => o.value === obj.secondary_id)) {
    els.npcSecondaryEntity.value = obj.secondary_id;
  }
  if (obj.target_id && els.npcFollowTarget && [...els.npcFollowTarget.options].some((o) => o.value === obj.target_id)) {
    els.npcFollowTarget.value = obj.target_id;
  }
  draftWaypoints = Array.isArray(obj.waypoints) ? obj.waypoints.map((w) => ({ x: w.x, z: w.z })) : [];
  renderer.setDraftWaypoints([]);
  renderWaypointChips();
  syncObjectiveFieldVisibility();
  refreshNpcRoster();
}

function refreshSandboxControls() {
  if (!currentScene) return;
  const entities = currentScene.entities || [];
  const npcs = entities.filter((e) => NPC_TYPES.has(e.type));
  const structures = entities.filter((e) => !NPC_TYPES.has(e.type));

  if (els.npcSelect) {
    const prev = els.npcSelect.value;
    els.npcSelect.innerHTML = "";
    if (npcs.length === 0) {
      els.npcSelect.innerHTML = `<option value="">No NPCs in scene yet — spawn one above</option>`;
    } else {
      for (const npc of npcs) {
        const opt = document.createElement("option");
        opt.value = npc.id;
        opt.textContent = `${npc.label || npc.type} · ${npc.objective?.label || "Free Roam"}`;
        els.npcSelect.appendChild(opt);
      }
      if ([...els.npcSelect.options].some((o) => o.value === prev)) {
        els.npcSelect.value = prev;
      }
    }
  }

  const populateStructureSelect = (sel, defaultIdx = 0) => {
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = "";
    const pool = structures.length > 0 ? structures : entities;
    if (pool.length === 0) {
      sel.innerHTML = `<option value="">No structures in scene</option>`;
      return;
    }
    for (const item of pool) {
      const opt = document.createElement("option");
      opt.value = item.id;
      opt.textContent = `${item.label || item.type} [${item.x}, ${item.z}]`;
      sel.appendChild(opt);
    }
    if ([...sel.options].some((o) => o.value === prev)) {
      sel.value = prev;
    } else if (pool[defaultIdx]) {
      sel.value = pool[defaultIdx].id;
    }
  };

  populateStructureSelect(els.npcTargetEntity, 0);
  populateStructureSelect(els.npcSecondaryEntity, Math.min(1, Math.max(0, structures.length - 1)));
  loadSelectedNpcIntoForm();
}

function buildObjectiveFromForm(npcId) {
  const type = els.npcObjectiveType?.value || "wander";
  const speed = parseFloat(els.npcSpeedSelect?.value || "1.0") || 1.0;
  const loop = Boolean(els.npcLoopCheck?.checked);

  if (type === "wander") {
    return { type: "wander", label: "Free Roam", speed, loop: true, waypoints: [] };
  }
  if (type === "guard_asset") {
    const targetId = els.npcTargetEntity?.value;
    const targetLabel = els.npcTargetEntity?.selectedOptions?.[0]?.textContent?.split(" [")[0] || "Target";
    return { type: "guard_asset", label: `Guard ${targetLabel}`, target_id: targetId, speed, loop: true, waypoints: [] };
  }
  if (type === "follow_npc") {
    const targetId = els.npcFollowTarget?.value;
    if (!targetId || targetId === npcId) {
      throw new Error("Select another NPC to follow.");
    }
    const targetLabel = els.npcFollowTarget?.selectedOptions?.[0]?.textContent || "NPC";
    return { type: "follow_npc", label: `Follow ${targetLabel}`, target_id: targetId, speed, loop: true, waypoints: [] };
  }
  if (type === "gather_resource") {
    const srcId = els.npcTargetEntity?.value;
    const dstId = els.npcSecondaryEntity?.value;
    if (!srcId || !dstId) {
      throw new Error("Select both a source and drop-off structure.");
    }
    const srcName = els.npcTargetEntity?.selectedOptions?.[0]?.textContent?.split(" [")[0] || "Source";
    const dstName = els.npcSecondaryEntity?.selectedOptions?.[0]?.textContent?.split(" [")[0] || "Drop-off";
    return {
      type: "gather_resource",
      label: `Gather: ${srcName} -> ${dstName}`,
      target_id: srcId,
      secondary_id: dstId,
      speed,
      loop: true,
      waypoints: [],
    };
  }
  if (type === "patrol_route") {
    if (draftWaypoints.length < 2) {
      throw new Error("Pick at least 2 waypoints on the 3D ground for a patrol route.");
    }
    return {
      type: "patrol_route",
      label: `Patrol (${draftWaypoints.length} pts)`,
      speed,
      loop,
      waypoints: draftWaypoints.map((w) => ({ x: w.x, z: w.z })),
    };
  }
  if (type === "go_to") {
    if (draftWaypoints.length < 1) {
      throw new Error("Pick a destination point on the 3D ground first.");
    }
    const wp = draftWaypoints[0];
    return {
      type: "go_to",
      label: `Go to (${wp.x}, ${wp.z})`,
      speed,
      loop: false,
      waypoints: [{ x: wp.x, z: wp.z }],
    };
  }
  return { type: "wander", label: "Free Roam", speed, loop: true, waypoints: [] };
}

function applyObjectiveToNpcIds(npcIds, objective) {
  for (const id of npcIds) {
    renderer.setEntityObjective(id, objective);
  }
  setPickWaypointsMode(false);
  renderer.setDraftWaypoints([]);
  els.sceneJsonPre.textContent = JSON.stringify(currentScene, null, 2);
  refreshSandboxControls();
}

function refreshNpcRoster() {
  if (els.rendererBadge) {
    els.rendererBadge.textContent = `${baseRendererBadge} · ${renderer.physicsStatus}`;
  }
  if (!els.npcRosterList || !els.npcRosterCount) return;
  const states = renderer.getNpcStates();
  els.npcRosterCount.textContent = `${states.length} Active`;
  const selectedId = els.npcSelect?.value;

  if (states.length === 0) {
    els.npcRosterList.innerHTML = `<li class="muted" style="font-size:11px;">Spawn a Villager, Knight, Dog, Seagull, Dolphin, or Airship to assign sandbox objectives.</li>`;
    return;
  }

  els.npcRosterList.innerHTML = "";
  for (const s of states) {
    const li = document.createElement("li");
    li.className = `npc-roster-item${s.id === selectedId ? " selected" : ""}`;
    const stateCls = `state-${String(s.state || "walk").toLowerCase()}`;
    li.innerHTML = `
      <div class="npc-roster-main">
        <span class="npc-roster-title">${escapeHtml(s.label)}</span>
        <span class="npc-roster-sub">${escapeHtml(s.objective?.label || "Free Roam")} · [${s.x}, ${s.z}]</span>
      </div>
      <span class="npc-state-badge ${stateCls}">${escapeHtml(s.state)}</span>
    `;
    li.addEventListener("click", () => {
      if (els.npcSelect) {
        els.npcSelect.value = s.id;
        loadSelectedNpcIntoForm();
      }
    });
    els.npcRosterList.appendChild(li);
  }
}

async function runObjectivePrompt() {
  const npcId = els.npcSelect?.value;
  const prompt = els.npcObjectivePrompt?.value.trim();
  if (!npcId || !currentScene) {
    alert("Select or spawn an NPC first.");
    return;
  }
  if (!prompt) return;
  setBusy(els.btnParseObjective, true, "...");
  try {
    const res = await fetch("/api/npc-objective", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scene: currentScene, npc_id: npcId, objective_prompt: prompt }),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || "Failed to parse objective");
    applyObjectiveToNpcIds([npcId], payload.objective);
    els.npcObjectivePrompt.value = "";
  } catch (err) {
    alert(err.message);
  } finally {
    setBusy(els.btnParseObjective, false, "Run");
  }
}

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

  const firstNpc = addedEntities.find((e) => NPC_TYPES.has(e.type));
  refreshSandboxControls();
  if (firstNpc && els.npcSelect) {
    els.npcSelect.value = firstNpc.id;
    loadSelectedNpcIntoForm();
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
    setClickPlaceMode(!clickToPlaceActive);
  });
}

if (els.btnPickWaypoints) {
  els.btnPickWaypoints.addEventListener("click", () => {
    setPickWaypointsMode(!pickWaypointsActive);
  });
}

if (els.btnClearWaypoints) {
  els.btnClearWaypoints.addEventListener("click", () => {
    draftWaypoints = [];
    renderer.setDraftWaypoints([]);
    renderWaypointChips();
  });
}

if (els.npcSelect) {
  els.npcSelect.addEventListener("change", loadSelectedNpcIntoForm);
}

if (els.npcObjectiveType) {
  els.npcObjectiveType.addEventListener("change", () => {
    syncObjectiveFieldVisibility();
    renderWaypointChips();
  });
}

if (els.btnApplyObjective) {
  els.btnApplyObjective.addEventListener("click", () => {
    const npcId = els.npcSelect?.value;
    if (!npcId) {
      alert("Select or spawn an NPC first.");
      return;
    }
    try {
      const objective = buildObjectiveFromForm(npcId);
      applyObjectiveToNpcIds([npcId], objective);
    } catch (err) {
      alert(err.message);
    }
  });
}

if (els.btnApplyAllType) {
  els.btnApplyAllType.addEventListener("click", () => {
    const npcId = els.npcSelect?.value;
    if (!npcId || !currentScene) {
      alert("Select or spawn an NPC first.");
      return;
    }
    const selectedEnt = (currentScene.entities || []).find((e) => e.id === npcId);
    if (!selectedEnt) return;
    try {
      const objective = buildObjectiveFromForm(npcId);
      const sameTypeIds = (currentScene.entities || [])
        .filter((e) => e.type === selectedEnt.type && e.id !== objective.target_id)
        .map((e) => e.id);
      applyObjectiveToNpcIds(sameTypeIds, objective);
    } catch (err) {
      alert(err.message);
    }
  });
}

if (els.btnResetObjective) {
  els.btnResetObjective.addEventListener("click", () => {
    const npcId = els.npcSelect?.value;
    if (!npcId) return;
    draftWaypoints = [];
    applyObjectiveToNpcIds([npcId], { type: "wander", label: "Free Roam", speed: 1.0, loop: true, waypoints: [] });
  });
}

if (els.btnParseObjective) {
  els.btnParseObjective.addEventListener("click", runObjectivePrompt);
}
if (els.npcObjectivePrompt) {
  els.npcObjectivePrompt.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runObjectivePrompt();
    }
  });
}

if (els.btnTogglePaths) {
  els.btnTogglePaths.addEventListener("click", () => {
    const visible = renderer.setShowPaths(!renderer.showPaths);
    els.btnTogglePaths.textContent = `Paths: ${visible ? "On" : "Off"}`;
  });
}

if (els.btnToggleSim) {
  els.btnToggleSim.addEventListener("click", () => {
    const paused = renderer.toggleSimPause();
    els.btnToggleSim.textContent = paused ? "Resume Sim" : "Pause Sim";
  });
}

if (els.btnTogglePhysics) {
  els.btnTogglePhysics.addEventListener("click", () => {
    const solid = renderer.togglePlayerPhysics();
    els.btnTogglePhysics.textContent = solid ? "Physics: Solid" : "Physics: Free Fly";
    if (els.rendererBadge) {
      els.rendererBadge.textContent = `${baseRendererBadge} · ${renderer.physicsStatus}`;
    }
  });
}

const viewportEl = document.getElementById("viewport-container");
if (viewportEl) {
  let downPos = null;
  viewportEl.addEventListener("pointerdown", (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  viewportEl.addEventListener("click", (e) => {
    if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) {
      return; // Ignore orbit drag release
    }
    if (clickToPlaceActive) {
      const hit = renderer.getTerrainIntersection(e.clientX, e.clientY);
      if (hit) {
        const type = els.entityTypeSelect.value;
        const added = renderer.addAnimatedEntity(type, { count: 1, x: hit.x, z: hit.z });
        onEntitySpawned(added);
      }
      return;
    }
    if (pickWaypointsActive) {
      const hit = renderer.getTerrainIntersection(e.clientX, e.clientY);
      if (hit) {
        const wp = { x: Math.round(hit.x * 10) / 10, z: Math.round(hit.z * 10) / 10 };
        if (els.npcObjectiveType?.value === "go_to") {
          draftWaypoints = [wp];
        } else {
          draftWaypoints.push(wp);
        }
        renderer.setDraftWaypoints(draftWaypoints);
        renderWaypointChips();
      }
      return;
    }
    // Click-to-Select NPC directly in 3D
    const picked = renderer.getEntityAtPoint(e.clientX, e.clientY);
    if (picked && picked.isNpc && els.npcSelect) {
      els.npcSelect.value = picked.entityId;
      loadSelectedNpcIntoForm();
    }
  });
}

setInterval(refreshNpcRoster, 500);

bootstrap();
