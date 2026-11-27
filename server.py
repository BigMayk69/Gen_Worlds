"""HTTP Server & REST API for Generative Worlds."""

from __future__ import annotations

import json
import mimetypes
import os
import sys
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parent
SRC_DIR = ROOT_DIR / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from generative_worlds.compiler import GenerativeWorldCompiler
from generative_worlds.evaluator import run_benchmark
from generative_worlds.llm_providers import get_available_providers
from generative_worlds.rag import WorldKnowledgeBase

WEB_DIR = ROOT_DIR / "web"
BENCHMARKS_FILE = ROOT_DIR / "benchmarks" / "eval_prompts.json"

KB = WorldKnowledgeBase()
COMPILER = GenerativeWorldCompiler(kb=KB)


class WorldRequestHandler(BaseHTTPRequestHandler):
    """Serves static frontend assets and JSON API endpoints."""

    server_version = "GenerativeWorlds/1.0"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        if os.getenv("GW_QUIET") != "1":
            super().log_message(format, *args)

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            return self._send_json(
                {
                    "status": "ok",
                    "providers": get_available_providers(),
                    "knowledge_base": {
                        "biomes": len(KB.biomes),
                        "assets": len(KB.assets),
                        "spatial_rules": len(KB.spatial_rules),
                    },
                }
            )

        if path == "/api/knowledge":
            return self._send_json(
                {
                    "biomes": KB.biomes,
                    "assets": KB.assets,
                    "spatial_rules": KB.spatial_rules,
                }
            )

        if path == "/api/presets":
            with BENCHMARKS_FILE.open("r", encoding="utf-8") as fh:
                presets = json.load(fh)
            return self._send_json({"presets": presets})

        if path == "/api/benchmark":
            summary = run_benchmark(provider="deterministic")
            return self._send_json(summary)

        return self._serve_static(path)

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json_body()
        except ValueError as exc:
            return self._send_json({"error": str(exc)}, status=HTTPStatus.BAD_REQUEST)

        if path == "/api/generate":
            prompt = str(body.get("prompt", "")).strip()
            mode = str(body.get("mode", "v2_cot_rag")).strip()
            provider = str(body.get("provider", "auto")).strip()
            if not prompt:
                return self._send_json({"error": "Field 'prompt' is required."}, status=HTTPStatus.BAD_REQUEST)
            if mode not in {"v0_baseline", "v1_structured", "v2_cot_rag"}:
                return self._send_json({"error": f"Unsupported mode '{mode}'."}, status=HTTPStatus.BAD_REQUEST)
            result = COMPILER.compile_world(prompt, mode=mode, provider=provider)
            return self._send_json(result.to_dict())

        if path == "/api/refine":
            scene = body.get("scene")
            refinement = str(body.get("refinement_prompt", "")).strip()
            provider = str(body.get("provider", "auto")).strip()
            if not isinstance(scene, dict) or not refinement:
                return self._send_json(
                    {"error": "Fields 'scene' (object) and 'refinement_prompt' (string) are required."},
                    status=HTTPStatus.BAD_REQUEST,
                )
            result = COMPILER.refine_world(scene, refinement, provider=provider)
            return self._send_json(result.to_dict())

        if path == "/api/npc-objective":
            scene = body.get("scene")
            npc_id = str(body.get("npc_id", "")).strip()
            objective_prompt = str(body.get("objective_prompt", "")).strip()
            if not isinstance(scene, dict) or not npc_id or not objective_prompt:
                return self._send_json(
                    {"error": "Fields 'scene' (object), 'npc_id' (string), and 'objective_prompt' (string) are required."},
                    status=HTTPStatus.BAD_REQUEST,
                )
            try:
                objective = COMPILER.compile_npc_objective(scene, npc_id, objective_prompt)
            except ValueError as exc:
                return self._send_json({"error": str(exc)}, status=HTTPStatus.BAD_REQUEST)
            return self._send_json({"npc_id": npc_id, "objective": objective})

        return self._send_json({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValueError(f"Invalid JSON payload: {exc}") from exc
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object.")
        return data

    def _serve_static(self, req_path: str) -> None:
        rel = "index.html" if req_path in {"/", ""} else req_path.lstrip("/")
        target = (WEB_DIR / rel).resolve()
        if not str(target).startswith(str(WEB_DIR.resolve())) or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return
        mime, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def _send_json(self, payload: dict[str, Any], status: HTTPStatus = HTTPStatus.OK) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


def create_server(host: str = "127.0.0.1", port: int = 8000) -> ThreadingHTTPServer:
    """Create and return the configured ThreadingHTTPServer instance."""
    return ThreadingHTTPServer((host, port), WorldRequestHandler)


def main() -> None:
    host = os.getenv("GW_HOST", "127.0.0.1")
    port = int(os.getenv("GW_PORT", "8000"))
    server = create_server(host, port)
    print(f"Generative Worlds Studio running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Generative Worlds server.")
        server.server_close()


if __name__ == "__main__":
    main()
