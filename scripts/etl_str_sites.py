#!/usr/bin/env python3
"""Convert subsurface temperature instrument records to GeoJSON."""

import csv
import json
import re
import sys
from datetime import datetime
from pathlib import Path

if __package__:
    from .etl_project_sites import REGIONS
else:
    from etl_project_sites import REGIONS


ROOT = Path(__file__).resolve().parent.parent
PREFIX_COLUMNS = [
    "INSTFIELDSUMMARYID", "INSTID", "INST_SN", "INSTRUMENT_TYPE",
    "ASSOC_OCC_SITEID", "TRANSECTID", "REGIONCODE", "REGION",
    "LOCATIONCODE", "LOCATION", "LATITUDE", "LONGITUDE", "SITETAG_OLD",
    "PRIORITY", "DATA_STATUS", "VALID_DATA_START", "VALID_DATA_END",
    "DEPLOY_CRUISE", "DEPLOY_SITEVISITID", "DEPLOY_SENSOR_DEPTH", "DEPLOY_UTC",
]


def parse_date(value, date_format, line):
    if not value:
        return None
    try:
        return datetime.strptime(value, date_format)
    except ValueError as error:
        raise ValueError(f"Invalid date {value!r} on line {line}") from error


def run_etl(input_csv, output_geojson):
    features = []
    seen = {}
    duplicates = 0
    excluded = 0
    with open(input_csv, encoding="cp1252", newline="") as source:
        header = next(csv.reader([source.readline()]))
        if header[:len(PREFIX_COLUMNS)] != PREFIX_COLUMNS:
            raise ValueError(f"Unexpected columns in {input_csv}")

        # The export has unquoted commas and line breaks in notes after DEPLOY_UTC.
        for line_number, line in enumerate(source, start=2):
            if not re.match(r"^\d+,", line):
                continue
            fields = next(csv.reader([line]))[:len(PREFIX_COLUMNS)]
            if len(fields) != len(PREFIX_COLUMNS):
                raise ValueError(f"Incomplete record on line {line_number}")
            row = dict(zip(PREFIX_COLUMNS, fields))
            record_id = row["INSTFIELDSUMMARYID"]
            if record_id in seen:
                if seen[record_id] != fields:
                    raise ValueError(f"Conflicting record {record_id} on line {line_number}")
                duplicates += 1
                continue
            seen[record_id] = fields
            if row["INSTRUMENT_TYPE"].strip() != "STR":
                excluded += 1
                continue

            site_id = row["ASSOC_OCC_SITEID"].strip()
            island = row["LOCATION"].strip()
            region_name = row["REGION"].strip()
            if not site_id or not island:
                raise ValueError(f"Missing site or location on line {line_number}")
            if region_name not in REGIONS:
                raise ValueError(f"Unknown region {region_name!r} on line {line_number}")
            region, accession_region = REGIONS[region_name]
            if region == "CT" and "timor" not in island.lower():
                accession_region = "PACIFIC"

            try:
                lat, lon = float(row["LATITUDE"]), float(row["LONGITUDE"])
            except ValueError as error:
                raise ValueError(f"Invalid coordinates on line {line_number}") from error
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError(f"Invalid coordinates on line {line_number}")

            start = parse_date(row["VALID_DATA_START"], "%d-%b-%y %H.%M.%S", line_number)
            end = parse_date(row["VALID_DATA_END"], "%d-%b-%y %H.%M.%S", line_number)
            deployed = parse_date(row["DEPLOY_UTC"], "%Y-%m-%d %H:%M:%S", line_number)
            if start and end and start > end:
                raise ValueError(f"Invalid valid-data period on line {line_number}")
            years = set()
            if start and end:
                years.update(range(start.year, end.year + 1))
            else:
                years.update(date.year for date in (start, end) if date)
            if deployed:
                years.add(deployed.year)

            features.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "site_id": site_id,
                    "record_id": record_id,
                    "instrument_type": row["INSTRUMENT_TYPE"].strip(),
                    "region": region,
                    "accession_region": accession_region,
                    "island": island,
                    "years": sorted(years),
                    "deployment_date": deployed.date().isoformat() if deployed else "",
                    "valid_data_start": start.date().isoformat() if start else "",
                    "valid_data_end": end.date().isoformat() if end else "",
                },
            })

    with open(output_geojson, "w", encoding="utf-8") as destination:
        json.dump({"type": "FeatureCollection", "totalFeatures": len(features),
                   "features": features}, destination, ensure_ascii=False, indent=2)
        destination.write("\n")
    print(f"Generated {output_geojson} ({len(features)} STR records; "
          f"{duplicates} duplicate rows and {excluded} non-STR records omitted).", file=sys.stderr)


if __name__ == "__main__":
    run_etl(ROOT / "source" / "V_OCC_STR_FIELDDATA_20261229.csv",
            ROOT / "data" / "str_sites.geojson")
