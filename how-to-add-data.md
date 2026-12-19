# How to add a dataset

The dashboard is a static website. Adding a new project usually requires a site
CSV, a GeoJSON file, a project configuration entry, and an update to the
project selector. If archived data is available, the archive lookup also needs
matching project and region codes.

These instructions are for an **entirely new project**. To update an existing
project's sites, use the converter instructions in the [README](README.md).

## 1. Prepare the site data

Save the source CSV in [`source`](source). Include a site ID, latitude,
longitude, region, island or location, and the sampling year when known.
Confirm the coordinates are longitude and latitude in WGS 84 (EPSG:4326).

Decide what each row represents: a site or a survey/deployment at a site. Do
not discard repeated site IDs if they represent different observations. Records
without coordinates cannot be placed on the map; check the converter's output
for skipped records and correct the source when possible.

## 2. Convert the sites to GeoJSON

The browser reads GeoJSON from [`data`](data), not the site CSV directly.
Create a Python converter for the new CSV, using
[`etl_lbsp_sites.py`](scripts/etl_lbsp_sites.py) or
[`etl_project_sites.py`](scripts/etl_project_sites.py) as a starting point.
Update the input columns, output filename, region mappings, and record details
for the new dataset. The existing project converter is tailored to its three
current input formats: adding a filename to `PROJECTS` alone is not enough for
a different format.

Write a GeoJSON `FeatureCollection` containing a `Point` for each mapped
record. Coordinates must be in **longitude, latitude** order. For example:

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [-170.66486, -14.272904] },
      "properties": {
        "site_id": "TUT-6010",
        "region": "AMSM",
        "accession_region": "AMSM",
        "island": "Tutuila",
        "year": 2022
      }
    }
  ]
}
```

The existing map search and filters expect `site_id`, `region`, and `island`
to be strings. Use a numeric `year` for the year filter; a selected year
excludes records without that year. The default popup for new projects also
displays `year`, so update the popup in [`index.html`](index.html) if the year
is unavailable. Include additional properties needed for the details panel.
Run the converter and check its record count and any warnings.

## 3. Add the project configuration

Add an entry to `project_groups` in
[`data/projects_config.json`](data/projects_config.json). Give it a unique
`id`, a title, short name, description, and the path to the generated GeoJSON.
For archive matching, use `accession_project_titles` with the exact
`PROJECT_TITLE` values from the accession CSV. For example, the fish project
uses:

```json
{
  "id": "fish_nspc",
  "title": "Fish Surveys (nSPC)",
  "short_name": "Fish nSPC",
  "description": "Reef fish stationary point count survey records.",
  "site_data_url": "data/fish_nspc_sites.geojson",
  "accession_project_titles": ["Fish SPC"]
}
```

Some older projects use `accession_filter_prefix` instead; it matches all
project titles starting with that prefix. An exact list is safer when only
specific archive categories belong to the new project.

## 4. Connect regions and archives

The map uses a site's `region` for its region filter and colors. Its
`accession_region` must match a `REGIONCODE` in
[`source/accession_links.csv`](source/accession_links.csv). For example,
fish sites in the Northwestern Hawaiian Islands use `region: "NWHI"` and
`accession_region: "MHI/NWHI"` because the archive index combines the Hawaiian
regions. The region-name mappings for the current fish, diel, and carbonate
converters are in [`etl_project_sites.py`](scripts/etl_project_sites.py).

Add or correct archive rows in the accession CSV as needed. Check both
`REGIONCODE` and `PROJECT_TITLE`: they must match the site's accession region
and the project's configured titles. The source CSV is currently read as
Latin-1 by the index builder; preserve its encoding when editing it.

After changing the accession CSV, rebuild
[`data/accession_lookup.json`](data/accession_lookup.json). From the repository
root, with Python and `pandas` installed, run:

```powershell
python -c "from scripts.build_accession_index import run_build; run_build(r'source\accession_links.csv', r'data\accession_lookup.json')"
```

The lookup groups archives by **region and project**, not by site. A displayed
archive may not contain the selected site or year. Missing regional matches
show a no-archives message; do not assign a broader region just to create a
match unless it is appropriate for the dataset.

## 5. Add the project to the dashboard

In [`index.html`](index.html), add an `<option>` inside `project-select` whose
value is the same as the configuration `id`:

```html
<option value="fish_nspc">Fish Surveys (nSPC)</option>
```

The selector options and several display rules are currently maintained in
the HTML/JavaScript, not generated entirely from the configuration. Review
the following for the new project:

- The region buttons and `REGION_COLORS`/map color expression, if its region
  codes are not already supported.
- The popup and station details in `initMapLayers` and `openDrawer`, if the
  new fields differ from the existing datasets.
- The search field and record-count label in `applyFilters`, if the project
  uses something other than an island name or represents observations rather
  than sites.

## 6. Test and publish

From the repository root, start a local server with Python:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000/`, select the project, and check:

1. The expected number of points appears, including repeated observations.
2. Region, year, and search filters show the right records.
3. Clicking a point shows the correct details; overlapping records can be
   selected from the list in the details panel.
4. Archive links match the project's category and region; test a region
   without archives too.
5. The existing projects still load and filter correctly.

Stop the server with Ctrl+C. Commit the source CSV, converter, generated
GeoJSON, configuration and HTML changes, and the rebuilt accession lookup if
it changed. Push them to the branch used by GitHub Pages to publish.