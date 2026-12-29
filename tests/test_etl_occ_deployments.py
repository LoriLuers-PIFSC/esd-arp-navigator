import contextlib
import csv
import io
import json
import tempfile
import unittest
from pathlib import Path

from scripts.etl_occ_deployments import run_etl


class OccDeploymentsTest(unittest.TestCase):
    def convert(self, rows):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "deployments.csv"
            destination = Path(directory) / "deployments.json"
            with source.open("w", encoding="utf-8", newline="") as file:
                writer = csv.DictWriter(file, fieldnames=rows[0].keys())
                writer.writeheader()
                writer.writerows(rows)
            warnings = io.StringIO()
            with contextlib.redirect_stderr(warnings):
                run_etl(source, destination)
            return json.loads(destination.read_text(encoding="utf-8")), warnings.getvalue()

    def test_multiple_deployments_and_missing_fields(self):
        row = {
            "DATASTREAM": "STR DEPLOY", "UID_COLUMN": "INSTFIELDSUMMARYID",
            "UNIQUEID": "1", "ASSOC_OCC_SITEID": "OCC-1", "INST_SN": "001",
            "UTCDATETIME": "2024-07-26 23:35:19", "DEPLOY_NOTES": "not included",
        }
        second = dict(row, UNIQUEID="2", INST_SN="002", UTCDATETIME="")
        unlinked = dict(row, UNIQUEID="3", ASSOC_OCC_SITEID="")
        data, warnings = self.convert([row, second, unlinked])
        deployments = data["by_site"]["OCC-1"]
        self.assertEqual(len(deployments), 2)
        self.assertEqual({d["instrument_id"] for d in deployments}, {"001", "002"})
        self.assertIn({"type": "STR", "instrument_id": "002", "deployed_utc": ""}, deployments)
        self.assertIn("1 rows without an OCC site ID omitted", warnings)
        self.assertNotIn("DEPLOY_NOTES", deployments[0])

    def test_duplicate_ids_and_invalid_dates_fail(self):
        row = {
            "DATASTREAM": "CAU DEPLOY", "UID_COLUMN": "CAUDEPLOYID",
            "UNIQUEID": "1", "ASSOC_OCC_SITEID": "OCC-1",
            "INST_SN": "1", "UTCDATETIME": "2024-01-02 03:04:05",
        }
        with self.assertRaisesRegex(ValueError, "Duplicate deployment"):
            self.convert([row, row])
        with self.assertRaisesRegex(ValueError, "Invalid deployment date"):
            self.convert([dict(row, UTCDATETIME="2024-13-40 00:00:00")])


if __name__ == "__main__":
    unittest.main()
