import contextlib
import csv
import io
import json
import tempfile
import unittest
from pathlib import Path

from scripts.etl_occ_site_observations import CTD_VALUES, WATER_FLAGS, WATER_VALUES, run_etl


class OccSiteObservationsTest(unittest.TestCase):
    def convert(self, cau, old, new, water):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            paths = [root / name for name in ("cau.csv", "old.csv", "new.csv", "water.csv")]
            for path, rows in zip(paths, (cau, old, new, water)):
                with path.open("w", encoding="utf-8", newline="") as file:
                    writer = csv.DictWriter(file, fieldnames=rows[0].keys())
                    writer.writeheader()
                    writer.writerows(rows)
            output = root / "observations.json"
            warnings = io.StringIO()
            with contextlib.redirect_stderr(warnings):
                run_etl(*paths, output)
            return json.loads(output.read_text(encoding="utf-8")), warnings.getvalue()

    def rows(self):
        cau = {
            "OCC_SITEID": "OCC-1", "CAU_UNIT": "unit-1", "DEPLOYMENT_DATE": "10-SEP-10",
            "RECOVERY_DATE": "05-SEP-13", "CALCIFICATION_RATE_BY_UNIT": "0.015", "DATASTATUSID": "0",
        }
        ctd = {
            "ASSOC_OCC_SITEID": "OCC-1", "CTDCASTID": "1",
            "UTCDATETIME": "2019-01-02 03:04:05", "DEPTH_M": "3",
            **{name: "28" for name in CTD_VALUES.values()},
        }
        water = {
            "ASSOC_OCC_SITEID": "OCC-1", "SAMPLE_ID": "sample-1",
            "TIMESTAMP_UTC": "2022-01-02 03:04:05", "DEPTH_METER": "4",
            **{name: "" for name in WATER_VALUES.values()},
            **{name: "" for name in WATER_FLAGS.values()},
        }
        water["DIC_UMOL_KG"] = "1900"
        water["DIC_UMOL_KG_FLAG"] = "3"
        return cau, ctd, water

    def test_preserves_unit_observations_depths_and_quality_flags(self):
        cau, ctd, water = self.rows()
        data, warnings = self.convert(
            [cau, dict(cau, CALCIFICATION_RATE_BY_UNIT="0.013", DATASTATUSID="5"),
             dict(cau, OCC_SITEID="")],
            [ctd], [dict(ctd, CTDCASTID="2", UTCDATETIME="2022-03-04 05:06:07")],
            [water, water],
        )
        site = data["sites"]["OCC-1"]
        self.assertEqual([(x["rate"], x["flag"]) for x in site["cau"]], [(0.015, 0), (0.013, 5)])
        self.assertEqual((site["cau"][0]["start"], site["cau"][0]["end"]), ("2010-09-10", "2013-09-05"))
        self.assertEqual([x["date"][:4] for x in site["ctd"]], ["2019", "2022"])
        self.assertEqual(site["ctd"][0]["depth"], 3)
        self.assertEqual(len(site["water"]), 1)
        self.assertEqual((site["water"][0]["dic"], site["water"][0]["dic_flag"]), (1900, "3"))
        self.assertIsNone(site["water"][0]["alkalinity"])
        self.assertIn("1 exact duplicate linked water rows", warnings)

    def test_invalid_rate_and_reversed_period_fail(self):
        cau, ctd, water = self.rows()
        with self.assertRaisesRegex(ValueError, "Non-finite"):
            self.convert([dict(cau, CALCIFICATION_RATE_BY_UNIT="NaN")], [ctd], [ctd], [water])
        with self.assertRaisesRegex(ValueError, "Invalid CAU record"):
            self.convert([dict(cau, RECOVERY_DATE="05-SEP-09")], [ctd], [ctd], [water])


if __name__ == "__main__":
    unittest.main()
