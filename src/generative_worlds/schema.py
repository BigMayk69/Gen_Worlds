"""Scene Graph schema validation, spatial constraint enforcement, and fidelity scoring."""

from __future__ import annotations

import math
from typing import Any

from .rag import WorldKnowledgeBase

VALID_SKY_PRESETS = {
    "clear_day",
    "golden_sunset",
    "neon_night",
    "twilight_aurora",
    "crisp_winter",
    "ember_dusk",
    "celestial_dawn",
}

VALID_WATER_KINDS = {
    "river",
    "lake",
    "oasis_pond",
    "canal",
    "ocean_bay",
    "lava_river",
    "frozen_river",
    "pond",
    "none",
}

BRIDGE_TYPES = {"wooden_bridge", "stone_bridge", "bridge_metal"}
WATER_ALLOWED_TYPES = BRIDGE_TYPES | {"wooden_dock", "sailboat", "dolphin", "seagull", "airship"}


def validate_scene_schema(scene: dict[str, Any], kb: WorldKnowledgeBase) -> list[str]:
    """Validate structural integrity and RAG grounding of a Scene Graph dict."""
    errors: list[str] = []
    required_keys = ["title", "biome", "sky_preset", "terrain", "water", "mountains", "entities", "player_spawn"]
    for key in required_keys:
        if key not in scene:
            errors.append(f"Missing required top-level key: '{key}'")

    if "biome" in scene and scene["biome"] not in kb.biome_by_id:
        errors.append(f"Unknown biome '{scene['biome']}'; expected one of {sorted(kb.biome_by_id)}")

    if "sky_preset" in scene and scene["sky_preset"] not in VALID_SKY_PRESETS:
        errors.append(f"Invalid sky_preset '{scene['sky_preset']}'")

    water = scene.get("water")
    if not isinstance(water, dict):
        errors.append("'water' must be an object")
    else:
        kind = water.get("kind", "none")
        if kind not in VALID_WATER_KINDS:
            errors.append(f"Invalid water.kind '{kind}'")

    entities = scene.get("entities")
    if not isinstance(entities, list):
        errors.append("'entities' must be a list")
    else:
        for idx, ent in enumerate(entities):
            if not isinstance(ent, dict):
                errors.append(f"Entity at index {idx} is not an object")
                continue
            etype = ent.get("type")
            if etype not in kb.asset_by_id:
                errors.append(f"Entity {idx} uses ungrounded asset type '{etype}'")
            for coord in ("x", "z"):
                val = ent.get(coord)
                if not isinstance(val, (int, float)):
                    errors.append(f"Entity {idx} missing numeric '{coord}'")

    return errors


def check_spatial_coherence(scene: dict[str, Any], kb: WorldKnowledgeBase) -> dict[str, Any]:
    """Inspect spatial constraints (water clearance, bridge alignment, overlap)."""
    water = scene.get("water", {})
    water_enabled = bool(water.get("enabled", False)) and water.get("kind", "none") != "none"
    water_kind = water.get("kind", "none")
    z_center = float(water.get("z_center", 0.0))
    water_width = float(water.get("width", 10.0))
    half_water = water_width / 2.0

    entities = scene.get("entities", [])
    water_overlaps = 0
    bridge_misaligned = 0
    entity_collisions = 0

    for i, ent in enumerate(entities):
        etype = ent.get("type", "")
        x = float(ent.get("x", 0.0))
        z = float(ent.get("z", 0.0))
        asset = kb.asset_by_id.get(etype, {})
        avoid_water = asset.get("avoid_water", True)
        radius = float(asset.get("footprint_radius", 3.0))

        if water_enabled and avoid_water:
            if water_kind in {"river", "canal", "lava_river", "frozen_river"}:
                if abs(z - z_center) < (half_water + radius * 0.55):
                    water_overlaps += 1
            elif water_kind in {"lake", "oasis_pond", "pond"}:
                if math.hypot(x, z - z_center) < (half_water + radius * 0.6):
                    water_overlaps += 1
            elif water_kind == "ocean_bay":
                if z < (z_center + half_water * 0.5):
                    water_overlaps += 1

        if etype in BRIDGE_TYPES and water_enabled and water_kind in {"river", "canal", "lava_river", "frozen_river"}:
            if abs(z - z_center) > 3.5:
                bridge_misaligned += 1

        for j in range(i + 1, len(entities)):
            other = entities[j]
            other_type = other.get("type", "")
            other_asset = kb.asset_by_id.get(other_type, {})
            if asset.get("placement_rule") == "fly_circle_overhead" or other_asset.get("placement_rule") == "fly_circle_overhead":
                continue
            other_radius = float(other_asset.get("footprint_radius", 3.0))
            dist = math.hypot(x - float(other.get("x", 0.0)), z - float(other.get("z", 0.0)))
            min_dist = (radius + other_radius) * 0.72
            if dist < min_dist and not (etype in WATER_ALLOWED_TYPES and other_type in WATER_ALLOWED_TYPES):
                entity_collisions += 1

    issues = water_overlaps + bridge_misaligned + entity_collisions
    coherence_score = max(0.0, 1.0 - 0.18 * issues)
    return {
        "water_overlaps": water_overlaps,
        "bridge_misaligned": bridge_misaligned,
        "entity_collisions": entity_collisions,
        "total_issues": issues,
        "coherence_score": round(coherence_score, 3),
    }


