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
  * **Explore Site:** CAU period averages and depth-aware CTD and water chemistry observations.
  * **STR time-series preview:** processed-data availability badges and monthly temperature overviews for sites in the published STR manifest, with clickable year/month navigation, custom UTC timeframes, and hourly details.
* **Land-Based Sources of Pollution (LBSP):** monitoring sites across watersheds in American Samoa.
* **Fish nSPC, Diel Suite, and Carbonate Budget:** survey or deployment records, with regional archive links.
* **Subsurface Water Temperature (STR):** STR deployment locations and valid-data periods, with regional STR archive links.
* **Targeted Projects (in progress / modular):**
  * Special CRCP initiatives (ARMS cryptic diversity, bleaching surveys, marine debris)

The site is built with MapLibre GL JS, Esri World Imagery, and vanilla JavaScript. It runs entirely in the browser and is hosted via GitHub Pages, requiring no backend servers or database connections.

For a new project, see [How to add a dataset](how-to-add-data.md).

### Map depth markers

The default marker style is region-colored circles. The optional Depth (feet)
style uses recorded site depths from `depth_m` or `site_depth_m` (meters):
green circles below 20 ft,
yellow squares from 20 through 60 ft inclusive, and red triangles above 60 ft.
Missing, invalid, or negative depths use gray circles. Projects without
recorded site depths, including the current STR deployment-location export,
also use gray circles; deployment depths are not inferred. The Map markers
selector switches back to region-colored circles. Region, year, search, and
record selection work with either style.

### Station data-availability filters

NCRMP Permanent Sites includes CTD, H2O (water samples), STR, Carb Budgets,
Diel Suite, and CAU toggle badges.
Unselected badges are light; selected badges are dark. Click again to deselect,
or use Enter/Space when focused.
With multiple types selected, a site must have **all** selected types; clearing
them shows all sites. These combine with region, year, and search filters and
update both the map and count. Switching projects clears the selections, and
other projects hide the controls.

CTD/H2O/CAU availability uses linked site-observation records, matching Station
Details; STR uses the published processing manifest. Carb Budgets and Diel Suite
use site IDs in their survey/deployment GeoJSON files, not instrument flags or
confirmation that processed measurements are available. These indicate site-wide
indexed records, not a complete archive inventory, QC approval, or availability
in a particular year. Controls remain disabled until all availability sources load.
Loading failures are explicit and offer a retry without blocking the map.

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

### Update current OCC deployments

After updating `source/V_OCC_CURRENT_DEPLOYMENTS.csv`, run:

```powershell
python scripts\etl_occ_deployments.py
```

The script writes `data/occ_deployments.json` for the OCC Station Details
panel. It reports and omits records without an associated OCC site ID; missing
deployment dates are shown as not recorded. The export is a snapshot, not live
deployment status. Publish the updated JSON with the site.

### Update OCC site observations

After updating `source/v_ncei_occ_cau.csv`, `source/v_ncei_occ_ctd_2013-2019.csv`,
`source/V_NCEI_OCC_CTD_FIXED.csv`, or `source/v_ncei_occ_ocads_h2o.csv`, run:

```powershell
python scripts\etl_occ_site_observations.py
```

This writes `data/occ_site_observations.json` for the OCC station drawer and
Explore Site page. Records without an OCC site ID and exact duplicate linked
water-chemistry rows are reported and omitted; no site is inferred from
coordinates. Publish the generated JSON with the website. The current CTD
exports contain 2013–2019 and 2022 observations. The Station Details
availability indicators show whether the current site data contains CAU, CTD,
or water-sample records; they do not represent a complete archive inventory or
guarantee that records pass quality control.

CAU rates are grouped by their actual deployment–recovery dates. Within each
period, selected measurements for a unit are averaged first, then units are
equally weighted. Standard QC includes flags 0, 2 and 5; strict QC includes
only 0. Counts distinguish units from source records, and individual records
and flags remain visible on Explore Site. CTD and water chemistry charts show
individual measurements by UTC date and recorded depth, not annual averages.
Water-chemistry source flags are displayed without filtering values; calculated
carbonate measurements display associated DIC and alkalinity flags, not a
separate quality assessment of the calculated value.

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

