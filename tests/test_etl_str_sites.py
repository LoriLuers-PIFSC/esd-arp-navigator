import contextlib
import csv
import io
import json
import tempfile
import unittest
from pathlib import Path

from scripts.etl_str_sites import PREFIX_COLUMNS, run_etl


class TemperatureSitesTest(unittest.TestCase):
    def convert(self, rows):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "sites.csv"
            destination = Path(directory) / "sites.geojson"
            with source.open("w", encoding="cp1252", newline="") as file:
                writer = csv.writer(file)
                writer.writerow(PREFIX_COLUMNS + ["DEPLOY_NOTES"])
                for row in rows:
                    writer.writerow([row.get(column, "") for column in PREFIX_COLUMNS] + ["notes"])
            with contextlib.redirect_stderr(io.StringIO()):
                run_etl(source, destination)
            return json.loads(destination.read_text(encoding="utf-8"))

    def test_deployment_and_data_years_and_duplicate_records(self):
        row = {
            "INSTFIELDSUMMARYID": "101", "INSTRUMENT_TYPE": "STR",
            "ASSOC_OCC_SITEID": "OCC-TUT-1", "REGION": "American Samoa",
            "LOCATION": "Tutuila", "LATITUDE": "-14.2", "LONGITUDE": "-170.6",
            "DEPLOY_UTC": "2009-12-31 23:00:00",
            "VALID_DATA_START": "01-JAN-10 00.00.00",
            "VALID_DATA_END": "01-FEB-12 00.00.00",
        }
        data = self.convert([row, row, dict(row, INSTFIELDSUMMARYID="102",
                                           DEPLOY_UTC="", VALID_DATA_START="", VALID_DATA_END="")])
        self.assertEqual(data["totalFeatures"], 2)
        first, second = data["features"]
        self.assertEqual(first["geometry"]["coordinates"], [-170.6, -14.2])
        self.assertEqual(first["properties"]["years"], [2009, 2010, 2011, 2012])
        self.assertEqual(first["properties"]["instrument_type"], "STR")
        self.assertEqual(first["properties"]["accession_region"], "AMSM")
        self.assertEqual(second["properties"]["years"], [])
        self.assertNotIn("deploy_notes", first["properties"])

    def test_archive_regions_and_conflicting_duplicates(self):
        row = {
            "INSTFIELDSUMMARYID": "101", "INSTRUMENT_TYPE": "STR", "ASSOC_OCC_SITEID": "OCC-1",
            "REGION": "Coral Triangle", "LOCATION": "New Britain",
            "LATITUDE": "-5", "LONGITUDE": "150",
            "VALID_DATA_START": "01-JAN-10 00.00.00",
        }
        data = self.convert([row, dict(row, INSTFIELDSUMMARYID="102", LOCATION="Timor Leste")])
        self.assertEqual([feature["properties"]["accession_region"] for feature in data["features"]],
                         ["PACIFIC", "Timor-Leste"])
        self.assertEqual(data["features"][0]["properties"]["years"], [2010])
        with self.assertRaisesRegex(ValueError, "Conflicting record"):
            self.convert([row, dict(row, LOCATION="Timor Leste")])
        with self.assertRaisesRegex(ValueError, "Invalid valid-data period"):
            self.convert([dict(row, VALID_DATA_END="01-JAN-09 00.00.00")])

    def test_only_str_records_are_included(self):
        row = {
            "INSTFIELDSUMMARYID": "1", "INSTRUMENT_TYPE": "STR",
            "ASSOC_OCC_SITEID": "OCC-1", "REGION": "American Samoa",
            "LOCATION": "Tutuila", "LATITUDE": "-14", "LONGITUDE": "-170",
        }
        data = self.convert([row, dict(row, INSTFIELDSUMMARYID="2", INSTRUMENT_TYPE="SST-STR"),
                             dict(row, INSTFIELDSUMMARYID="3", INSTRUMENT_TYPE="SBE37"),
                             dict(row, INSTFIELDSUMMARYID="4", INSTRUMENT_TYPE="STPR")])
        self.assertEqual([feature["properties"]["record_id"] for feature in data["features"]], ["1"])


if __name__ == "__main__":
    unittest.main()
