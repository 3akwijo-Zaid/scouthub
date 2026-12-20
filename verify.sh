#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
base_ref="${1:-origin/main}"
migration_dir="backend/src/main/resources/db/migration"

python3 - "$base_ref" "$migration_dir" <<'PY'
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

base_ref, migration_dir = sys.argv[1:]
filename_pattern = re.compile(r"V(?P<version>\d+(?:[._]\d+)*)__([A-Za-z0-9][A-Za-z0-9_-]*)\.sql$")


def version_key(filename: str) -> tuple[int, ...]:
    match = filename_pattern.fullmatch(Path(filename).name)
    if not match:
        raise ValueError(f"Invalid Flyway migration filename: {filename}")
    return tuple(int(part) for part in re.split(r"[._]", match.group("version")))


try:
    subprocess.run(
        ["git", "rev-parse", "--verify", base_ref],
        check=True,
        stdout=subprocess.DEVNULL,
    )
except subprocess.CalledProcessError:
    raise SystemExit(f"Cannot resolve base ref {base_ref!r}; fetch main first.")

working_migrations = sorted(Path(migration_dir).glob("*.sql"))
if not working_migrations:
    raise SystemExit(f"No SQL migrations found in {migration_dir}.")

seen_versions: dict[tuple[int, ...], str] = {}
for migration in working_migrations:
    key = version_key(migration.name)
    if key in seen_versions:
        raise SystemExit(
            f"Duplicate Flyway version {migration.name}: {seen_versions[key]}."
        )
    seen_versions[key] = migration.name

base_files = subprocess.check_output(
    ["git", "ls-tree", "-r", "--name-only", base_ref, "--", migration_dir],
    text=True,
).splitlines()
base_migrations = [Path(name).name for name in base_files if name.endswith(".sql")]
if not base_migrations:
    raise SystemExit(f"No SQL migrations found on {base_ref}.")
base_versions = {version_key(name): name for name in base_migrations}
latest_base = max(base_versions)

diff = subprocess.check_output(
    [
        "git",
        "-c",
        "core.autocrlf=true",
        "diff",
        "--name-status",
        base_ref,
        "--",
        migration_dir,
    ],
    text=True,
).splitlines()
added_migrations: list[str] = []
for line in diff:
    status, _, filename = line.partition("\t")
    if status != "A":
        raise SystemExit(
            f"Merged migration files are immutable; found {status} {filename}."
        )
    added_migrations.append(Path(filename).name)

untracked_files = subprocess.check_output(
    ["git", "ls-files", "--others", "--exclude-standard", "--", migration_dir],
    text=True,
).splitlines()
added_migrations.extend(Path(filename).name for filename in untracked_files)

for filename in added_migrations:
    version = version_key(filename)
    if version <= latest_base:
        latest_name = base_versions[latest_base]
        raise SystemExit(
            f"{filename} is not newer than the latest migration on {base_ref} "
            f"({latest_name}). Choose a version greater than that migration."
        )

print(
    f"Flyway migration check passed: {len(working_migrations)} files valid; "
    f"latest on base is {base_versions[latest_base]}; "
    f"{len(added_migrations)} new migration(s) are ordered after it."
)
PY