def enforce_spatial_constraints(scene: dict[str, Any], kb: WorldKnowledgeBase) -> tuple[dict[str, Any], list[str]]:
    """Repair spatial constraint violations (Critic/Refiner pass) and log fixes."""
    repairs: list[str] = []
    water = scene.setdefault("water", {"enabled": False, "kind": "none", "z_center": 0.0, "width": 10.0})
    water_enabled = bool(water.get("enabled", False)) and water.get("kind", "none") != "none"
    water_kind = water.get("kind", "none")
    z_center = float(water.get("z_center", 0.0))
    water_width = float(water.get("width", 10.0))
    half_water = water_width / 2.0

    entities = scene.get("entities", [])

    # Pass 1: Align bridges, docks, and enforce water-edge clearances
    for ent in entities:
        etype = ent.get("type", "")
        if etype not in kb.asset_by_id:
            ent["type"] = "stone_house"
            repairs.append(f"Grounded unknown entity '{etype}' to 'stone_house'")
            etype = "stone_house"

        asset = kb.asset_by_id[etype]
        radius = float(asset.get("footprint_radius", 3.0))
        x = max(-62.0, min(62.0, float(ent.get("x", 0.0))))
        z = max(-62.0, min(62.0, float(ent.get("z", 0.0))))

        if etype in BRIDGE_TYPES and water_enabled and water_kind in {"river", "canal", "lava_river", "frozen_river"}:
            if abs(z - z_center) > 0.5:
                z = z_center
                ent["rotation_y"] = 0.0
                repairs.append(f"Aligned {etype} across river at z={z_center:.1f}")

        if water_enabled and asset.get("avoid_water", True):
            min_clear = half_water + radius * 0.75 + 1.5
            if water_kind in {"river", "canal", "lava_river", "frozen_river"}:
                if abs(z - z_center) < min_clear:
                    direction = -1.0 if z < z_center else 1.0
                    z = z_center + direction * min_clear
                    repairs.append(f"Moved {etype} out of river clearance to z={z:.1f}")
            elif water_kind in {"lake", "oasis_pond", "pond"}:
                dist = math.hypot(x, z - z_center)
                if dist < min_clear:
                    angle = math.atan2(z - z_center, x) if dist > 0.01 else 0.7
                    x = math.cos(angle) * (min_clear + 2.0)
                    z = z_center + math.sin(angle) * (min_clear + 2.0)
                    repairs.append(f"Moved {etype} outside pond perimeter")
            elif water_kind == "ocean_bay":
                shore_z = z_center + half_water * 0.5 + radius * 0.75 + 2.0
                if z < shore_z:
                    z = shore_z
                    repairs.append(f"Moved {etype} onto dry coastal shore at z={z:.1f}")

        ent["x"] = round(max(-62.0, min(62.0, x)), 2)
        ent["z"] = round(max(-62.0, min(62.0, z)), 2)

    # Pass 2: Iterative collision relaxation while preserving water clearance
    for _ in range(3):
        for i in range(len(entities)):
            ei = entities[i]
            if kb.asset_by_id[ei["type"]].get("placement_rule") == "fly_circle_overhead":
                continue
            ri = float(kb.asset_by_id[ei["type"]].get("footprint_radius", 3.0))
            for j in range(i + 1, len(entities)):
                ej = entities[j]
                if kb.asset_by_id[ej["type"]].get("placement_rule") == "fly_circle_overhead":
                    continue
                rj = float(kb.asset_by_id[ej["type"]].get("footprint_radius", 3.0))
                min_sep = (ri + rj) * 0.85
                dx = float(ej["x"]) - float(ei["x"])
                dz = float(ej["z"]) - float(ei["z"])
                dist = math.hypot(dx, dz)
                if dist < min_sep:
                    angle = math.atan2(dz, dx) if dist > 0.05 else 0.4 + i * 0.3
                    shift = min_sep - dist + 1.0
                    new_x = max(-62.0, min(62.0, float(ej["x"]) + math.cos(angle) * shift))
                    new_z = max(-62.0, min(62.0, float(ej["z"]) + math.sin(angle) * shift))
                    # Keep dry objects away from river/ocean after push
                    if water_enabled and kb.asset_by_id[ej["type"]].get("avoid_water", True):
                        if water_kind in {"river", "canal", "lava_river", "frozen_river"}:
                            min_clear = half_water + rj * 0.75 + 1.5
                            if abs(new_z - z_center) < min_clear:
                                new_z = z_center + (1.0 if new_z >= z_center else -1.0) * min_clear
                        elif water_kind == "ocean_bay":
                            shore_z = z_center + half_water * 0.5 + rj * 0.75 + 2.0
                            new_z = max(shore_z, new_z)
                    ej["x"] = round(new_x, 2)
                    ej["z"] = round(new_z, 2)

    return scene, repairs
