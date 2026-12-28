"""Audit Treasury snapshots and compile a portable, deterministic offline page."""
import base64
import csv
import hashlib
import json
import shutil
from datetime import datetime
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
GRID = ("3 Mo", "6 Mo", "1 Yr", "2 Yr", "3 Yr", "5 Yr", "7 Yr", "10 Yr", "20 Yr", "30 Yr")
COUNTS = {2023: 250, 2024: 250, 2025: 249}
EXAMPLES = (
    ("2024-01-11", "2024-01-12", -12, -2, 10),
    ("2023-08-02", "2023-08-03", 2, 12, 10),
    ("2023-03-10", "2023-03-13", -57, -15, 42),
)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def bp(value):
    if not value.strip():
        return None
    points = Decimal(value) * 100
    require(points.is_finite() and points == int(points), "Non-integral basis points")
    return int(points)


def read_year(path, year):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        names = reader.fieldnames
        expected = {"Date", "1 Mo", "2 Mo", "4 Mo", *GRID}
        if year == 2025:
            expected.add("1.5 Month")
        require(set(names) == expected and len(names) == len(expected), "Unexpected schema")
        for row in reader:
            require(None not in row and None not in row.values(), "Ragged row")
            day = datetime.strptime(row["Date"], "%m/%d/%Y").date()
            require(day.year == year and day.weekday() < 5, f"Invalid date {day}")
            yield [day.isoformat(), *[bp(row[key]) for key in GRID]]


def check_rankings(rows):
    # Assign each adjacent change to its ending month, including month boundaries.
    moves = []
    for a, b in zip(rows, rows[1:]):
        require(None not in (a[4], b[4], a[8], b[8]), "Cannot rank incomplete spreads")
        short, long = b[4] - a[4], b[8] - a[8]
        moves.append((b[0], short, long, long - short))

    def leaders(period, column, best):
        subset = [row for row in moves if row[0].startswith(period)]
        level = best(row[column] for row in subset)
        return [row[0] for row in subset if row[column] == level]

    for end, column, best in (("2024-01-12", 1, min), ("2023-08-03", 2, max)):
        require(leaders(end[:7], column, best) == [end], f"Yield ranking changed for {end}")
        require(leaders(end[:7], 3, max) == [end], f"Spread ranking changed for {end}")
    require(len(moves) == 748 and leaders("", 3, max) == ["2023-03-13"],
            "Full-period spread ranking changed")
    print("Confirmed monthly yield and spread extremes and largest steepening over 748 intervals")


def audit():
    checks = {name: digest for digest, name in
              (line.split() for line in (RAW / "SHA256SUMS").read_text().splitlines())}
    rows = []
    for year, count in COUNTS.items():
        path = RAW / f"Treasury-{year}.csv"
        require(hashlib.sha256(path.read_bytes()).hexdigest() == checks[path.name],
                f"Checksum mismatch for {year}")
        part = list(read_year(path, year))
        require(len(part) == count, f"Wrong count in {year}")
        print(year, count, "rows, checksum OK")
        rows.extend(part)
    rows.sort(key=lambda row: row[0])
    index = {row[0]: i for i, row in enumerate(rows)}
    require(len(rows) == len(index) == 749, "Expected 749 distinct dates")
    print(len(rows), "unique dates", rows[0][0], "to", rows[-1][0],
          "missing grid values:", sum(row.count(None) for row in rows))
    for start, end, short, long, change in EXAMPLES:
        a, b = rows[index[start]], rows[index[end]]
        require(index[end] == index[start] + 1, "Observations must be adjacent")
        actual = b[4] - a[4], b[8] - a[8], (b[8] - b[4]) - (a[8] - a[4])
        require(actual == (short, long, change), f"Unexpected changes for {end}")
        print(start, end, "2Y, 10Y, spread change in bp:", actual)
    check_rankings(rows)
    return rows


def digest(text):
    return base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()


def build():
    rows = audit()
    src = ROOT / "src"
    # One module shares lexical scope without a module loader or file:// requests.
    code = "const records=" + json.dumps(rows, separators=(",", ":")) + ";\n"
    code += "\n".join((src / name).read_text() for name in ("model.js", "charts.js", "app.js"))
    css = (src / "style.css").read_text()
    page = (src / "index.html").read_text()
    for key, value in (("STYLE", css), ("SCRIPT", code)):
        require(page.count("{{" + key + "}}") == 1, "Invalid page template")
        page = page.replace("{{" + key + "}}", value).replace("{{" + key + "_HASH}}", digest(value))
    dest = ROOT / "dist"
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir()
    (dest / "index.html").write_text(page, encoding="utf-8", newline="\n")
    print("Built dist/index.html", len(page.encode()), "bytes")


if __name__ == "__main__":
    build()
