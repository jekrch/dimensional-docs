# panelsync

panelsync copies comic panel photos from a phone folder into the gallery and keeps their metadata in step.

## Installation

You need Python 3.11 or later. Run `pip install panelsync`. On macOS you also need `brew install libheif` because phone photos are often HEIC.

## Usage

Run `panelsync watch ~/Phone/DCIM --gallery ./public/data`. It watches the folder and, for every new photo, converts HEIC to JPEG at quality 88, resizes so the long edge is at most 2400 px, computes a perceptual hash, and appends an entry to gallery.json. If a photo's hash is within 6 bits of an existing panel it asks before adding it, since it's probably a duplicate.

Use `--dry-run` to see what it would do. Use `--once` to process the folder once and exit instead of watching.

## Configuration

Settings live in panelsync.toml next to gallery.json. `quality` (default 88), `max_edge` (default 2400), `dupe_bits` (default 6) and `exclude` (a list of glob patterns, default empty). Command-line flags override the file.

## Troubleshooting

If HEIC files are skipped with "no decoder", libheif isn't installed or Pillow was built without it; reinstall Pillow after installing libheif. If gallery.json gets a duplicate id, two photos had the same timestamp to the second; panelsync appends -2 but older versions before 0.4 didn't, so run `panelsync fix-ids` once.
