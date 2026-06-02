# Size-targeting Media Compressor

Automatically uses [FFmpeg](https://ffmpeg.org/) for audio/video or [sharp](https://sharp.pixelplumbing.com/) for images to compress the given media to fit within the required size.

Optionally, if present, [MKVmerge](https://www.matroska.org/downloads/mkvtoolnix.html) can be used in place of FFmpeg for more efficient final packaging of the compressed video file.

## Installation

FFmpeg and optionally MKVmerge must be available to be used from your environment path.

The app can be run with `bun run ./src/index.ts`