The converter includes only `STR` instrument records; `SST-STR`, `SBE37`, and
`STPR` are excluded. It omits repeated rows with the same instrument summary
ID and reads the location and date columns before the
free-text notes, which are excluded from the map. The year filter includes the
deployment year and every year covered by the valid-data period; records with
no dates remain visible under All Years. An STR archive is a regional match,
not confirmation that it contains the selected record, instrument, or year.
Commit the updated source and GeoJSON files to publish them.

The Explore Site page includes STR visualizations for sites in the published
processing manifest.
[`data/str_timeseries_index.json`](data/str_timeseries_index.json) configures
the public Google Cloud Storage `manifest.json` URL and the site-file base URL.
The manifest maps site IDs to actual available years. Station Details and
Explore Site share the same loader; the STR badge lists the indexed year span
and count, with every indexed year in its tooltip. A missing site shows
"No processed data indexed", while loading failures show an explicit error.
Availability does not imply QC approval or complete yearly coverage.
Selecting a record under Subsurface Water Temperature (STR), Carbonate Budget
Surveys, or Diel Suite Deployments also shows the STR badge and Explore Site
link in Station Details, using the record's OCC site ID. The explorer shows
existing OCC observations and all indexed STR years for that site, not just
the selected survey or deployment. This does not add visualizations of the
carbonate-budget survey or diel instrument records themselves. Other projects
do not show this section.
The filename convention is `{base_url}/{year}/{site_id}_{year}_hourly.csv`.
The preview does not scan the bucket or modify the all-sites STR processing.
After processing publishes new hourly files and updates the manifest, reload
the website to read the updated index. There is no local time-series index
rebuild command. `etl_str_sites.py` remains a separate converter for
deployment locations, not processed time-series availability.

The browser reads the indexed yearly CSVs once on opening the site and keeps
the hourly records in memory for navigation. The all-years overview plots
monthly averages of recorded hourly means, equally weighted by hour, with
bars from the lowest hourly minimum to the highest hourly maximum. These are
not sample-count-weighted averages. Missing months are not interpolated;
partial months contribute only their recorded hours. Monthly point details
include the number of hourly means versus calendar hours and source sample
counts, identifying missing counts separately.

Click a year button or use the year selector, then click or keyboard-activate
a monthly point to show hourly means, within-hour minimum–maximum ranges,
and the source records. All Years resets the view. Custom start/end dates
are UTC and include the entire end date; ranges of up to 31 days also show
hourly details, while longer ranges show monthly summaries. Unavailable or
invalid yearly files are explicitly listed as an incomplete overview, with a
retry button; they are not interpreted as confirmed absence of observations.
Yearly CSV links remain available below the charts.

To add processed years or sites, publish their hourly CSVs and update the
processing manifest. Change the local STR index configuration only if the
manifest or site-file base URL changes. The CSV must contain `hour_utc`,
`temp_mean_c`, `temp_min_c`, `temp_max_c`, and `n_obs`; timestamps must be
unique UTC hours within the indexed year. Browser reads use the
Cloud Storage JSON API media endpoint, which supports cross-origin browser
reads independently of bucket XML API CORS configuration. The manifest and
hourly CSVs are fetched without credentials; source download links retain the
public object URLs. If no yearly CSV can be fetched, the explorer explicitly
reports a load failure rather than implying that no observations exist.
This remains separate from the STR
deployment-location index and works on the static GitHub Pages site.

## Resources

## Version Control Platform
- Git

## License
See the [LICENSE.md](./LICENSE.md) for details

## Disclaimer
This repository is a scientific product and is not official communication of the National Oceanic and Atmospheric Administration, or the United States Department of Commerce. All NOAA GitHub project code is provided on an ‘as is’ basis and the user assumes responsibility for its use. Any claims against the Department of Commerce or Department of Commerce bureaus stemming from the use of this GitHub project will be governed by all applicable Federal law. Any reference to specific commercial products, processes, or services by service mark, trademark, manufacturer, or otherwise, does not constitute or imply their endorsement, recommendation or favoring by the Department of Commerce. The Department of Commerce seal and logo, or the seal and logo of a DOC bureau, shall not be used in any manner to imply endorsement of any commercial product or activity by DOC or the United States Government.
