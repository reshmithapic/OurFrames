"""Pure helpers to choose match thresholds from labelled embeddings (no I/O, no model)."""
from dataclasses import dataclass
from itertools import combinations

import numpy as np


@dataclass(frozen=True)
class Report:
    genuine: list[float]  # cosine of two different photos of the SAME person
    impostor: list[float]  # cosine of photos of DIFFERENT people
    suggested_uncertain: float | None
    suggested_confirm: float | None


def pair_scores(by_person: dict[str, list[list[float]]]) -> tuple[list[float], list[float]]:
    genuine, impostor = [], []
    for embs in by_person.values():
        genuine += [float(np.dot(a, b)) for a, b in combinations(embs, 2)]
    for (_, a_embs), (_, b_embs) in combinations(by_person.items(), 2):
        impostor += [float(np.dot(a, b)) for a in a_embs for b in b_embs]
    return genuine, impostor


def rates(genuine: list[float], impostor: list[float], threshold: float) -> tuple[float, float]:
    """(false accept rate, false reject rate) if `threshold` is used as 'same person'."""
    far = sum(s >= threshold for s in impostor) / len(impostor) if impostor else 0.0
    frr = sum(s < threshold for s in genuine) / len(genuine) if genuine else 0.0
    return far, frr


def analyse(by_person: dict[str, list[list[float]]], max_far_uncertain: float = 0.01, max_far_confirm: float = 0.001) -> Report:
    """Suggests the lowest threshold whose false-accept rate stays under the limit.
    'uncertain' (member is asked) tolerates 1% impostors; 'confirmed' (auto-added) tolerates 0.1%."""
    genuine, impostor = pair_scores(by_person)
    if not genuine or not impostor:
        return Report(genuine, impostor, None, None)
    candidates = np.round(np.arange(0.0, 1.0001, 0.01), 2)

    def lowest(limit: float) -> float | None:
        for t in candidates:
            if rates(genuine, impostor, float(t))[0] <= limit:
                return float(t)
        return None

    return Report(genuine, impostor, lowest(max_far_uncertain), lowest(max_far_confirm))
