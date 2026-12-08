import numpy as np

from app.ai.calibration import analyse, pair_scores, rates


def person(rng, centre, n, noise):
    v = centre + rng.normal(scale=noise, size=(n, len(centre)))
    return (v / np.linalg.norm(v, axis=1, keepdims=True)).tolist()


def test_well_separated_people_give_sensible_thresholds():
    rng = np.random.default_rng(1)
    centres = [c / np.linalg.norm(c) for c in rng.normal(size=(6, 64))]
    data = {f"p{i}": person(rng, c, 8, 0.03) for i, c in enumerate(centres)}
    genuine, impostor = pair_scores(data)
    assert len(genuine) == 6 * 28 and len(impostor) == 15 * 64
    assert min(genuine) > max(impostor)
    report = analyse(data)
    assert report.suggested_uncertain is not None and report.suggested_confirm is not None
    assert report.suggested_uncertain <= report.suggested_confirm
    assert rates(genuine, impostor, report.suggested_confirm)[0] <= 0.001


def test_rates_and_missing_data():
    assert rates([0.9, 0.5], [0.4, 0.6], 0.55) == (0.5, 0.5)
    assert analyse({"only": [[1.0, 0.0], [1.0, 0.0]]}).suggested_confirm is None  # no impostors to learn from
