import json
from copy import deepcopy
from pathlib import Path

import pytest

from scripts.analyze_performance import main, report, stats, validate


@pytest.fixture
def baseline():
    path = Path(__file__).resolve().parents[2] / "benchmarks" / "baseline.json"
    return json.loads(path.read_text(encoding="utf-8"))


def test_median_and_nearest_rank_on_unsorted_series():
    rows = [{"syncMs": x} for x in [9, 3, 10, 4, 6, 8, 1, 7, 5, 2]]
    assert stats(rows, "syncMs") == (5.5, 9)


def test_comparison_flags_real_changes_and_suppresses_small_absolute_noise(baseline):
    rows = baseline["measurements"]
    for row in rows:
        row["samples"] = [{"syncMs": 1, "frameMs": 40} for _ in row["samples"]]
    current = deepcopy(baseline)
    for sample in current["measurements"][0]["samples"]:
        sample.update(syncMs=2, frameMs=48)
    summary = report(baseline, current)
    assert "+100.0%" in summary
    assert "+20.0%" in summary
    assert summary.count("Check") == 1
    assert "Check" not in report(baseline, current, threshold=25)
    assert "-50.0%" in report(current, baseline)


def test_zero_median_has_no_percentage(baseline):
    for sample in baseline["measurements"][0]["samples"]:
        sample["syncMs"] = 0
    assert "n/a" in report(baseline, baseline)


@pytest.mark.parametrize("timing", [True, -1, float("inf"), float("nan"), "0", None])
def test_bad_timing_is_rejected(baseline, timing):
    baseline["measurements"][0]["samples"][0]["syncMs"] = timing
    with pytest.raises(ValueError, match="Bad timing"):
        validate(baseline)


def test_duplicate_rows_and_truncated_runs_are_rejected(baseline):
    rows = baseline["measurements"]
    rows.append(rows[0])
    with pytest.raises(ValueError, match="Duplicate series"):
        validate(baseline)
    rows.pop()
    rows[0]["samples"].pop()
    with pytest.raises(ValueError, match="Wrong sample count"):
        validate(baseline)


def test_mismatched_environment_protocol_or_cases_are_rejected(baseline):
    current = deepcopy(baseline)
    current["environment"]["chrome"] = "other"
    with pytest.raises(ValueError, match="environment"):
        report(baseline, current)
    current = deepcopy(baseline)
    current["protocol"]["viewport"]["width"] += 1
    with pytest.raises(ValueError, match="protocol"):
        report(baseline, current)
    current = deepcopy(baseline)
    current["measurements"].pop()
    with pytest.raises(ValueError, match="test cases"):
        report(baseline, current)


def test_cli_writes_markdown_and_rejects_broken_json(tmp_path, baseline):
    data = tmp_path / "run.json"
    output = tmp_path / "report.md"
    data.write_text(json.dumps(baseline), encoding="utf-8")
    main([str(data), str(data), "--output", str(output)])
    assert output.read_text(encoding="utf-8") == report(baseline, baseline)
    data.write_text("{", encoding="utf-8")
    with pytest.raises(SystemExit) as exc:
        main([str(data), str(data)])
    assert exc.value.code == 2


def test_cli_preserves_input_if_used_as_output(tmp_path, baseline):
    data = tmp_path / "run.json"
    data.write_text(json.dumps(baseline), encoding="utf-8")
    with pytest.raises(SystemExit) as exc:
        main([str(data), str(data), "--output", str(data)])
    assert exc.value.code == 2
    assert json.loads(data.read_text(encoding="utf-8")) == baseline


def test_p90_rounds_fractional_rank_up_for_fifteen_samples():
    rows = [{"syncMs": x} for x in range(15, 0, -1)]
    assert stats(rows, "syncMs") == (8, 14)


@pytest.mark.parametrize(
    ("old", "new", "expected"),
    [
        (20, 24.999999, ""),
        (20, 25, "Check"),
        (20, 25.000001, "Check"),
        (25.3, 30.359999, ""),
        (25.3, 30.36, "Check"),
        (25.3, 30.360001, "Check"),
        (0, 5, "Check"),
    ],
)
def test_inclusive_review_thresholds_use_unrounded_times(baseline, old, new, expected):
    current = deepcopy(baseline)
    for run, duration in [(baseline, old), (current, new)]:
        row = next(
            row for row in run["measurements"]
            if row["count"] == 50 and row["operation"] == "search"
        )
        for sample in row["samples"]:
            sample.update(syncMs=duration, frameMs=100)
    line = next(
        line for line in report(baseline, current).splitlines()
        if line.startswith("| 50 | search | syncMs |")
    )
    assert line.split("|")[-2].strip() == expected


def test_frame_time_must_include_sync_time(baseline):
    sample = baseline["measurements"][0]["samples"][0]
    sample.update(frameMs=2, syncMs=2)
    validate(baseline)
    sample.update(frameMs=1)
    with pytest.raises(ValueError, match="Bad timing"):
        validate(baseline)


def test_matching_partial_reports_are_not_full_protocol_runs(baseline):
    baseline["measurements"] = baseline["measurements"][:1]
    with pytest.raises(ValueError, match="test cases"):
        report(baseline, baseline)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("captured", "2026-06-15"),
        ("now", "2026-06-15"),
        ("timezoneId", "No/Such"),
        ("reducedMotion", "unknown"),
    ],
)
def test_invalid_metadata_even_if_identical(baseline, field, value):
    target = baseline if field == "captured" else baseline["protocol"]
    target[field] = value
    with pytest.raises(ValueError, match=field):
        report(baseline, baseline)


def test_archived_comparison_is_reproducible(baseline):
    folder = Path(__file__).resolve().parents[2] / "benchmarks"
    current = json.loads((folder / "current.json").read_text(encoding="utf-8"))
    expected = (folder / "comparison.md").read_text(encoding="utf-8")
    assert report(baseline, current) == expected
