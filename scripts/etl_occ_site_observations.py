#!/usr/bin/env python3
"""Build site-keyed OCC CAU, CTD and water chemistry observations."""

import csv
import json
import math
import sys
from datetime import datetime
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CTD_VALUES = {
    "temperature": "TEMP_DEGC",
    "salinity": "SALN_PSU",
}
WATER_VALUES = {
    "temperature": "TEMPERATURE_ITS90_BEST",
    "salinity": "SALINITY_PSS78_BEST",
    "dic": "DIC_UMOL_KG",
    "alkalinity": "TALK_UMOL_KG",
    "ph": "PH_TS_CALCULATED",
    "pco2": "PCO2_UATM_CALCULATED",
    "aragonite": "ARAGONITE_SAT",
}
WATER_FLAGS = {
    "temperature_flag": "TEMPERATURE_ITS90_CTD_FLAG",
    "temperature_origin": "TEMPERATURE_ITS90_BEST_ORIGIN",
    "salinity_ctd_flag": "SALINITY_PSS78_CTD_FLAG",
    "salinity_bottle_flag": "SALINITY_PSS78_BOTTLE_FLAG",
    "salinity_origin": "SALINITY_PSS78_BEST_ORIGIN",
    "dic_flag": "DIC_UMOL_KG_FLAG",
    "alkalinity_flag": "TALK_UMOL_KG_FLAG",
}


def read_rows(path, required):
    with open(path, encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        missing = set(required) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Missing columns in {path}: {', '.join(sorted(missing))}")
        for line, row in enumerate(reader, 2):
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"Malformed record in {path} on line {line}")
            yield line, row


def number(value, path, line):
    if not value.strip():
        return None
    try:
        result = float(value)
    except ValueError as error:
        raise ValueError(f"Invalid number {value!r} in {path} on line {line}") from error
    if not math.isfinite(result):
        raise ValueError(f"Non-finite number in {path} on line {line}")
    return result


def date(value, date_format, path, line):
    try:
        return datetime.strptime(value.strip(), date_format)
    except ValueError as error:
        raise ValueError(f"Invalid date {value!r} in {path} on line {line}") from error


def run_etl(cau_csv, ctd_old_csv, ctd_new_csv, water_csv, output_json):
    sites = {}
    skipped = {"CAU": 0, "CTD": 0, "water": 0}
    water_duplicates = 0

    def site_records(site):
        return sites.setdefault(site, {"cau": [], "ctd": [], "water": []})

    cau_columns = {"OCC_SITEID", "CAU_UNIT", "DEPLOYMENT_DATE", "RECOVERY_DATE",
                   "CALCIFICATION_RATE_BY_UNIT", "DATASTATUSID"}
    for line, row in read_rows(cau_csv, cau_columns):
        site = row["OCC_SITEID"].strip()
        if not site:
            skipped["CAU"] += 1
            continue
        start = date(row["DEPLOYMENT_DATE"], "%d-%b-%y", cau_csv, line)
        end = date(row["RECOVERY_DATE"], "%d-%b-%y", cau_csv, line)
        unit = row["CAU_UNIT"].strip()
        rate = number(row["CALCIFICATION_RATE_BY_UNIT"], cau_csv, line)
        flag = row["DATASTATUSID"].strip()
        if end < start or not unit or rate is None or flag not in set("01234567"):
            raise ValueError(f"Invalid CAU record in {cau_csv} on line {line}")
        site_records(site)["cau"].append({
            "unit": unit, "start": start.date().isoformat(), "end": end.date().isoformat(),
            "rate": rate, "flag": int(flag),
        })

    ctd_columns = {"ASSOC_OCC_SITEID", "CTDCASTID", "UTCDATETIME", "DEPTH_M"} | set(CTD_VALUES.values())
    for path in (ctd_old_csv, ctd_new_csv):
        for line, row in read_rows(path, ctd_columns):
            site = row["ASSOC_OCC_SITEID"].strip()
            if not site:
                skipped["CTD"] += 1
                continue
            timestamp = date(row["UTCDATETIME"], "%Y-%m-%d %H:%M:%S", path, line)
            depth = number(row["DEPTH_M"], path, line)
            cast = row["CTDCASTID"].strip()
            if depth is None or not cast:
                raise ValueError(f"Missing CTD depth or cast in {path} on line {line}")
            observation = {"date": timestamp.isoformat() + "Z", "depth": depth, "cast": cast}
            observation.update({key: number(row[column], path, line) for key, column in CTD_VALUES.items()})
            site_records(site)["ctd"].append(observation)

    water_columns = {"ASSOC_OCC_SITEID", "SAMPLE_ID", "TIMESTAMP_UTC", "DEPTH_METER"}
    water_columns |= set(WATER_VALUES.values()) | set(WATER_FLAGS.values())
    seen = set()
    for line, row in read_rows(water_csv, water_columns):
        site = row["ASSOC_OCC_SITEID"].strip()
        if not site:
            skipped["water"] += 1
            continue
        record = tuple(row.values())
        if record in seen:
            water_duplicates += 1
            continue
        seen.add(record)
        timestamp = date(row["TIMESTAMP_UTC"], "%Y-%m-%d %H:%M:%S", water_csv, line)
        depth = number(row["DEPTH_METER"], water_csv, line)
        sample = row["SAMPLE_ID"].strip()
        if depth is None or not sample:
            raise ValueError(f"Missing water sample depth or ID in {water_csv} on line {line}")
        observation = {"date": timestamp.isoformat() + "Z", "depth": depth, "sample": sample}
        observation.update({key: number(row[column], water_csv, line) for key, column in WATER_VALUES.items()})
        observation.update({key: row[column].strip() for key, column in WATER_FLAGS.items()})
        site_records(site)["water"].append(observation)

    with open(output_json, "w", encoding="utf-8") as destination:
        json.dump({"sites": sites}, destination, ensure_ascii=False, separators=(",", ":"))
        destination.write("\n")
    print(f"Generated {output_json} ({len(sites)} sites; omitted unlinked rows: {skipped}; "
          f"{water_duplicates} exact duplicate linked water rows).", file=sys.stderr)


if __name__ == "__main__":
    run_etl(ROOT / "source" / "v_ncei_occ_cau.csv",
            ROOT / "source" / "v_ncei_occ_ctd_2013-2019.csv",
            ROOT / "source" / "V_NCEI_OCC_CTD_FIXED.csv",
            ROOT / "source" / "v_ncei_occ_ocads_h2o.csv",
            ROOT / "data" / "occ_site_observations.json")
