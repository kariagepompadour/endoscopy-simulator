#!/usr/bin/env python3
"""Read-only inventory and optional CRC audit for local reference ZIP files."""
import argparse
import json
from collections import Counter
from pathlib import Path
from zipfile import ZipFile, BadZipFile


def inspect(path, crc=False):
    result = {"path": str(path), "bytes": path.stat().st_size}
    try:
        with ZipFile(path) as archive:
            files = [item for item in archive.infolist() if not item.is_dir()]
            result.update(entries=len(files), uncompressed_bytes=sum(x.file_size for x in files),
                          extensions=dict(Counter(Path(x.filename).suffix.lower() or "(none)" for x in files)),
                          license_candidates=[x.filename for x in files if Path(x.filename).name.lower().startswith(("license", "readme", "copying", "notice"))])
            if crc:
                result["crc_error"] = archive.testzip()
    except (BadZipFile, OSError) as exc:
        result["error"] = str(exc)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path("reference_data"))
    parser.add_argument("--crc", action="store_true", help="decompress every entry and verify CRC (slow)")
    args = parser.parse_args()
    report = [inspect(path, args.crc) for path in sorted(args.root.glob("*/*.zip"))]
    print(json.dumps(report, ensure_ascii=False, indent=2))
    raise SystemExit(1 if any("error" in item or item.get("crc_error") for item in report) else 0)


if __name__ == "__main__":
    main()

