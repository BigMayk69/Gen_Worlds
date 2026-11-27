"""Unit and integration tests for Generative Worlds."""

from __future__ import annotations

import io
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from generative_worlds.compiler import GenerativeWorldCompiler
from generative_worlds.evaluator import run_benchmark
from generative_worlds.rag import WorldKnowledgeBase
from generative_worlds.schema import validate_scene_schema
from server import WorldRequestHandler


class _DummyHandler(WorldRequestHandler):
    """In-memory HTTP handler harness that avoids socket binding restrictions."""

    def __init__(self, method: str, path: str, body: dict | None = None) -> None:
        self.path = path
        self.command = method
        self.request_version = "HTTP/1.1"
        raw_body = json.dumps(body).encode("utf-8") if body is not None else b""
        self.rfile = io.BytesIO(raw_body)
        self.wfile = io.BytesIO()
        self.headers = {"Content-Length": str(len(raw_body))}
        self._status = 200
        self._resp_headers: dict[str, str] = {}

    def send_response(self, code: int, message: str | None = None) -> None:
        self._status = code

    def send_header(self, keyword: str, value: str) -> None:
        self._resp_headers[keyword] = value

    def end_headers(self) -> None:
        pass

    def response_json(self) -> tuple[int, dict]:
        return self._status, json.loads(self.wfile.getvalue().decode("utf-8"))


