#!/usr/bin/env python3
"""Build a site lookup from the OCC current-deployments export."""

import csv
import json
import sys
from datetime import datetime
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent


def run_etl(input_csv, output_json):
    by_site = {}
    seen = set()
    skipped = 0
    with open(input_csv, encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        required = {"DATASTREAM", "UID_COLUMN", "UNIQUEID", "ASSOC_OCC_SITEID",
                    "INST_SN", "UTCDATETIME"}
        missing = required - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Missing columns in {input_csv}: {', '.join(sorted(missing))}")
        for line, row in enumerate(reader, start=2):
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"Malformed record on line {line}")
            site = row["ASSOC_OCC_SITEID"].strip()
            if not site:
                skipped += 1
                continue
            stream = row["DATASTREAM"].strip()
            instrument_id = row["INST_SN"].strip()
            record_key = (row["UID_COLUMN"].strip(), row["UNIQUEID"].strip())
            if not stream.endswith(" DEPLOY") or not instrument_id or not all(record_key):
                raise ValueError(f"Missing or invalid deployment information on line {line}")
            if record_key in seen:
                raise ValueError(f"Duplicate deployment {record_key} on line {line}")
            seen.add(record_key)
            deployed = row["UTCDATETIME"].strip()
            if deployed:
                try:
                    datetime.strptime(deployed, "%Y-%m-%d %H:%M:%S")
                except ValueError as error:
                    raise ValueError(f"Invalid deployment date on line {line}: {deployed}") from error
            by_site.setdefault(site, []).append({
                "type": stream.removesuffix(" DEPLOY"),
                "instrument_id": instrument_id,
                "deployed_utc": deployed,
            })

    for deployments in by_site.values():
        deployments.sort(key=lambda deployment: (deployment["type"], deployment["deployed_utc"],
                                                   deployment["instrument_id"]))
    with open(output_json, "w", encoding="utf-8") as destination:
        json.dump({"by_site": by_site}, destination, ensure_ascii=False, indent=2)
        destination.write("\n")
    print(f"Generated {output_json} ({sum(map(len, by_site.values()))} deployments at "
          f"{len(by_site)} sites; {skipped} rows without an OCC site ID omitted).", file=sys.stderr)


if __name__ == "__main__":
    run_etl(ROOT / "source" / "V_OCC_CURRENT_DEPLOYMENTS.csv",
            ROOT / "data" / "occ_deployments.json")
