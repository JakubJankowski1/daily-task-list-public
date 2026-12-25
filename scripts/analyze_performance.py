"""Compare two matching browser benchmark runs. No external runtime dependencies."""

import argparse
import json
import math
import re
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from statistics import median


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(value):
    return type(value) in (float, int) and math.isfinite(value) and value >= 0


def validate_timestamp(value, field):
    require(isinstance(value, str) and "T" in value, f"Bad {field} timestamp")
    require(datetime.fromisoformat(value).tzinfo is not None, f"Missing {field} offset")


def validate(data):
    require(isinstance(data, dict), "Expected an object")
    for field, length in (("revision", 40), ("assetsSha256", 64)):
        value = data.get(field)
        require(
            isinstance(value, str) and re.fullmatch(rf"[0-9a-f]{{{length}}}", value),
            f"Bad {field}",
        )
    validate_timestamp(data.get("captured"), "captured")
    env = data.get("environment")
    require(isinstance(env, dict), "Missing environment")
    for field in ("os", "cpu", "node", "playwright", "chrome"):
        require(isinstance(env.get(field), str) and env[field], f"Missing {field}")
    require(type(env.get("cores")) is int and env["cores"] > 0, "Invalid cores")
    protocol = data.get("protocol")
    require(isinstance(protocol, dict), "Missing protocol")
    require(type(protocol.get("version")) is int and protocol["version"] == 1, "Unknown protocol")
    require(type(protocol.get("warmups")) is int and protocol["warmups"] > 0, "Invalid warmups")
    repeats = protocol.get("repeats")
    require(type(repeats) is int and repeats >= 5, "Need at least five samples")
    validate_timestamp(protocol.get("now"), "now")
    # These settings are fixed by the v1 runner in every browser context.
    for field, expected in (("timezoneId", "UTC"), ("locale", "en-US"), ("reducedMotion", "reduce")):
        require(protocol.get(field) == expected, f"Unexpected {field} for v1")
    viewport = protocol.get("viewport")
    require(isinstance(viewport, dict), "Missing viewport")
    for axis in ("width", "height"):
        require(type(viewport.get(axis)) is int and viewport[axis] > 0, "Bad viewport")
    rows = data.get("measurements")
    require(isinstance(rows, list) and rows, "Missing measurements")
    series = {}
    for row in rows:
        require(isinstance(row, dict), "Invalid row")
        count, op = row.get("count"), row.get("operation")
        require(type(count) is int and count > 0, "Invalid count")
        require(op in ("search", "filter", "render"), "Invalid operation")
        key = (count, op)
        require(key not in series, f"Duplicate series {key}")
        samples = row.get("samples")
        require(isinstance(samples, list) and len(samples) == repeats, f"Wrong sample count {key}")
        for sample in samples:
            require(isinstance(sample, dict), "Expected a sample object")
            sync, frame = sample.get("syncMs"), sample.get("frameMs")
            require(number(sync) and number(frame) and frame >= sync, f"Bad timing {key}")
        series[key] = samples
    expected_cases = {
        (count, action)
        for count in (50, 100, 500, 1000)
        for action in ("search", "filter", "render")
    }
    require(series.keys() == expected_cases, "Incomplete or unknown v1 test cases")
    return series


def stats(samples, field):
    # Preserve decimal boundaries before taking the median or computing a delta.
    values = sorted(Decimal(str(sample[field])) for sample in samples)
    return median(values), values[math.ceil(0.9 * len(values)) - 1]


def report(before, after, threshold=20):
    require(number(threshold), "Invalid regression threshold")
    a, b = validate(before), validate(after)
    for field in ("environment", "protocol"):
        require(before[field] == after[field], f"Different {field}, comparison refused")
    threshold = Decimal(str(threshold))
    lines = [
        "# Browser benchmark",
        "",
        f"Asset digests `{before['assetsSha256'][:12]}` to `{after['assetsSha256'][:12]}`.",
        f"Chrome {before['environment']['chrome']}, {before['protocol']['repeats']} samples per case.",
        "All times in ms. P90 uses nearest rank. Negative changes indicate lower latency.",
        f"Review flags require a median increase of at least {threshold.normalize():f}% and 5 ms.",
        "Frame time includes synchronous work and two animation frame callbacks.",
        "",
        "| Tasks | Action | Timing | Median before | Median after | Change | P90 before | P90 after | Review |",
        "| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- |",
    ]
    for count, op in sorted(a):
        for metric in ("syncMs", "frameMs"):
            old, p90 = stats(a[count, op], metric)
            new, new_p90 = stats(b[count, op], metric)
            delta = (new - old) * 100 / old if old else None
            change = f"{delta:+.1f}%" if delta is not None else "n/a"
            flag = "Check" if new - old >= 5 and (delta is None or delta >= threshold) else ""
            lines.append(
                f"| {count} | {op} | {metric} | {old:.1f} | {new:.1f} | {change} "
                f"| {p90:.1f} | {new_p90:.1f} | {flag} |"
            )
    return "\n".join(lines) + "\n"


def main(args=None):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("baseline", type=Path)
    cli.add_argument("current", type=Path)
    cli.add_argument("--threshold", type=float, default=20, help="Advisory median increase (percent)")
    cli.add_argument("--output", type=Path, help="Markdown output file, default stdout")
    options = cli.parse_args(args)
    try:
        runs = [json.loads(p.read_text(encoding="utf-8")) for p in (options.baseline, options.current)]
        markdown = report(*runs, threshold=options.threshold)
        if options.output:
            require(
                options.output.resolve() not in {options.baseline.resolve(), options.current.resolve()},
                "Output would overwrite a measurement file",
            )
            options.output.write_text(markdown, encoding="utf-8")
        else:
            print(markdown, end="")
    except (ValueError, OSError, OverflowError) as error:
        cli.error(str(error))


if __name__ == "__main__":
    main()
