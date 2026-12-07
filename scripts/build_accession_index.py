#!/usr/bin/env python3
"""
build_accession_index.py
Indexes accession_links.csv for rapid browser lookup by region and suite.
"""

import json, os
import pandas as pd

def clean_str(val):
    return "" if pd.isna(val) else str(val).strip()

def run_build(input_csv, output_json):
    df = pd.read_csv(input_csv, encoding="latin1")
    records, by_region_project = [], {}
    
    for _, row in df.iterrows():
        region = clean_str(row.get("REGIONCODE"))
        proj_title = clean_str(row.get("PROJECT_TITLE"))
        year_val = row.get("YEAR_START")
        
        item = {
            "title": clean_str(row.get("S2N_TITLE")) or clean_str(row.get("PACKAGE_NAME")),
            "package_name": clean_str(row.get("PACKAGE_NAME")),
            "project_title": proj_title,
            "region_code": region,
            "year": int(year_val) if pd.notna(year_val) else None,
            "s2n_id": clean_str(row.get("S2N_ID")),
            "accession_url": clean_str(row.get("ACCESSION_LINK")),
            "inport_url": clean_str(row.get("INPORT")),
            "archive_date": clean_str(row.get("ARCHIVE_DATE"))
        }
        records.append(item)
        
        by_region_project.setdefault(region, {}).setdefault(proj_title, []).append(item)
        
    os.makedirs(os.path.dirname(output_json), exist_ok=True)
    with open(output_json, "w", encoding="utf-8") as f:
        json.dump({"totalRecords": len(records), "by_region_and_project": by_region_project, "all_records": records}, f, indent=2)
    print(f"Generated {output_json} ({len(records)} accessions across {len(by_region_project)} regions).")

if __name__ == "__main__":
    run_build("accession_links.csv", "data/accession_lookup.json")