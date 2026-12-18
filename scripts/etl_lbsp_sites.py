#!/usr/bin/env python3
"""Convert LBSP site records to GeoJSON for the dashboard."""

import csv
import json
from pathlib import Path


def run_etl(input_csv, output_geojson):
    features = []
    with open(input_csv, newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        required = {"SITE", "LATITUDE", "LONGITUDE", "YEAR", "MISSIONID", "REGION", "WATERSHED"}
        missing = required - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Missing LBSP columns: {', '.join(sorted(missing))}")
        for line, row in enumerate(reader, start=2):
            try:
                longitude = float(row["LONGITUDE"])
                latitude = float(row["LATITUDE"])
                year = int(row["YEAR"])
            except (KeyError, TypeError, ValueError) as error:
                raise ValueError(f"Invalid LBSP record on line {line}: {error}") from error
            if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
                raise ValueError(f"Invalid coordinates on line {line}")

            features.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [longitude, latitude]},
                "properties": {
                    "site_id": row["SITE"],
                    "year": year,
                    "mission_id": row["MISSIONID"],
                    "region": row["REGION"],
                    "watershed": row["WATERSHED"],
                },
            })

    with open(output_geojson, "w", encoding="utf-8") as destination:
        json.dump({"type": "FeatureCollection", "totalFeatures": len(features),
                   "features": features}, destination, indent=2)
        destination.write("\n")
    print(f"Generated {output_geojson} ({len(features)} sites).")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    run_etl(root / "source" / "LBSP_SITES.csv", root / "data" / "lbsp_sites.geojson")
