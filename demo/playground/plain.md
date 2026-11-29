# Thumbnailer

Thumbnailer is a small service that makes thumbnails of uploaded images. It watches a bucket, resizes each new image to three sizes, and writes the results to a second bucket. It's written in Go and runs as a single container.

## Configuration

Thumbnailer reads its configuration from environment variables. `SOURCE_BUCKET` and `TARGET_BUCKET` name the buckets. `SIZES` is a comma-separated list of widths in pixels, 128,512,1024 by default. `QUALITY` sets the JPEG quality from 1 to 100 and defaults to 82, which we found to be the point where file sizes stop dropping much faster than quality. `WORKERS` sets how many images are processed at once; the default is the number of CPUs. Images wider than 12,000 pixels are skipped and logged, because decoding them can use more than a gigabyte of memory.

## Running it locally

You need Docker. Run `make dev`, which starts Thumbnailer with a local S3-compatible store and two empty buckets. Drop an image into `./data/source` and the thumbnails appear in `./data/target` within a second or two. Logs go to standard output. If nothing happens, check that the store is up with `docker compose ps`; the most common cause is port 9000 already being in use by something else on your machine.

## How failures are handled

If an image can't be decoded, Thumbnailer writes a line to the log with the key and the error, and moves on. It doesn't retry, since a file that fails to decode once will fail every time. If writing to the target bucket fails, it retries three times with a one-second pause, then gives up and logs the key. A crashed container restarts and picks up where it left off, because it tracks progress by listing the target bucket rather than keeping state of its own.
