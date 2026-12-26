set shell := ["bash", "-euo", "pipefail", "-c"]

export PATH := home_directory() / ".local/bin" + ":" + env("PATH")

# The Pebble tool names the app after this folder
pbw := "build" / file_name(justfile_directory()) + ".pbw"

# List the recipes
default:
    @just --list

# Install the tools this repo needs: Node, uv, and the Pebble SDK
pre-install:
    brew install node uv
    uv tool install --python 3.13 pebble-tool
    pebble sdk install latest

# Install the dependencies
install:
    npm ci

# Build, install, and open the app on an emulator: emery (Pebble Time 2) or gabbro (Pebble Time Round 2)
dev watch="emery": build
    pebble install --emulator {{ watch }} {{ pbw }}

# Follow that emulator's log
logs watch="emery":
    pebble logs --emulator {{ watch }}

# Save that emulator's screen as build/<watch>.png
screen watch="emery":
    pebble screenshot --emulator {{ watch }} --no-open build/{{ watch }}.png

# Stop the emulators. If an install fails or hangs, do this and try again
stop:
    pebble kill

# Rules, link, and phone tests: seconds, no Pebble SDK
test:
    npm test

# Unused files and exports
lint:
    npm run knip

# Rewrite src/embeddedjs/min (commit it) and build the app for both watches
build:
    npm run build

# Everything CI runs
check: lint test build
    pebble doctor
    uv run --no-project python scripts/check_pbw.py {{ pbw }}
