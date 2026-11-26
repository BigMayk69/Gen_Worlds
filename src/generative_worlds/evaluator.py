"""Quantitative Prompt Engineering Benchmarking & Chart Generator."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .compiler import GenerativeWorldCompiler

BENCHMARK_FILE = Path(__file__).resolve().parents[2] / "benchmarks" / "eval_prompts.json"


def run_benchmark(provider: str = "deterministic") -> dict[str, Any]:
    """Evaluate v0_baseline, v1_structured, and v2_cot_rag across all benchmark prompts."""
    with BENCHMARK_FILE.open("r", encoding="utf-8") as fh:
        cases = json.load(fh)

    compiler = GenerativeWorldCompiler()
    strategies = ["v0_baseline", "v1_structured", "v2_cot_rag"]
    summary: dict[str, Any] = {"strategies": {}, "cases": []}

    for strat in strategies:
        schema_valid_count = 0
        fidelity_scores: list[float] = []
        coherence_scores: list[float] = []
        entity_counts: list[int] = []
        latencies: list[float] = []

        for case in cases:
            res = compiler.compile_world(case["prompt"], mode=strat, provider=provider)
            # In v0_baseline, raw output is prose rather than strict JSON schema unless LLM returned JSON
            is_json_output = res.raw_llm_output.strip().startswith("{")
            is_valid = is_json_output and len(res.schema_errors) == 0
            if is_valid:
                schema_valid_count += 1

            fid = float(res.fidelity_report.get("fidelity_score", 0.0))
            coh = float(res.spatial_metrics.get("coherence_score", 0.0))
            fidelity_scores.append(fid)
            coherence_scores.append(coh)
            entity_counts.append(len(res.scene.get("entities", [])))
            latencies.append(res.latency_ms)

            summary["cases"].append(
                {
                    "id": case["id"],
                    "category": case["category"],
                    "strategy": strat,
                    "json_schema_valid": is_valid,
                    "fidelity_score": fid,
                    "coherence_score": coh,
                    "entities": len(res.scene.get("entities", [])),
                    "repairs": len(res.repairs_applied),
                    "latency_ms": round(res.latency_ms, 2),
                }
            )

        n = max(1, len(cases))
        summary["strategies"][strat] = {
            "num_cases": len(cases),
            "schema_validity_rate": round(schema_valid_count / n, 3),
            "avg_fidelity_score": round(sum(fidelity_scores) / n, 3),
            "avg_spatial_coherence": round(sum(coherence_scores) / n, 3),
            "avg_entity_count": round(sum(entity_counts) / n, 2),
            "avg_latency_ms": round(sum(latencies) / n, 2),
        }

    return summary


def generate_benchmark_charts(summary: dict[str, Any], out_dir: Path | str) -> list[str]:
    """Save publication-ready comparison charts using matplotlib."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    out_path = Path(out_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    saved: list[str] = []

    strats = ["v0_baseline", "v1_structured", "v2_cot_rag"]
    labels = ["v0 Baseline\n(Zero-Shot)", "v1 Structured\n(Few-Shot JSON)", "v2 Pipeline\n(CoT + RAG + Critic)"]
    metrics = summary["strategies"]

    schema_vals = [metrics[s]["schema_validity_rate"] * 100 for s in strats]
    fidelity_vals = [metrics[s]["avg_fidelity_score"] * 100 for s in strats]
    coherence_vals = [metrics[s]["avg_spatial_coherence"] * 100 for s in strats]

    x = range(len(strats))
    width = 0.25

    fig, ax = plt.subplots(figsize=(9, 5), dpi=140)
    b1 = ax.bar([i - width for i in x], schema_vals, width, label="Schema Validity (%)", color="#4f46e5")
    b2 = ax.bar(x, fidelity_vals, width, label="Prompt Fidelity (%)", color="#0ea5e9")
    b3 = ax.bar([i + width for i in x], coherence_vals, width, label="Spatial Coherence (%)", color="#10b981")

    ax.set_ylabel("Score (%)")
    ax.set_title("Prompt Strategy Ablation Across 10 World-Generation Prompts", pad=14)
    ax.set_xticks(list(x))
    ax.set_xticklabels(labels)
    ax.set_ylim(0, 124)
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.legend(loc="upper center", ncol=3, frameon=True)

    for bars in (b1, b2, b3):
        for bar in bars:
            h = bar.get_height()
            ax.annotate(f"{h:.1f}%", xy=(bar.get_x() + bar.get_width() / 2, h), xytext=(0, 3),
                        textcoords="offset points", ha="center", va="bottom", fontsize=8)

    chart_path = out_path / "prompt_strategy_comparison.png"
    fig.tight_layout()
    fig.savefig(chart_path)
    plt.close(fig)
    saved.append(str(chart_path))
    return saved
