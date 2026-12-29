# esd-arp-navigator

![Dashboard Screenshot](./images/ncrmp_occ_screenshot.png)
<!-- Replace ./images/screenshot.png with your screenshot file name in the /images folder -->

## Overview
**esd-arp-navigator** is a static web map dashboard for exploring marine research sites and data packages from the Archipelagic Research Program (ARP) at NOAA PIFSC Ecosystem Sciences Division (ESD).

The tool provides an interactive map interface to browse PIFSC ESD ARP datasets. Selecting a project and clicking a site opens a sidebar with station details, instrument suite summaries, direct links to regional InPort metadata records, and download links for archived NCEI data packages.

### Currently Supported Datasets
* **NCRMP OCC Fixed Sites:** 876 long-term climate monitoring stations with records for:
  * Subsurface Temperature Recorders (STR)
  * Calcification & Bioerosion Monitoring Units (CAU/BMU)
  * CTD casts & water chemistry (H2O)
  * Diel suites & Carbonate Budget (CB)
  * Benthic photoquads & SfM photogrammetry (links out to the Optics Data Viewer)
* **Land-Based Sources of Pollution (LBSP):** monitoring sites across watersheds in American Samoa.
* **Fish nSPC, Diel Suite, and Carbonate Budget:** survey or deployment records, with regional archive links.
* **Subsurface Water Temperature:** instrument deployment locations and valid-data periods, with regional STR archive links.
* **Targeted Projects (in progress / modular):**
  * Special CRCP initiatives (ARMS cryptic diversity, bleaching surveys, marine debris)

The site is built with MapLibre GL JS, Esri World Imagery, and vanilla JavaScript. It runs entirely in the browser and is hosted via GitHub Pages, requiring no backend servers or database connections.

For a new project, see [How to add a dataset](how-to-add-data.md).

## Prerequisites
* A standard modern web browser (Chrome, Firefox, Safari, Edge)
* [Git](https://git-scm.com/)
* Optional (for local testing or running data build scripts):
  * Python 3.9+ with `pandas`

## Installing

### 1. Clone the repository
```bash
git clone https://github.com/LoriLuers-PIFSC/esd-arp-navigator.git
cd esd-arp-navigator
```

### Update LBSP sites

After updating `source/LBSP_SITES.csv`, open `scripts/etl_lbsp_sites.py` in
VS Code and select **Run Python File**. Alternatively, run it from the
repository root with a Python interpreter on your PATH:

```powershell
python scripts\etl_lbsp_sites.py
```

On macOS or Linux, use `python3 scripts/etl_lbsp_sites.py` instead.
The script uses Python's standard library and writes `data/lbsp_sites.geojson`.
Commit both the updated CSV and GeoJSON to publish the changes on GitHub Pages.

The Site Year filter uses the `year` property in each project's GeoJSON.
LBSP gets this from the CSV's `YEAR` column. OCC currently has no year data;
if a `YEAR` column is added to its source CSV, rerun `scripts/etl_occ_sites.py`
(requires `pandas`) and publish the resulting GeoJSON. Sites without a year
remain visible under All Years but are excluded when a specific year is selected.

### Update fish, diel suite, or carbonate budget records

After updating the corresponding CSV in `source`, run
`scripts/etl_project_sites.py` using VS Code's **Run Python File** or:

```powershell
python scripts\etl_project_sites.py
```

This standard-library script rebuilds all three GeoJSON files. To rebuild just
one, pass `fish`, `diel`, or `carbonate` as an argument. Each CSV row is a
survey or deployment record; repeated site IDs are retained. Records missing
both coordinates are reported and omitted from the map. Regional archive
matches do not establish that an archive contains the selected record.
When points overlap, select a record from the list in the site details.
Commit updated source and GeoJSON files to publish them.

### Update subsurface water temperature records

After updating `source/V_OCC_STR_FIELDDATA_20261229.csv`, run:

```powershell
python scripts\etl_str_sites.py
```

The converter includes all instrument types and omits repeated rows with the
same instrument summary ID. It reads the location and date columns before the
free-text notes, which are excluded from the map. The year filter includes the
deployment year and every year covered by the valid-data period; records with
no dates remain visible under All Years. An STR archive is a regional match,
not confirmation that it contains the selected record, instrument, or year.
Commit the updated source and GeoJSON files to publish them.

## Resources

## Version Control Platform
- Git

## License
See the [LICENSE.md](./LICENSE.md) for details

## Disclaimer
This repository is a scientific product and is not official communication of the National Oceanic and Atmospheric Administration, or the United States Department of Commerce. All NOAA GitHub project code is provided on an ‘as is’ basis and the user assumes responsibility for its use. Any claims against the Department of Commerce or Department of Commerce bureaus stemming from the use of this GitHub project will be governed by all applicable Federal law. Any reference to specific commercial products, processes, or services by service mark, trademark, manufacturer, or otherwise, does not constitute or imply their endorsement, recommendation or favoring by the Department of Commerce. The Department of Commerce seal and logo, or the seal and logo of a DOC bureau, shall not be used in any manner to imply endorsement of any commercial product or activity by DOC or the United States Government.
