# esd-arp-navigator

## Overview
**esd-arp-navigator** is a high-performance, client-side geospatial web portal designed to showcase scientific datasets collected by the Ecosystem Sciences Division (ESD) Archipelago Research Program (ARP) across the Pacific (American Samoa, Mariana Archipelago, Main Hawaiian Islands, Northwestern Hawaiian Islands, and Pacific Remote Island Areas).

The portal serves as an interactive map and project portfolio viewer that allows researchers, managers, and partners to:
- **Discover Research Stations:** Explore long-term National Coral Reef Monitoring Program (NCRMP) Ocean and Climate Change (OCC) fixed stations, Land-Based Sources of Pollution (LBSP) priority watersheds, and targeted Coral Reef Conservation Program (CRCP) initiatives.
- **Inspect Monitoring Instrumentation & Suites:** Filter and view stations equipped with Subsurface Temperature Recorders (STR), Calcification & Bioerosion Monitoring Units (CAUs/BMUs), CTD and water chemistry sampling, Diel suites, Carbonate Budget surveys, and benthic imagery.
- **Direct Archive & Metadata Integration:** Dynamically link research locations to regional NOAA InPort metadata catalog items and direct National Centers for Environmental Information (NCEI) accession download landing pages.
- **Connect 3D Photogrammetry:** Deep-link directly to external visual tools, including the [Optics Data Viewer](https://github.com/MichaelAkridge-NOAA/optics-data-viewer), for interactive 3D point cloud and Structure-from-Motion (SfM) model exploration.
- **Zero-Server-Cost Architecture:** Built entirely as a static web application hosted on GitHub Pages, eliminating server wake-up lag and cold-start delays.

## Prerequisites
To run, develop, or build datasets for this repository locally, you will need:
- A modern web browser supporting WebGL (e.g., Google Chrome, Mozilla Firefox, Microsoft Edge, Safari)
- [Git](https://git-scm.com/) installed on your machine
- [Python 3.9+](https://www.python.org/) (optional, required only for local HTTP serving or running data ETL preprocessing scripts)
  - Python packages for data processing: `pandas`, `geopandas` (optional)

## Installing

### 1. Clone the Repository
Clone the repository to your local development machine using Git:
```bash
git clone [suspicious link removed]
cd esd-arp-navigator
```
## Resources

## Version Control Platform
- Git

## License
See the [LICENSE.md](./LICENSE.md) for details

## Disclaimer
This repository is a scientific product and is not official communication of the National Oceanic and Atmospheric Administration, or the United States Department of Commerce. All NOAA GitHub project code is provided on an ‘as is’ basis and the user assumes responsibility for its use. Any claims against the Department of Commerce or Department of Commerce bureaus stemming from the use of this GitHub project will be governed by all applicable Federal law. Any reference to specific commercial products, processes, or services by service mark, trademark, manufacturer, or otherwise, does not constitute or imply their endorsement, recommendation or favoring by the Department of Commerce. The Department of Commerce seal and logo, or the seal and logo of a DOC bureau, shall not be used in any manner to imply endorsement of any commercial product or activity by DOC or the United States Government.