class TestRAGAndCompiler(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.kb = WorldKnowledgeBase()
        cls.compiler = GenerativeWorldCompiler(kb=cls.kb)

    def test_rag_retrieves_medieval_biome_and_assets(self) -> None:
        prompt = (
            "Construct a 3D world that is placed in a medieval village in peace. "
            "There should be stone houses, wooden bridge, trees, river, mountains in the back, and a clear day sky."
        )
        chunks = self.kb.retrieve(prompt)
        ids = {c.chunk_id for c in chunks}
        self.assertIn("medieval_village", ids)
        self.assertIn("stone_house", ids)
        self.assertIn("wooden_bridge", ids)

    def test_m1_medieval_village_full_correspondence(self) -> None:
        prompt = (
            "Construct a 3D world that is placed in a medieval village in peace. "
            "There should be stone houses, wooden bridge, trees, river, mountains in the back, and a clear day sky."
        )
        res = self.compiler.compile_world(prompt, mode="v2_cot_rag", provider="deterministic")
        self.assertEqual(res.schema_errors, [])
        self.assertEqual(res.scene["biome"], "medieval_village")
        self.assertEqual(res.scene["sky_preset"], "clear_day")
        self.assertTrue(res.scene["water"]["enabled"])
        self.assertEqual(res.scene["water"]["kind"], "river")
        self.assertTrue(res.scene["mountains"]["enabled"])
        self.assertEqual(res.scene["mountains"]["position"], "back")
        self.assertEqual(res.fidelity_report["fidelity_score"], 1.0)
        self.assertEqual(res.spatial_metrics["coherence_score"], 1.0)

        bridges = [e for e in res.scene["entities"] if e["type"] == "wooden_bridge"]
        self.assertGreaterEqual(len(bridges), 1)
        self.assertAlmostEqual(bridges[0]["z"], 0.0, delta=0.5)

    def test_v0_vs_v2_ablation_improvement(self) -> None:
        prompt = "A cyberpunk neon city at night with skyscrapers, cyber stalls, and a bridge over a canal."
        v0 = self.compiler.compile_world(prompt, mode="v0_baseline", provider="deterministic")
        v2 = self.compiler.compile_world(prompt, mode="v2_cot_rag", provider="deterministic")
        self.assertGreaterEqual(v2.fidelity_report["fidelity_score"], v0.fidelity_report["fidelity_score"])
        self.assertEqual(v2.schema_errors, [])
        self.assertEqual(v2.scene["biome"], "cyberpunk_city")
        self.assertEqual(v2.scene["sky_preset"], "neon_night")

    def test_iterative_refinement_preserves_and_adds(self) -> None:
        base = self.compiler.compile_world(
            "A peaceful medieval village with stone houses, trees, and a river.",
            mode="v2_cot_rag",
            provider="deterministic",
        )
        initial_count = len(base.scene["entities"])
        refined = self.compiler.refine_world(
            base.scene,
            "Add a castle tower and change the sky to golden sunset.",
            provider="deterministic",
        )
        self.assertEqual(refined.schema_errors, [])
        self.assertEqual(refined.scene["sky_preset"], "golden_sunset")
        types = {e["type"] for e in refined.scene["entities"]}
        self.assertIn("castle_tower", types)
        self.assertGreater(len(refined.scene["entities"]), initial_count)
        self.assertEqual(validate_scene_schema(refined.scene, self.kb), [])

    def test_coastal_beach_sunset_huts(self) -> None:
        prompt = "construct a 3D world that is set on a beach its sunset and there are small huts"
        res = self.compiler.compile_world(prompt, mode="v2_cot_rag", provider="deterministic")
        self.assertEqual(res.schema_errors, [])
        self.assertEqual(res.scene["biome"], "coastal_harbor")
        self.assertEqual(res.scene["sky_preset"], "golden_sunset")
        self.assertEqual(res.scene["water"]["kind"], "ocean_bay")
        types = {e["type"] for e in res.scene["entities"]}
        self.assertIn("cottage", types)
        self.assertIn("palm_tree", types)
        self.assertEqual(res.fidelity_report["fidelity_score"], 1.0)
        self.assertEqual(res.spatial_metrics["coherence_score"], 1.0)

    def test_animated_entities_generation_and_refinement(self) -> None:
        prompt = "A medieval kingdom with 2 villagers, a knight, and 3 seagulls in the sky"
        res = self.compiler.compile_world(prompt, mode="v2_cot_rag", provider="deterministic")
        self.assertEqual(res.schema_errors, [])
        types = {e["type"] for e in res.scene["entities"]}
        self.assertIn("villager", types)
        self.assertIn("knight", types)
        self.assertIn("seagull", types)
        self.assertEqual(res.fidelity_report["fidelity_score"], 1.0)

        ref = self.compiler.refine_world(res.scene, "Add a dog and an airship", provider="deterministic")
        self.assertEqual(ref.schema_errors, [])
        ref_types = {e["type"] for e in ref.scene["entities"]}
        self.assertIn("dog", ref_types)
        self.assertIn("airship", ref_types)

    def test_npc_objective_compiler_modes(self) -> None:
        res = self.compiler.compile_world(
            "A medieval village with stone houses, oak trees, a wooden bridge over a river, 2 villagers, a knight, and a dog.",
            mode="v2_cot_rag",
            provider="deterministic",
        )
        scene = res.scene
        knight = next(e for e in scene["entities"] if e["type"] == "knight")
        dog = next(e for e in scene["entities"] if e["type"] == "dog")
        villager = next(e for e in scene["entities"] if e["type"] == "villager")

        guard_obj = self.compiler.compile_npc_objective(scene, knight["id"], "Guard the wooden bridge")
        self.assertEqual(guard_obj["type"], "guard_asset")
        self.assertTrue(guard_obj.get("target_id"))

        follow_obj = self.compiler.compile_npc_objective(scene, dog["id"], "Follow the villager quickly")
        self.assertEqual(follow_obj["type"], "follow_npc")
        self.assertEqual(follow_obj["speed"], 1.6)

        gather_obj = self.compiler.compile_npc_objective(
            scene, villager["id"], "Gather from oak tree and deliver to stone house"
        )
        self.assertEqual(gather_obj["type"], "gather_resource")
        self.assertTrue(gather_obj.get("target_id"))
        self.assertTrue(gather_obj.get("secondary_id"))

        patrol_obj = self.compiler.compile_npc_objective(scene, knight["id"], "Patrol to 10, 5 and -10, 12")
        self.assertEqual(patrol_obj["type"], "patrol_route")
        self.assertEqual(len(patrol_obj["waypoints"]), 2)

        roam_obj = self.compiler.compile_npc_objective(scene, knight["id"], "Reset to free roam")
        self.assertEqual(roam_obj["type"], "wander")

    def test_benchmark_runs_cleanly(self) -> None:
        summary = run_benchmark(provider="deterministic")
        strats = summary["strategies"]
        self.assertEqual(strats["v2_cot_rag"]["schema_validity_rate"], 1.0)
        self.assertGreater(strats["v2_cot_rag"]["avg_fidelity_score"], strats["v0_baseline"]["avg_fidelity_score"])


class TestHTTPHandlers(unittest.TestCase):
    def test_health_presets_and_generate_handlers(self) -> None:
        h_health = _DummyHandler("GET", "/api/health")
        h_health.do_GET()
        status, health = h_health.response_json()
        self.assertEqual(status, 200)
        self.assertEqual(health["status"], "ok")
        self.assertGreaterEqual(health["knowledge_base"]["assets"], 25)

        h_gen = _DummyHandler(
            "POST",
            "/api/generate",
            {
                "prompt": "A desert oasis with palm trees and a pyramid at sunset.",
                "mode": "v2_cot_rag",
                "provider": "deterministic",
            },
        )
        h_gen.do_POST()
        status, payload = h_gen.response_json()
        self.assertEqual(status, 200)
        self.assertEqual(payload["scene"]["biome"], "desert_oasis")
        self.assertEqual(payload["schema_errors"], [])

        h_ref = _DummyHandler(
            "POST",
            "/api/refine",
            {
                "scene": payload["scene"],
                "refinement_prompt": "Add two campfires.",
                "provider": "deterministic",
            },
        )
        h_ref.do_POST()
        status, ref_payload = h_ref.response_json()
        self.assertEqual(status, 200)
        self.assertIn("campfire", {e["type"] for e in ref_payload["scene"]["entities"]})

        h_npc_gen = _DummyHandler(
            "POST",
            "/api/generate",
            {
                "prompt": "A medieval village with a castle tower, a villager, and a knight.",
                "mode": "v2_cot_rag",
                "provider": "deterministic",
            },
        )
        h_npc_gen.do_POST()
        status, npc_scene_payload = h_npc_gen.response_json()
        self.assertEqual(status, 200)
        knight_ent = next(e for e in npc_scene_payload["scene"]["entities"] if e["type"] == "knight")

        h_obj = _DummyHandler(
            "POST",
            "/api/npc-objective",
            {
                "scene": npc_scene_payload["scene"],
                "npc_id": knight_ent["id"],
                "objective_prompt": "Guard the castle tower",
            },
        )
        h_obj.do_POST()
        status, obj_payload = h_obj.response_json()
        self.assertEqual(status, 200)
        self.assertEqual(obj_payload["npc_id"], knight_ent["id"])
        self.assertEqual(obj_payload["objective"]["type"], "guard_asset")


if __name__ == "__main__":
    unittest.main()
