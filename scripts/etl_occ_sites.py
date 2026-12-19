#!/usr/bin/env python3
"""
etl_occ_sites.py
Converts OCC_LIST_OF_SITES_DATA_TABLE.csv into clean, web-ready GeoJSON.
"""

import json, os
from pathlib import Path
import pandas as pd

def normalize_region(r):
    if not isinstance(r, str): return "UNKNOWN"
    r = r.strip()
    return "PRIA" if r in ["PRIAs", "PRIA"] else r

def map_accession_region(region, island):
    if region in ["MHI", "NWHI"]: return "MHI/NWHI"
    if region in ["PRIA", "PRIAs"]: return "PRIA"
    if region == "AMSM": return "AMSM"
    if region == "MARIAN": return "MARIAN"
    if region == "CT": return "Timor-Leste" if "Timor" in str(island) else "PACIFIC"
    return region

def run_etl(input_csv, output_geojson):
    df = pd.read_csv(input_csv)
    features = []
    for _, row in df.iterrows():
        try:
            lon, lat = float(row["LONGITUDE"]), float(row["LATITUDE"])
        except (ValueError, TypeError):
            continue
            
        region = normalize_region(row.get("REGION", ""))
        island = str(row.get("ISLAND", "")).strip()
        depth_val = row.get("SITE_DEPTH_M")
        year_val = row.get("YEAR")
        year = None
        if pd.notna(year_val):
            year_number = float(year_val)
            if not year_number.is_integer():
                raise ValueError(f"Invalid YEAR for site {row.get('OCC_SITEID')}: {year_val}")
            year = int(year_number)
        
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
            "properties": {
                "site_id": str(row.get("OCC_SITEID", "")).strip(),
                "object_id": int(row.get("OBJECTID", 0)),
                "transect_id": str(row.get("TRANSECTID", "")).strip() if pd.notna(row.get("TRANSECTID")) else "",
                "assoc_rea_site": str(row.get("ASSOC_REA_SITE", "")).strip() if pd.notna(row.get("ASSOC_REA_SITE")) else "",
                "depth_m": float(depth_val) if pd.notna(depth_val) else None,
                "island": island,
                "region": region,
                "year": year,
                "accession_region": map_accession_region(region, island),
                "comments": str(row.get("COMMENTS", "")).strip() if pd.notna(row.get("COMMENTS")) else ""
            }
        })
        
    os.makedirs(os.path.dirname(output_geojson), exist_ok=True)
    with open(output_geojson, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "totalFeatures": len(features), "features": features}, f, indent=2)
    print(f"Generated {output_geojson} ({len(features)} sites).")

if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    run_etl(root / "source" / "OCC_LIST_OF_SITES_DATA_TABLE.csv", root / "data" / "occ_sites.geojson")