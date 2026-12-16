"""Export FastAPI OpenAPI specification JSON to docs/openapi.json."""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app


def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    out_path = repo_root / "docs" / "openapi.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    spec = app.openapi()
    out_path.write_text(json.dumps(spec, indent=2), encoding="utf-8")
    print(f"Exported OpenAPI spec ({len(spec.get('paths', {}))} paths) to {out_path}")


if __name__ == "__main__":
    main()
