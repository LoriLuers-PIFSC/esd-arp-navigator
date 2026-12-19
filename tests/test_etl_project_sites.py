import contextlib
import csv
import io
import json
import tempfile
import unittest
from pathlib import Path

from scripts.etl_project_sites import run_etl


class ProjectSitesTest(unittest.TestCase):
    def convert(self, project, rows):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "sites.csv"
            destination = Path(directory) / "sites.geojson"
            with source.open("w", encoding="utf-8", newline="") as file:
                writer = csv.DictWriter(file, fieldnames=rows[0].keys())
                writer.writeheader()
                writer.writerows(rows)
            warnings = io.StringIO()
            with contextlib.redirect_stderr(warnings):
                run_etl(project, source, destination)
            return json.loads(destination.read_text(encoding="utf-8")), warnings.getvalue()

    def test_fish_preserves_visits_and_reports_missing_coordinates(self):
        row = {
            "SITE": "TUT-1", "DATE_": "2023-04-27", "YEAR": "2023",
            "REGION_NAME": "American Samoa", "ISLAND": "Tutuila",
            "LATITUDE": "-14.2", "LONGITUDE": "-170.6", "METHOD": "nSPC",
        }
        later = dict(row, DATE_="2023-07-07", LATITUDE="-14.3")
        missing = dict(row, SITE="GUA-1", LATITUDE="", LONGITUDE="")
        data, warnings = self.convert("fish", [row, later, missing])
        self.assertEqual(data["totalFeatures"], 2)
        self.assertIn("GUA-1", warnings)
        self.assertEqual([f["properties"]["date_"] for f in data["features"]],
                         ["2023-04-27", "2023-07-07"])
        props = data["features"][0]["properties"]
        self.assertEqual((props["region"], props["accession_region"], props["year"]),
                         ("AMSM", "AMSM", 2023))
        self.assertEqual(data["features"][0]["geometry"]["coordinates"], [-170.6, -14.2])

    def test_suite_records_map_combined_hawaiian_archives(self):
        row = {
            "OCC_SITEID": "OCC-1", "YEAR": "2024", "REGION": "Northwestern Hawaiian Islands",
            "LOCATION": "Kure", "LATITUDE": "28.4", "LONGITUDE": "-178.3",
            "CRUISE_ID": "TEST",
        }
        for project in ("diel", "carbonate"):
            with self.subTest(project=project):
                data, _ = self.convert(project, [row])
                props = data["features"][0]["properties"]
                self.assertEqual((props["region"], props["accession_region"]), ("NWHI", "MHI/NWHI"))
                self.assertEqual((props["island"], props["cruise_id"]), ("Kure", "TEST"))

    def test_partial_coordinates_and_unknown_regions_fail(self):
        row = {
            "SITE": "X", "YEAR": "2022", "REGION_NAME": "American Samoa",
            "ISLAND": "Tutuila", "LATITUDE": "-14", "LONGITUDE": "",
        }
        with self.assertRaises(ValueError):
            self.convert("fish", [row])
        with self.assertRaisesRegex(ValueError, "Unknown region"):
            self.convert("fish", [dict(row, LONGITUDE="-170", REGION_NAME="Unknown")])

    def test_region_names_match_archive_lookup_codes(self):
        row = {
            "SITE": "X", "YEAR": "2022", "ISLAND": "Island",
            "LATITUDE": "-14", "LONGITUDE": "-170",
        }
        cases = {
            "Pacific Remote Island Areas": ("PRIA", "PRIA"),
            "Mariana Archipelago": ("MARIAN", "MARIAN"),
            "Main Hawaiian Islands": ("MHI", "MHI/NWHI"),
            "Coral Triangle": ("CT", "Timor-Leste"),
        }
        for region_name, expected in cases.items():
            with self.subTest(region=region_name):
                data, _ = self.convert("fish", [dict(row, REGION_NAME=region_name)])
                props = data["features"][0]["properties"]
                self.assertEqual((props["region"], props["accession_region"]), expected)


if __name__ == "__main__":
    unittest.main()
