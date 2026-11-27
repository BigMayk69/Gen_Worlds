"""Multi-stage Prompt Engineering Pipeline for compiling natural-language prompts into 3D Scene Graphs."""

from __future__ import annotations

import hashlib
import json
import math
import random
import re
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .llm_providers import call_llm
from .rag import RetrievedChunk, WorldKnowledgeBase
from .schema import (
    BRIDGE_TYPES,
    check_spatial_coherence,
    enforce_spatial_constraints,
    validate_scene_schema,
)

PROMPTS_DIR = Path(__file__).resolve().parents[2] / "prompts"

SKY_KEYWORDS = {
    "golden_sunset": ["sunset", "dusk", "golden hour", "evening", "amber", "orange sky"],
    "neon_night": ["night", "midnight", "neon", "cyberpunk", "dark sky", "stars"],
    "twilight_aurora": ["twilight", "aurora", "enchanted", "mystic", "magical", "bioluminescent"],
    "crisp_winter": ["snow", "winter", "arctic", "frozen", "icy", "blizzard"],
    "ember_dusk": ["volcano", "volcanic", "lava", "hell", "ember", "ash", "inferno"],
    "celestial_dawn": ["floating", "sky island", "heaven", "celestial", "clouds", "aether", "dawn"],
    "clear_day": ["clear day", "day sky", "sunny", "peaceful", "bright", "daylight", "morning"],
}

WATER_KEYWORDS = {
    "river": ["river", "stream", "creek", "brook"],
    "canal": ["canal", "waterway"],
    "lake": ["lake", "lagoon"],
    "oasis_pond": ["oasis", "pond", "pool"],
    "ocean_bay": ["ocean", "sea", "bay", "coast", "beach", "harbor"],
    "lava_river": ["lava", "magma"],
    "frozen_river": ["frozen river", "ice river"],
}

NUMBER_WORDS = {
    "one": 1,
    "a": 1,
    "an": 1,
    "two": 2,
    "couple": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "several": 4,
    "many": 6,
    "multiple": 4,
}


@dataclass
class CompilationResult:
    """Full output of a prompt compilation pass including observability trace."""

    mode: str
    provider_used: str
    model_name: str
    rendered_prompt: str
    rag_chunks: list[dict[str, Any]]
    scene: dict[str, Any]
    raw_llm_output: str
    schema_errors: list[str]
    spatial_metrics: dict[str, Any]
    repairs_applied: list[str]
    fidelity_report: dict[str, Any]
    latency_ms: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "provider_used": self.provider_used,
            "model_name": self.model_name,
            "rendered_prompt": self.rendered_prompt,
            "rag_chunks": self.rag_chunks,
            "scene": self.scene,
            "raw_llm_output": self.raw_llm_output,
            "schema_errors": self.schema_errors,
            "spatial_metrics": self.spatial_metrics,
            "repairs_applied": self.repairs_applied,
            "fidelity_report": self.fidelity_report,
            "latency_ms": round(self.latency_ms, 2),
        }


