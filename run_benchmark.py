"""CLI script to run the prompt ablation benchmark and generate report charts."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))

from generative_worlds.evaluator import generate_benchmark_charts, run_benchmark


def main() -> None:
    summary = run_benchmark(provider="deterministic")
    reports_dir = ROOT / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)

    out_json = reports_dir / "benchmark_results.json"
    out_json.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    charts = generate_benchmark_charts(summary, reports_dir / "figures")
    print("Benchmark Summary:")
    print(json.dumps(summary["strategies"], indent=2))
    print(f"Saved JSON results: {out_json}")
    for c in charts:
        print(f"Saved chart: {c}")


if __name__ == "__main__":
    main()
