#!/usr/bin/env python
"""Execute the preparation notebook and persist its refreshed outputs."""

from __future__ import annotations

import argparse
from pathlib import Path

import nbformat
from nbclient import NotebookClient


ML_ROOT = Path(__file__).resolve().parents[1]
NOTEBOOK_PATH = ML_ROOT / "notebooks" / "01_preparation.ipynb"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--kernel-name",
        help="Jupyter kernel to run; defaults to the notebook's configured kernel",
    )
    args = parser.parse_args()

    notebook = nbformat.read(NOTEBOOK_PATH, as_version=4)
    kernel_name = args.kernel_name or notebook.metadata.kernelspec.name
    NotebookClient(
        notebook,
        timeout=1200,
        kernel_name=kernel_name,
        resources={"metadata": {"path": str(ML_ROOT)}},
    ).execute()

    temporary_path = NOTEBOOK_PATH.with_suffix(".executed.ipynb")
    nbformat.write(notebook, temporary_path)
    temporary_path.replace(NOTEBOOK_PATH)
    print(f"Notebook executed and saved: {NOTEBOOK_PATH.relative_to(ML_ROOT.parent).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