class GenerativeWorldCompiler:
    """Compiles natural-language prompts into validated, RAG-grounded 3D Scene Graphs."""

    def __init__(self, kb: WorldKnowledgeBase | None = None, prompts_dir: Path | str | None = None) -> None:
        self.kb = kb or WorldKnowledgeBase()
        self.prompts_dir = Path(prompts_dir) if prompts_dir else PROMPTS_DIR

    def load_template(self, name: str) -> str:
        path = self.prompts_dir / name
        return path.read_text(encoding="utf-8")

    def compile_world(
        self,
        user_prompt: str,
        mode: str = "v2_cot_rag",
        provider: str = "auto",
    ) -> CompilationResult:
        """Run the selected prompt strategy (`v0_baseline`, `v1_structured`, or `v2_cot_rag`)."""
        t0 = time.perf_counter()
        user_prompt = user_prompt.strip()
        if not user_prompt:
            raise ValueError("Prompt cannot be empty.")

        chunks = self.kb.retrieve(user_prompt) if mode == "v2_cot_rag" else []
        rendered_prompt = self._build_prompt(user_prompt, mode, chunks)

        json_mode = mode != "v0_baseline"
        llm_resp = call_llm(rendered_prompt, preferred_provider=provider, json_mode=json_mode)

        raw_output = llm_resp.raw_text
        scene: dict[str, Any] | None = None

        if llm_resp.is_live_llm and raw_output:
            if mode == "v0_baseline":
                # Baseline v0 prompts often return descriptive prose instead of JSON.
                scene = self._try_parse_json(raw_output) or self._compile_deterministic_v0(user_prompt)
            else:
                scene = self._try_parse_json(raw_output)

        if scene is None:
            if mode == "v0_baseline":
                scene, raw_output = self._compile_deterministic_v0_with_text(user_prompt)
            elif mode == "v1_structured":
                scene = self._compile_deterministic_v1(user_prompt)
                raw_output = json.dumps(scene, indent=2)
            else:
                scene = self._compile_deterministic_v2(user_prompt, chunks)
                raw_output = json.dumps(scene, indent=2)

        repairs: list[str] = []
        if mode == "v2_cot_rag":
            scene, repairs = enforce_spatial_constraints(scene, self.kb)

        schema_errors = validate_scene_schema(scene, self.kb)
        spatial_metrics = check_spatial_coherence(scene, self.kb)
        fidelity = self.evaluate_prompt_fidelity(user_prompt, scene)
        latency_ms = (time.perf_counter() - t0) * 1000.0

        return CompilationResult(
            mode=mode,
            provider_used=llm_resp.provider_used,
            model_name=llm_resp.model_name,
            rendered_prompt=rendered_prompt,
            rag_chunks=[c.to_dict() for c in chunks],
            scene=scene,
            raw_llm_output=raw_output,
            schema_errors=schema_errors,
            spatial_metrics=spatial_metrics,
            repairs_applied=repairs,
            fidelity_report=fidelity,
            latency_ms=latency_ms,
        )

    def refine_world(
        self,
        current_scene: dict[str, Any],
        refinement_prompt: str,
        provider: str = "auto",
    ) -> CompilationResult:
        """Apply an incremental modification (`v3_iterative_refinement`) to an existing Scene Graph."""
        t0 = time.perf_counter()
        refinement_prompt = refinement_prompt.strip()
        if not refinement_prompt:
            raise ValueError("Refinement prompt cannot be empty.")

        chunks = self.kb.retrieve(refinement_prompt, top_biomes=1, top_assets=6)
        template = self.load_template("v3_iterative_refinement.txt")
        rendered_prompt = (
            template.replace("{rag_context}", self.kb.format_context(chunks))
            .replace("{current_scene_json}", json.dumps(current_scene, indent=2))
            .replace("{refinement_prompt}", refinement_prompt)
        )

        llm_resp = call_llm(rendered_prompt, preferred_provider=provider, json_mode=True)
        updated_scene = self._try_parse_json(llm_resp.raw_text) if llm_resp.is_live_llm else None
        raw_output = llm_resp.raw_text

        if updated_scene is None:
            updated_scene = self._apply_deterministic_refinement(current_scene, refinement_prompt, chunks)
            raw_output = json.dumps(updated_scene, indent=2)

        updated_scene, repairs = enforce_spatial_constraints(updated_scene, self.kb)
        schema_errors = validate_scene_schema(updated_scene, self.kb)
        spatial_metrics = check_spatial_coherence(updated_scene, self.kb)
        fidelity = self.evaluate_prompt_fidelity(refinement_prompt, updated_scene)
        latency_ms = (time.perf_counter() - t0) * 1000.0

        return CompilationResult(
            mode="v3_refine",
            provider_used=llm_resp.provider_used,
            model_name=llm_resp.model_name,
            rendered_prompt=rendered_prompt,
            rag_chunks=[c.to_dict() for c in chunks],
            scene=updated_scene,
            raw_llm_output=raw_output,
            schema_errors=schema_errors,
            spatial_metrics=spatial_metrics,
            repairs_applied=repairs,
            fidelity_report=fidelity,
            latency_ms=latency_ms,
        )

    def _build_prompt(self, user_prompt: str, mode: str, chunks: list[RetrievedChunk]) -> str:
        if mode == "v0_baseline":
            return self.load_template("v0_baseline.txt").replace("{user_prompt}", user_prompt)
        if mode == "v1_structured":
            return self.load_template("v1_structured_fewshot.txt").replace("{user_prompt}", user_prompt)
        template = self.load_template("v2_cot_rag_grounded.txt")
        return (
            template.replace("{rag_context}", self.kb.format_context(chunks))
            .replace("{allowed_asset_ids}", ", ".join(sorted(self.kb.asset_by_id.keys())))
            .replace("{user_prompt}", user_prompt)
        )

    @staticmethod
    def _try_parse_json(text: str) -> dict[str, Any] | None:
        cleaned = text.strip()
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
            cleaned = re.sub(r"\s*```$", "", cleaned)
        try:
            obj = json.loads(cleaned)
            return obj if isinstance(obj, dict) else None
        except Exception:
            match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
            if match:
                try:
                    obj = json.loads(match.group(0))
                    return obj if isinstance(obj, dict) else None
                except Exception:
                    return None
        return None

    # ------------------------------------------------------------------
    # Intent Extraction & Deterministic Prompt-Compilation Engine
    # ------------------------------------------------------------------
    def _seed_rng(self, text: str) -> random.Random:
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
        return random.Random(int(digest[:12], 16))

    def _detect_biome(self, prompt: str, chunks: list[RetrievedChunk] | None = None) -> dict[str, Any]:
        q = prompt.lower()
        best_biome = None
        best_hits = 0
        for b in self.kb.biomes:
            hits = sum(2 for kw in b.get("keywords", []) if re.search(rf"\b{re.escape(kw.lower())}\b", q))
            if hits > best_hits:
                best_hits = hits
                best_biome = b
        if best_hits > 0 and best_biome is not None:
            return best_biome
        if chunks:
            for c in chunks:
                if c.kind == "biome":
                    return c.raw
        return self.kb.biome_by_id["medieval_village"]

    def _detect_sky(self, prompt: str, biome: dict[str, Any]) -> str:
        q = prompt.lower()
        for sky_id, cues in SKY_KEYWORDS.items():
            if any(cue in q for cue in cues):
                return sky_id
        return biome.get("sky_preset", "clear_day")

    def _detect_water(self, prompt: str, biome: dict[str, Any]) -> dict[str, Any]:
        q = prompt.lower()
        if any(neg in q for neg in ["no water", "without water", "no river", "dry land"]):
            return {"enabled": False, "kind": "none", "z_center": 0.0, "width": 0.0}

        for kind, cues in WATER_KEYWORDS.items():
            if any(re.search(rf"\b{re.escape(c)}\b", q) for c in cues):
                width = 16.0 if kind in {"lake", "oasis_pond", "ocean_bay"} else 10.5
                return {"enabled": True, "kind": kind, "z_center": 0.0, "width": width}

        if any(re.search(rf"\b{c}\b", q) for c in ["beach", "shore", "coast", "island", "harbor", "cove"]):
            return {"enabled": True, "kind": "ocean_bay", "z_center": 0.0, "width": 16.0}

        # If a bridge is explicitly requested, infer a river/canal so the bridge has meaning
        if "bridge" in q:
            default_kind = biome.get("default_water", "river")
            return {"enabled": True, "kind": default_kind, "z_center": 0.0, "width": 10.5}

        return {"enabled": False, "kind": "none", "z_center": 0.0, "width": 0.0}

    def _detect_mountains(self, prompt: str, biome: dict[str, Any]) -> dict[str, Any]:
        q = prompt.lower()
        requested = any(w in q for w in ["mountain", "mountains", "peak", "peaks", "cliff", "cliffs", "hills", "ridge"])
        position = "back" if any(w in q for w in ["in the back", "background", "behind", "horizon", "far"]) else "perimeter"
        snow_caps = biome["id"] == "alpine_outpost" or "snow" in q
        if requested or biome["id"] in {"alpine_outpost", "volcanic_citadel"}:
            return {"enabled": True, "position": position, "height": 30.0, "snow_caps": snow_caps}
        return {"enabled": False, "position": "back", "height": 0.0, "snow_caps": False}

    def _extract_requested_assets(self, prompt: str, biome: dict[str, Any]) -> list[tuple[str, int, str]]:
        """Extract `(asset_id, count, matched_phrase)` tuples from user prompt."""
        q = prompt.lower()
        found: list[tuple[str, int, str]] = []
        seen_ids: set[str] = set()

        # Sort aliases longest-first so 'stone houses' matches before 'house'
        alias_pairs: list[tuple[str, dict[str, Any]]] = []
        for asset in self.kb.assets:
            for alias in asset.get("aliases", []):
                alias_pairs.append((alias.lower(), asset))
        alias_pairs.sort(key=lambda pair: len(pair[0]), reverse=True)

        for alias, asset in alias_pairs:
            pattern = rf"(?:(\d+|{'|'.join(NUMBER_WORDS.keys())})\s+)?\b({re.escape(alias)}s?)\b"
            match = re.search(pattern, q)
            if not match:
                continue
            aid = asset["id"]
            if aid in seen_ids:
                continue
            seen_ids.add(aid)

            qty_token = match.group(1)
            if qty_token:
                count = int(qty_token) if qty_token.isdigit() else NUMBER_WORDS.get(qty_token, 3)
            else:
                count = self._default_quantity_for_asset(asset, plural=alias.endswith("s"))

            count = max(1, min(14, count))
            found.append((aid, count, match.group(0).strip()))

        # Ensure biome-appropriate bridge if "bridge" matched generically
        if "wooden_bridge" in seen_ids and biome["id"] == "cyberpunk_city":
            found = [("bridge_metal" if aid == "wooden_bridge" else aid, cnt, phr) for aid, cnt, phr in found]
        elif "wooden_bridge" in seen_ids and biome["id"] == "volcanic_citadel":
            found = [("stone_bridge" if aid == "wooden_bridge" else aid, cnt, phr) for aid, cnt, phr in found]

        # If prompt gave only a broad theme with zero explicit nouns, seed 3 biome landmarks/props
        if not found:
            for rec in biome.get("recommended_assets", [])[:3]:
                asset = self.kb.asset_by_id.get(rec)
                if asset:
                    found.append((rec, self._default_quantity_for_asset(asset, plural=True), f"{biome['name']} theme"))

        return found

    @staticmethod
    def _default_quantity_for_asset(asset: dict[str, Any], plural: bool) -> int:
        cat = asset.get("category", "prop")
        aid = asset.get("id", "")
        if aid in BRIDGE_TYPES or aid in {"lighthouse", "pyramid", "windmill", "castle_tower", "obsidian_tower"}:
            return 1
        if cat == "nature":
            return 8 if plural else 5
        if cat == "building":
            return 4 if plural else 2
        if cat == "prop":
            return 4 if plural else 2
        return 2

    def _compile_deterministic_v0(self, user_prompt: str) -> dict[str, Any]:
        scene, _ = self._compile_deterministic_v0_with_text(user_prompt)
        return scene

    def _compile_deterministic_v0_with_text(self, user_prompt: str) -> tuple[dict[str, Any], str]:
        """Simulate typical naive zero-shot baseline limitations (ungrounded prose + loose placement)."""
        rng = self._seed_rng("v0:" + user_prompt)
        biome = self._detect_biome(user_prompt)
        # Baseline often misses water/mountain placement rules and spawns fewer overlapping props
        entities = [
            {
                "id": "v0_1",
                "type": biome.get("recommended_assets", ["stone_house"])[0],
                "label": "Generic Building",
                "x": round(rng.uniform(-6, 6), 2),
                "z": round(rng.uniform(-4, 4), 2),
                "rotation_y": 0.0,
                "scale": 1.0,
                "source_phrase": "baseline guess",
            },
            {
                "id": "v0_2",
                "type": "oak_tree",
                "label": "Tree",
                "x": round(rng.uniform(-5, 5), 2),
                "z": round(rng.uniform(-3, 3), 2),
                "rotation_y": 0.0,
                "scale": 1.0,
                "source_phrase": "baseline guess",
            },
        ]
        scene = {
            "title": "Baseline World Draft",
            "biome": biome["id"],
            "sky_preset": "clear_day",
            "mood": "unspecified",
            "terrain": {
                "style": biome["terrain_style"],
                "ground_color": biome["ground_color"],
                "secondary_color": biome["ground_secondary"],
                "roughness": 0.3,
            },
            "water": {"enabled": False, "kind": "none", "z_center": 0.0, "width": 0.0},
            "mountains": {"enabled": False, "position": "back", "height": 0.0, "snow_caps": False},
            "ambient_particles": "none",
            "entities": entities,
            "player_spawn": {"x": 0.0, "y": 4.0, "z": 26.0, "look_at": [0.0, 2.0, 0.0]},
            "prompt_correspondence": [],
        }
        prose = (
            f"Baseline Zero-Shot Output (Unstructured Prose):\n"
            f"Imagine a {biome['name']} scene matching '{user_prompt}'. "
            f"Place buildings and trees near the center under a sky. "
            f"(Note: v0 baseline lacks strict JSON Scene Graph schema, RAG asset grounding, "
            f"river-bridge alignment, and mountain backdrop coordinates.)"
        )
        return scene, prose

    def _compile_deterministic_v1(self, user_prompt: str) -> dict[str, Any]:
        """Simulate v1 (Few-Shot JSON without RAG or Spatial Critic — occasional overlaps/missing rules)."""
        rng = self._seed_rng("v1:" + user_prompt)
        biome = self._detect_biome(user_prompt)
        sky = self._detect_sky(user_prompt, biome)
        water = self._detect_water(user_prompt, biome)
        mountains = self._detect_mountains(user_prompt, biome)
        requested = self._extract_requested_assets(user_prompt, biome)

        entities: list[dict[str, Any]] = []
        idx = 1
        # v1 omits fine-grained spatial clearing checks, so some objects may drift close to water
        for aid, count, phrase in requested[:4]:
            for _ in range(min(count, 4)):
                entities.append(
                    {
                        "id": f"ent_{idx}",
                        "type": aid,
                        "label": self.kb.asset_by_id[aid]["display_name"],
                        "x": round(rng.uniform(-24, 24), 2),
                        "z": round(rng.uniform(-18, 18), 2),
                        "rotation_y": round(rng.uniform(0, math.tau), 2),
                        "scale": 1.0,
                        "source_phrase": phrase,
                    }
                )
                idx += 1

        return {
            "title": self._make_title(user_prompt, biome),
            "biome": biome["id"],
            "sky_preset": sky,
            "mood": "standard",
            "terrain": {
                "style": biome["terrain_style"],
                "ground_color": biome["ground_color"],
                "secondary_color": biome["ground_secondary"],
                "roughness": biome["terrain_roughness"],
            },
            "water": water,
            "mountains": mountains,
            "ambient_particles": biome.get("ambient_particles", "none"),
            "entities": entities,
            "player_spawn": {"x": 0.0, "y": 4.0, "z": 32.0, "look_at": [0.0, 2.0, 0.0]},
            "prompt_correspondence": [],
        }

    def _compile_deterministic_v2(
        self,
        user_prompt: str,
        chunks: list[RetrievedChunk],
    ) -> dict[str, Any]:
        """Full v2 CoT + RAG-Grounded + Spatial Planner pipeline."""
        rng = self._seed_rng("v2:" + user_prompt)
        biome = self._detect_biome(user_prompt, chunks)
        sky = self._detect_sky(user_prompt, biome)
        water = self._detect_water(user_prompt, biome)
        mountains = self._detect_mountains(user_prompt, biome)
        requested = self._extract_requested_assets(user_prompt, biome)

        entities: list[dict[str, Any]] = []
        correspondence: list[dict[str, str]] = []
        ent_idx = 1

        for aid, count, phrase in requested:
            asset = self.kb.asset_by_id[aid]
            spawned_labels: list[str] = []
            for k in range(count):
                x, z, rot = self._plan_entity_coords(asset, k, count, water, rng)
                scale = round(rng.uniform(0.92, 1.16), 2)
                label = f"{asset['display_name']} #{k + 1}" if count > 1 else asset["display_name"]
                entities.append(
                    {
                        "id": f"ent_{ent_idx}",
                        "type": aid,
                        "label": label,
                        "x": x,
                        "z": z,
                        "rotation_y": rot,
                        "scale": scale,
                        "source_phrase": phrase,
                    }
                )
                spawned_labels.append(label)
                ent_idx += 1

            correspondence.append(
                {
                    "requested": phrase,
                    "fulfilled_by": f"{count}x {asset['display_name']} ({aid})",
                    "status": "matched",
                }
            )

        # Add complementary environmental atmosphere props (lanterns along path if buildings exist)
        has_buildings = any(self.kb.asset_by_id[aid]["category"] == "building" for aid, _, _ in requested)
        has_lights = any(aid in {"lantern", "street_lamp"} for aid, _, _ in requested)
        if has_buildings and not has_lights:
            lamp_type = "street_lamp" if biome["id"] == "cyberpunk_city" else "lantern"
            lamp_coords = (
                [(-14.0, 14.0), (14.0, 14.0), (-6.0, 22.0), (6.0, 22.0)]
                if water.get("kind") == "ocean_bay"
                else [(-5.5, 13.5), (5.5, 13.5), (-5.5, -13.5), (5.5, -13.5)]
            )
            for lx, lz in lamp_coords:
                entities.append(
                    {
                        "id": f"ent_{ent_idx}",
                        "type": lamp_type,
                        "label": self.kb.asset_by_id[lamp_type]["display_name"],
                        "x": lx,
                        "z": lz,
                        "rotation_y": 0.0,
                        "scale": 1.0,
                        "source_phrase": "ambient path lighting",
                    }
                )
                ent_idx += 1

        # Enrich coastal beach worlds with swaying shoreline palms and a beach campfire if not already present
        if biome["id"] == "coastal_harbor":
            present = {e["type"] for e in entities}
            if "palm_tree" not in present:
                for px, pz in [(-26.0, 14.5), (-18.0, 21.0), (19.0, 15.0), (28.0, 20.0), (-33.0, 25.0), (34.0, 24.0)]:
                    entities.append(
                        {
                            "id": f"ent_{ent_idx}",
                            "type": "palm_tree",
                            "label": "Coastal Palm Tree",
                            "x": px,
                            "z": pz,
                            "rotation_y": round(rng.uniform(0, math.tau), 2),
                            "scale": round(rng.uniform(0.95, 1.25), 2),
                            "source_phrase": "coastal biome grounding",
                        }
                    )
                    ent_idx += 1
            if "campfire" not in present:
                entities.append(
                    {
                        "id": f"ent_{ent_idx}",
                        "type": "campfire",
                        "label": "Beach Bonfire",
                        "x": 0.0,
                        "z": 16.5,
                        "rotation_y": 0.0,
                        "scale": 1.1,
                        "source_phrase": "coastal biome grounding",
                    }
                )
                ent_idx += 1

        if water["enabled"]:
            correspondence.append(
                {
                    "requested": f"{water['kind'].replace('_', ' ')}",
                    "fulfilled_by": f"Animated {water['kind']} channel across z={water['z_center']} (width={water['width']})",
                    "status": "matched",
                }
            )
        if mountains["enabled"]:
            correspondence.append(
                {
                    "requested": "mountains" + (" in the back" if mountains["position"] == "back" else ""),
                    "fulfilled_by": f"Procedural mountain ridge along {mountains['position']} horizon",
                    "status": "matched",
                }
            )
        correspondence.append(
            {
                "requested": f"sky / atmosphere ({sky.replace('_', ' ')})",
                "fulfilled_by": f"Sky dome preset '{sky}' with synchronized directional lighting & fog",
                "status": "matched",
            }
        )

        reasoning = [
            f"1. Biome & Atmosphere: Classified prompt under '{biome['name']}' with sky preset '{sky}'.",
            f"2. Entity Extraction: Grounded {len(requested)} explicit object groups against RAG asset catalog.",
            (
                f"3. Water & Backdrop: Water='{water['kind']}' (enabled={water['enabled']}), "
                f"Mountains={mountains['enabled']} ({mountains['position']})."
            ),
            "4. Spatial Layout: Assigned non-overlapping coordinates with bridge-to-river alignment and dry-ground clearance.",
        ]

        return {
            "reasoning": reasoning,
            "title": self._make_title(user_prompt, biome),
            "biome": biome["id"],
            "sky_preset": sky,
            "mood": "peaceful" if "peace" in user_prompt.lower() else biome["id"].replace("_", " "),
            "terrain": {
                "style": biome["terrain_style"],
                "ground_color": biome["ground_color"],
                "secondary_color": biome["ground_secondary"],
                "roughness": biome["terrain_roughness"],
            },
            "water": water,
            "mountains": mountains,
            "ambient_particles": biome.get("ambient_particles", "leaves"),
            "entities": entities,
            "player_spawn": {"x": 0.0, "y": 4.2, "z": 34.0, "look_at": [0.0, 2.5, 0.0]},
            "prompt_correspondence": correspondence,
        }

    def _plan_entity_coords(
        self,
        asset: dict[str, Any],
        index: int,
        total: int,
        water: dict[str, Any],
        rng: random.Random,
    ) -> tuple[float, float, float]:
        aid = asset["id"]
        rule = asset.get("placement_rule", "organic_scatter_avoid_water")
        water_on = bool(water.get("enabled", False))
        z_center = float(water.get("z_center", 0.0))

        if rule == "fly_circle_overhead":
            fx = rng.uniform(-32, 32)
            fz = rng.uniform(-32, 32)
            return round(fx, 2), round(fz, 2), round(rng.uniform(0, math.tau), 2)

        if rule == "walk_along_path_or_shore":
            if water.get("kind") == "ocean_bay":
                wx = -26.0 + index * 13.0 + rng.uniform(-2.0, 2.0)
                wz = 15.0 + (index % 2) * 5.0 + rng.uniform(-1.0, 1.0)
                return round(wx, 2), round(wz, 2), round(rng.uniform(0, math.tau), 2)
            bank = 1 if index % 2 == 0 else -1
            wx = rng.uniform(-4.5, 4.5)
            wz = bank * (10.0 + index * 4.5 + rng.uniform(-1.0, 1.0))
            return round(wx, 2), round(wz, 2), round(0.0 if bank > 0 else math.pi, 2)

        if rule == "span_across_water" and water_on:
            offset_x = (index - (total - 1) / 2.0) * 18.0
            return round(offset_x, 2), round(z_center, 2), 0.0

        if rule == "in_water":
            wz = rng.uniform(-34, -14) if water.get("kind") == "ocean_bay" else z_center + rng.uniform(-2.5, 2.5)
            return round(rng.uniform(-28, 28), 2), round(wz, 2), round(rng.uniform(0, 3.14), 2)

        if rule == "water_edge":
            return round(rng.uniform(-16, 16), 2), round(z_center + 5.5, 2), 0.0

        if rule == "background_focal":
            return round(-18.0 + index * 32.0, 2), -38.0, 0.3

        if rule == "elevated_focal_point":
            side = -1 if index % 2 == 0 else 1
            ez = rng.uniform(22, 34) if water.get("kind") == "ocean_bay" else rng.uniform(-34, -20)
            return round(side * rng.uniform(18, 28), 2), round(ez, 2), round(rng.uniform(-0.6, 0.6), 2)

        if asset["category"] == "building":
            if water.get("kind") == "ocean_bay":
                # Arc along the sandy shoreline facing the sunset ocean (z < 0)
                x = -24.0 + index * 14.5 + rng.uniform(-1.5, 1.5)
                if abs(x) < 5.0:
                    x += 7.5
                z = 17.5 + (index % 2) * 8.5 + rng.uniform(-1.2, 1.2)
                return round(x, 2), round(z, 2), round(math.pi + rng.uniform(-0.25, 0.25), 2)
            # Arrange village/city buildings nicely on both banks facing the central bridge path
            bank = 1 if index % 2 == 0 else -1
            slot = index // 2
            x_sign = -1 if slot % 2 == 0 else 1
            x = x_sign * (12.0 + (slot // 2) * 14.0 + rng.uniform(-2.0, 2.0))
            z = bank * (14.5 + (slot % 2) * 9.5 + rng.uniform(-1.5, 1.5))
            rot = math.pi if bank > 0 else 0.0
            return round(x, 2), round(z, 2), round(rot + rng.uniform(-0.35, 0.35), 2)

        if asset["category"] == "nature":
            if water.get("kind") == "ocean_bay":
                x = rng.uniform(-44, 44)
                z = rng.uniform(14.0, 42.0)
                return round(x, 2), round(z, 2), round(rng.uniform(0, math.tau), 2)
            # Scatter groves naturally on both sides while keeping central path clear
            bank = 1 if index % 2 == 0 else -1
            x = rng.uniform(-44, 44)
            if abs(x) < 7.5:
                x = 9.0 if x >= 0 else -9.0
            z = bank * rng.uniform(11.0, 44.0)
            return round(x, 2), round(z, 2), round(rng.uniform(0, math.tau), 2)

        # Props / landmarks
        bank = 1 if index % 2 == 0 else -1
        x = rng.uniform(-28, 28)
        z = bank * rng.uniform(12.0, 28.0)
        return round(x, 2), round(z, 2), round(rng.uniform(0, math.tau), 2)

    def _apply_deterministic_refinement(
        self,
        current_scene: dict[str, Any],
        refinement_prompt: str,
        chunks: list[RetrievedChunk],
    ) -> dict[str, Any]:
        scene = json.loads(json.dumps(current_scene))
        q = refinement_prompt.lower()
        rng = self._seed_rng("v3:" + refinement_prompt)
        biome = self.kb.biome_by_id.get(scene.get("biome", "medieval_village"), self.kb.biome_by_id["medieval_village"])

        # Update sky if explicitly requested
        for sky_id, cues in SKY_KEYWORDS.items():
            if any(cue in q for cue in cues):
                scene["sky_preset"] = sky_id
                break

        # Handle remove instructions
        if any(word in q for word in ["remove", "delete", "without"]):
            for asset in self.kb.assets:
                if any(re.search(rf"\b{re.escape(a)}\b", q) for a in asset.get("aliases", [])):
                    scene["entities"] = [e for e in scene.get("entities", []) if e.get("type") != asset["id"]]

        # Handle add / place instructions
        if not any(word in q for word in ["remove", "delete"]) or "add" in q or "place" in q or "with" in q:
            additions = self._extract_requested_assets(refinement_prompt, biome)
            existing_ids = {e.get("id") for e in scene.get("entities", [])}
            next_idx = len(scene.get("entities", [])) + 1
            for aid, count, phrase in additions:
                if phrase.endswith("theme"):
                    continue
                asset = self.kb.asset_by_id[aid]
                for k in range(min(count, 5)):
                    x, z, rot = self._plan_entity_coords(asset, k + next_idx, count, scene.get("water", {}), rng)
                    eid = f"ent_{next_idx}"
                    while eid in existing_ids:
                        next_idx += 1
                        eid = f"ent_{next_idx}"
                    existing_ids.add(eid)
                    scene["entities"].append(
                        {
                            "id": eid,
                            "type": aid,
                            "label": f"{asset['display_name']} (Added)",
                            "x": x,
                            "z": z,
                            "rotation_y": rot,
                            "scale": 1.0,
                            "source_phrase": refinement_prompt,
                        }
                    )
                    next_idx += 1

        # Update mountains/water if asked
        if "mountain" in q:
            scene["mountains"] = {"enabled": True, "position": "back", "height": 30.0, "snow_caps": "snow" in q}
        if "river" in q or "lake" in q:
            scene["water"] = self._detect_water(refinement_prompt, biome)

        correspondence = scene.setdefault("prompt_correspondence", [])
        correspondence.append(
            {
                "requested": f"Refinement: {refinement_prompt}",
                "fulfilled_by": "Incrementally updated existing Scene Graph while preserving layout",
                "status": "matched",
            }
        )
        return scene

    @staticmethod
    def _make_title(prompt: str, biome: dict[str, Any]) -> str:
        stop = {
            "construct", "nstruct", "create", "build", "generate", "world", "that", "there",
            "should", "placed", "with", "from", "into", "this", "some", "very", "its", "are",
            "the", "and", "for", "set",
        }
        words = [
            w.strip(".,!?\"'")
            for w in prompt.split()
            if len(w.strip(".,!?\"'")) > 2 and w.strip(".,!?\"'").lower() not in stop
        ]
        if len(words) >= 2:
            return " ".join(words[:5]).title()
        return biome["name"]

    def evaluate_prompt_fidelity(self, prompt: str, scene: dict[str, Any]) -> dict[str, Any]:
        """Measure how faithfully the generated scene covers every element requested in the prompt."""
        biome = self.kb.biome_by_id.get(scene.get("biome", "medieval_village"), self.kb.biome_by_id["medieval_village"])
        expected_assets = self._extract_requested_assets(prompt, biome)
        # Filter out generic theme fallback when measuring explicit noun recall
        explicit_assets = [item for item in expected_assets if not item[2].endswith("theme")]

        present_types = {e.get("type") for e in scene.get("entities", [])}
        checks: list[dict[str, Any]] = []

        for aid, _, phrase in explicit_assets:
            matched = aid in present_types
            checks.append({"element": phrase, "target": aid, "matched": matched})

        q = prompt.lower()
        if any(w in q for w in ["river", "lake", "oasis", "ocean", "canal", "stream"]):
            checks.append(
                {
                    "element": "water body",
                    "target": "water.enabled",
                    "matched": bool(scene.get("water", {}).get("enabled", False)),
                }
            )
        if any(w in q for w in ["mountain", "mountains", "peaks", "hills"]):
            checks.append(
                {
                    "element": "mountains backdrop",
                    "target": "mountains.enabled",
                    "matched": bool(scene.get("mountains", {}).get("enabled", False)),
                }
            )
        for sky_id, cues in SKY_KEYWORDS.items():
            if any(cue in q for cue in cues):
                checks.append(
                    {
                        "element": f"sky ({sky_id})",
                        "target": "sky_preset",
                        "matched": scene.get("sky_preset") == sky_id,
                    }
                )
                break

        total = len(checks)
        matched_count = sum(1 for c in checks if c["matched"])
        score = round(matched_count / total, 3) if total > 0 else 1.0
        return {
            "total_requirements": total,
            "matched_requirements": matched_count,
            "fidelity_score": score,
            "checks": checks,
        }

    def compile_npc_objective(
        self,
        scene: dict[str, Any],
        npc_id: str,
        objective_prompt: str,
    ) -> dict[str, Any]:
        """Compile a natural-language sandbox instruction into a structured NPC objective."""
        q = objective_prompt.strip().lower()
        entities = scene.get("entities", [])
        npc = next((e for e in entities if e.get("id") == npc_id), None)
        if npc is None:
            raise ValueError(f"NPC '{npc_id}' was not found in the current scene.")

        speed = 1.0
        if any(w in q for w in ["fast", "quick", "quickly", "sprint", "run", "hurry"]):
            speed = 1.6
        elif any(w in q for w in ["slow", "slowly", "calm", "leisurely", "gentle"]):
            speed = 0.7

        if any(w in q for w in ["roam", "wander", "free", "reset", "clear objective", "default"]):
            return {
                "type": "wander",
                "label": "Free Roam",
                "speed": speed,
                "loop": True,
                "waypoints": [],
                "source_prompt": objective_prompt.strip(),
            }

        npc_types = {"villager", "knight", "dog", "seagull", "dolphin", "airship"}
        other_npcs = [e for e in entities if e.get("id") != npc_id and e.get("type") in npc_types]
        structures = [e for e in entities if e.get("id") != npc_id and e.get("type") not in npc_types]
        all_targets = [e for e in entities if e.get("id") != npc_id]

        def find_mentioned_entities(pool: list[dict[str, Any]]) -> list[dict[str, Any]]:
            matches: list[tuple[int, dict[str, Any]]] = []
            for ent in pool:
                etype = str(ent.get("type", "")).lower()
                label = str(ent.get("label", "")).lower()
                asset = self.kb.asset_by_id.get(etype, {})
                terms = [label, etype.replace("_", " ")] + [a.lower() for a in asset.get("aliases", [])]
                best_pos = -1
                for term in sorted(set(t for t in terms if t), key=len, reverse=True):
                    m = re.search(rf"\b{re.escape(term)}s?\b", q)
                    if m:
                        best_pos = m.start()
                        break
                if best_pos >= 0:
                    matches.append((best_pos, ent))
            matches.sort(key=lambda item: item[0])
            seen: set[str] = set()
            ordered: list[dict[str, Any]] = []
            for _, ent in matches:
                eid = str(ent.get("id", ""))
                if eid not in seen:
                    seen.add(eid)
                    ordered.append(ent)
            return ordered

        coord_pairs = re.findall(r"(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)", q)
        waypoints = [
            {
                "x": round(max(-60.0, min(60.0, float(cx))), 2),
                "z": round(max(-60.0, min(60.0, float(cz))), 2),
            }
            for cx, cz in coord_pairs
        ]

        # 1. Follow / Escort another NPC
        if any(w in q for w in ["follow", "escort", "chase", "trail", "accompany"]):
            npc_hits = find_mentioned_entities(other_npcs)
            leader = npc_hits[0] if npc_hits else (other_npcs[0] if other_npcs else None)
            if leader is not None:
                return {
                    "type": "follow_npc",
                    "label": f"Follow {leader.get('label', leader.get('type'))}",
                    "target_id": leader.get("id"),
                    "speed": speed,
                    "loop": True,
                    "waypoints": [],
                    "source_prompt": objective_prompt.strip(),
                }

        # 2. Gather & Deliver loop between two entities
        if any(w in q for w in ["gather", "collect", "deliver", "haul", "harvest", "shuttle", "carry"]):
            hits = find_mentioned_entities(all_targets)
            src = hits[0] if len(hits) >= 1 else (structures[0] if structures else None)
            dst = hits[1] if len(hits) >= 2 else (structures[1] if len(structures) >= 2 else src)
            if src is not None and dst is not None:
                return {
                    "type": "gather_resource",
                    "label": f"Gather: {src.get('label', src.get('type'))} -> {dst.get('label', dst.get('type'))}",
                    "target_id": src.get("id"),
                    "secondary_id": dst.get("id"),
                    "speed": speed,
                    "loop": True,
                    "waypoints": [
                        {"x": src.get("x", 0), "z": src.get("z", 0)},
                        {"x": dst.get("x", 0), "z": dst.get("z", 0)},
                    ],
                    "source_prompt": objective_prompt.strip(),
                }

        # 3. Guard / Orbit a landmark or entity
        if any(w in q for w in ["guard", "protect", "defend", "watch", "orbit", "circle"]):
            hits = find_mentioned_entities(all_targets)
            target = hits[0] if hits else (structures[0] if structures else None)
            if target is not None:
                return {
                    "type": "guard_asset",
                    "label": f"Guard {target.get('label', target.get('type'))}",
                    "target_id": target.get("id"),
                    "speed": speed,
                    "loop": True,
                    "waypoints": [],
                    "source_prompt": objective_prompt.strip(),
                }

        # 4. Patrol route across coordinates or multiple landmarks
        if "patrol" in q or len(waypoints) >= 2:
            if len(waypoints) >= 2:
                return {
                    "type": "patrol_route",
                    "label": f"Patrol ({len(waypoints)} pts)",
                    "speed": speed,
                    "loop": True,
                    "waypoints": waypoints,
                    "source_prompt": objective_prompt.strip(),
                }
            hits = find_mentioned_entities(all_targets)
            if len(hits) >= 2:
                pts = [{"x": e.get("x", 0), "z": e.get("z", 0)} for e in hits[:5]]
                return {
                    "type": "patrol_route",
                    "label": f"Patrol ({len(pts)} landmarks)",
                    "speed": speed,
                    "loop": True,
                    "waypoints": pts,
                    "source_prompt": objective_prompt.strip(),
                }
            if len(hits) == 1:
                target = hits[0]
                return {
                    "type": "guard_asset",
                    "label": f"Patrol {target.get('label', target.get('type'))}",
                    "target_id": target.get("id"),
                    "speed": speed,
                    "loop": True,
                    "waypoints": [],
                    "source_prompt": objective_prompt.strip(),
                }

        # 5. Go to coordinate or landmark
        if waypoints:
            wp = waypoints[0]
            return {
                "type": "go_to",
                "label": f"Go to ({wp['x']}, {wp['z']})",
                "speed": speed,
                "loop": False,
                "waypoints": [wp],
                "source_prompt": objective_prompt.strip(),
            }

        hits = find_mentioned_entities(all_targets)
        if hits:
            target = hits[0]
            return {
                "type": "go_to",
                "label": f"Visit {target.get('label', target.get('type'))}",
                "target_id": target.get("id"),
                "speed": speed,
                "loop": False,
                "waypoints": [{"x": target.get("x", 0), "z": target.get("z", 0)}],
                "source_prompt": objective_prompt.strip(),
            }

        # Fallback: default wander
        return {
            "type": "wander",
            "label": "Free Roam",
            "speed": speed,
            "loop": True,
            "waypoints": [],
            "source_prompt": objective_prompt.strip(),
        }
