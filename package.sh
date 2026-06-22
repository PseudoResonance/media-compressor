#!/usr/bin/env sh

CMD='pnpm run pkg -d --no-bytecode --public'
BASE_PATH='./build/dist/media-transcoder'

pnpm run compile

BUILD_PKG_TARGET=node24-linux-x64 ${CMD} --output ${BASE_PATH}-linux-x64
# BUILD_PKG_TARGET=node24-linux-arm64 ${CMD} --output ${BASE_PATH}-linux-arm64

# BUILD_PKG_TARGET=node24-alpine-x64 ${CMD} --output ${BASE_PATH}-linuxmusl-x64
# BUILD_PKG_TARGET=node24-alpine-arm64 ${CMD} --output ${BASE_PATH}-linuxmusl-arm64

# BUILD_PKG_TARGET=node24-win-x64 ${CMD} --output ${BASE_PATH}-win-x64
# BUILD_PKG_TARGET=node24-win-arm64 ${CMD} --output ${BASE_PATH}-win-arm64

# BUILD_PKG_TARGET=node24-macos-x64 ${CMD} --output ${BASE_PATH}-macos-x64
# BUILD_PKG_TARGET=node24-macos-arm64 ${CMD} --output ${BASE_PATH}-macos-arm64
