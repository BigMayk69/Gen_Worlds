"""TF-IDF & cosine-similarity RAG retriever over biomes, 3D assets, and spatial rules."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    HAS_SKLEARN = True
except ImportError:  # pragma: no cover
    HAS_SKLEARN = False


@dataclass
class RetrievedChunk:
    """Single document chunk returned by the RAG retriever."""

    chunk_id: str
    kind: str  # "biome" | "asset" | "rule"
    title: str
    score: float
    content: str
    raw: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {
            "chunk_id": self.chunk_id,
            "kind": self.kind,
            "title": self.title,
            "score": round(self.score, 4),
            "content": self.content,
        }


class WorldKnowledgeBase:
    """Loads the curated 3D world-building corpus and retrieves grounded context."""

    def __init__(self, kb_dir: Path | str | None = None) -> None:
        if kb_dir is None:
            kb_dir = Path(__file__).resolve().parents[2] / "knowledge_base"
        self.kb_dir = Path(kb_dir)

        self.biomes: list[dict[str, Any]] = self._load_json("biomes.json")
        self.assets: list[dict[str, Any]] = self._load_json("assets.json")
        self.spatial_rules: list[dict[str, Any]] = self._load_json("spatial_rules.json")

        self.biome_by_id: dict[str, dict[str, Any]] = {b["id"]: b for b in self.biomes}
        self.asset_by_id: dict[str, dict[str, Any]] = {a["id"]: a for a in self.assets}

        self._corpus_items: list[tuple[str, str, str, str, dict[str, Any]]] = []
        self._build_corpus()
        self._vectorizer = None
        self._matrix = None
        if HAS_SKLEARN and self._corpus_items:
            self._vectorizer = TfidfVectorizer(
                ngram_range=(1, 2),
                stop_words="english",
                lowercase=True,
            )
            self._matrix = self._vectorizer.fit_transform([item[3] for item in self._corpus_items])

    def _load_json(self, filename: str) -> list[dict[str, Any]]:
        path = self.kb_dir / filename
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)

    def _build_corpus(self) -> None:
        for b in self.biomes:
            text = (
                f"Biome {b['name']} ({b['id']}): {b['description']} "
                f"Keywords: {', '.join(b.get('keywords', []))}. "
                f"Recommended assets: {', '.join(b.get('recommended_assets', []))}."
            )
            self._corpus_items.append((b["id"], "biome", b["name"], text, b))

        for a in self.assets:
            text = (
                f"Asset {a['display_name']} ({a['id']}, category={a['category']}): {a['description']} "
                f"Aliases: {', '.join(a.get('aliases', []))}. "
                f"Placement rule: {a['placement_rule']}, footprint_radius={a['footprint_radius']}, avoid_water={a['avoid_water']}."
            )
            self._corpus_items.append((a["id"], "asset", a["display_name"], text, a))

        for r in self.spatial_rules:
            text = f"Spatial Rule {r['title']} ({r['category']}): {r['rule']}"
            self._corpus_items.append((r["id"], "rule", r["title"], text, r))

    def retrieve(
        self,
        query: str,
        top_biomes: int = 2,
        top_assets: int = 8,
        include_all_rules: bool = True,
    ) -> list[RetrievedChunk]:
        """Retrieve relevant biomes, assets, and spatial rules for a user prompt."""
        scores = self._score_corpus(query)
        chunks_by_kind: dict[str, list[RetrievedChunk]] = {"biome": [], "asset": [], "rule": []}

        for idx, (cid, kind, title, content, raw) in enumerate(self._corpus_items):
            score = float(scores[idx])
            # Small alias boost so explicit user nouns always surface cleanly
            q_lower = query.lower()
            if kind == "biome":
                for kw in raw.get("keywords", []):
                    if kw in q_lower:
                        score += 0.35
            elif kind == "asset":
                for alias in raw.get("aliases", []):
                    if re.search(rf"\b{re.escape(alias.lower())}\b", q_lower):
                        score += 0.45

            chunks_by_kind[kind].append(
                RetrievedChunk(
                    chunk_id=cid,
                    kind=kind,
                    title=title,
                    score=score,
                    content=content,
                    raw=raw,
                )
            )

        selected: list[RetrievedChunk] = []
        biomes_sorted = sorted(chunks_by_kind["biome"], key=lambda c: c.score, reverse=True)
        assets_sorted = sorted(chunks_by_kind["asset"], key=lambda c: c.score, reverse=True)
        rules_sorted = sorted(chunks_by_kind["rule"], key=lambda c: c.score, reverse=True)

        selected.extend(biomes_sorted[:top_biomes])
        selected.extend(assets_sorted[:top_assets])
        if include_all_rules:
            selected.extend(rules_sorted)
        else:
            selected.extend(rules_sorted[:3])
        return selected

    def _score_corpus(self, query: str) -> list[float]:
        if HAS_SKLEARN and self._vectorizer is not None and self._matrix is not None:
            q_vec = self._vectorizer.transform([query])
            sims = cosine_similarity(q_vec, self._matrix)[0]
            return [float(s) for s in sims]

        # Pure-Python Jaccard fallback
        q_tokens = set(re.findall(r"[a-z0-9_]+", query.lower()))
        scores: list[float] = []
        for _, _, _, text, _ in self._corpus_items:
            t_tokens = set(re.findall(r"[a-z0-9_]+", text.lower()))
            overlap = len(q_tokens & t_tokens)
            denom = max(1, len(q_tokens | t_tokens))
            scores.append(overlap / denom)
        return scores

    @staticmethod
    def format_context(chunks: list[RetrievedChunk]) -> str:
        """Render retrieved chunks as a clean structured block for prompt injection."""
        lines: list[str] = []
        for c in chunks:
            lines.append(f"[{c.kind.upper()} | {c.chunk_id} | score={c.score:.2f}] {c.content}")
        return "\n".join(lines)
