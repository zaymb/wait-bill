"""Turn notebook/wait_bill.py (cells marked with "# %%") into wait_bill.ipynb.

    uv run python notebook/build.py            # write the notebook, no outputs
    uv run python notebook/build.py --execute  # also run it top to bottom

The .py file is the source of truth. The .ipynb is committed without outputs: the
executed copy goes to notebook/out/, which is ignored.
"""
from __future__ import annotations

import sys
from pathlib import Path

import nbformat
from nbformat.v4 import new_code_cell, new_markdown_cell, new_notebook

HERE = Path(__file__).resolve().parent


def cells(source: str):
    kind, lines = None, []
    for line in source.splitlines():
        if line.startswith("# %%"):
            if kind:
                yield kind, lines
            kind, lines = ("markdown" if "[markdown]" in line else "code"), []
        elif kind:
            lines.append(line)
    if kind:
        yield kind, lines


def build() -> nbformat.NotebookNode:
    nb = new_notebook()
    for kind, lines in cells((HERE / "wait_bill.py").read_text()):
        if kind == "markdown":
            text = "\n".join(line[2:] if line.startswith("# ") else line.lstrip("#") for line in lines)
            nb.cells.append(new_markdown_cell(text.strip()))
        else:
            nb.cells.append(new_code_cell("\n".join(lines).strip()))
    nb.metadata["kernelspec"] = {"display_name": "Python 3", "language": "python", "name": "python3"}
    return nb


def main() -> None:
    nb = build()
    nbformat.write(nb, HERE / "wait_bill.ipynb")
    print(f"wrote wait_bill.ipynb, {len(nb.cells)} cells")
    if "--execute" in sys.argv:
        from nbconvert.preprocessors import ExecutePreprocessor

        ExecutePreprocessor(timeout=1800, kernel_name="python3").preprocess(nb, {"metadata": {"path": str(HERE)}})
        (HERE / "out").mkdir(exist_ok=True)
        nbformat.write(nb, HERE / "out" / "wait_bill.executed.ipynb")
        print("executed -> out/wait_bill.executed.ipynb")


if __name__ == "__main__":
    main()
