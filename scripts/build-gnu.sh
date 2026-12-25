#!/usr/bin/env bash
# Requires Rust's x86_64-pc-windows-gnu target, MinGW-w64 and NSIS 3.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"
target=x86_64-pc-windows-gnu
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/target}"
export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_RUSTFLAGS="-C target-feature=+crt-static"
export CARGO_PROFILE_RELEASE_LTO=off CARGO_PROFILE_RELEASE_CODEGEN_UNITS=10
release="$CARGO_TARGET_DIR/$target/release"
args=(--release --locked --target "$target" --features tauri/custom-protocol)
(cd src-tauri && cargo build "${args[@]}" --bin veyl)
mkdir -p installer-app/src-tauri/payload dist
cp "$release/veyl.exe" installer-app/src-tauri/payload/veyl.exe
(cd installer-app/src-tauri && cargo build "${args[@]}" --bin veyl-setup)
makensis -DDIST="$root/dist" -DRELEASE="$release" scripts/package-gnu.nsi
