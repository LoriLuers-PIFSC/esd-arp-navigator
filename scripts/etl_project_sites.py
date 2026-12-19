#!/usr/bin/env python3
"""Convert fish, diel suite, and carbonate budget records to GeoJSON."""

import argparse
import csv
import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
PROJECTS = {
    "fish": ("fish_nspc_sites.csv", "fish_nspc_sites.geojson"),
    "diel": ("diel_suite_sites.csv", "diel_suite_sites.geojson"),
    "carbonate": ("carb_budgets_sites.csv", "carb_budgets_sites.geojson"),
}
REGIONS = {
    "American Samoa": ("AMSM", "AMSM"),
    "Coral Triangle": ("CT", "Timor-Leste"),
    "Main Hawaiian Islands": ("MHI", "MHI/NWHI"),
    "Mariana Archipelago": ("MARIAN", "MARIAN"),
    "Northwestern Hawaiian Islands": ("NWHI", "MHI/NWHI"),
    "Pacific Remote Island Areas": ("PRIA", "PRIA"),
}


def run_etl(project, input_csv, output_geojson):
    if project not in PROJECTS:
        raise ValueError(f"Unknown project: {project}")
    features = []
    skipped = 0
    with open(input_csv, newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        required = {"LATITUDE", "LONGITUDE", "YEAR"}
        required |= {"SITE", "REGION_NAME", "ISLAND"} if project == "fish" else {
            "OCC_SITEID", "REGION", "LOCATION"
        }
        missing = required - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Missing columns in {input_csv}: {', '.join(sorted(missing))}")

        for line, row in enumerate(reader, start=2):
            site_id = row["SITE" if project == "fish" else "OCC_SITEID"].strip()
            if not site_id:
                raise ValueError(f"Missing site ID on line {line} of {input_csv}")
            latitude, longitude = row["LATITUDE"].strip(), row["LONGITUDE"].strip()
            if not latitude and not longitude:
                skipped += 1
                print(f"Skipped {site_id} on line {line}: missing coordinates", file=sys.stderr)
                continue
            try:
                lat, lon, year = float(latitude), float(longitude), int(row["YEAR"])
            except ValueError as error:
                raise ValueError(f"Invalid record on line {line} of {input_csv}: {error}") from error
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError(f"Invalid coordinates on line {line} of {input_csv}")
            region_name = row["REGION_NAME" if project == "fish" else "REGION"].strip()
            if region_name not in REGIONS:
                raise ValueError(f"Unknown region {region_name!r} on line {line} of {input_csv}")
            region, accession_region = REGIONS[region_name]
            properties = {key.lower(): value for key, value in row.items()}
            properties.update({
                "site_id": site_id,
                "region": region,
                "region_name": region_name,
                "accession_region": accession_region,
                "island": row["ISLAND" if project == "fish" else "LOCATION"].strip(),
                "year": year,
            })
            features.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": properties,
            })

    with open(output_geojson, "w", encoding="utf-8") as destination:
        json.dump({"type": "FeatureCollection", "totalFeatures": len(features),
                   "features": features}, destination, ensure_ascii=False, indent=2)
        destination.write("\n")
    print(f"Generated {output_geojson} ({len(features)} records; {skipped} missing coordinates).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("projects", nargs="*", choices=PROJECTS, default=list(PROJECTS),
                        help="Projects to convert (default: all three)")
    args = parser.parse_args()
    for name in args.projects:
        input_name, output_name = PROJECTS[name]
        run_etl(name, ROOT / "source" / input_name, ROOT / "data" / output_name)
