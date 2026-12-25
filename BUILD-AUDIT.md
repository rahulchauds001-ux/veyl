# VEYL 5.0.3 for Windows x64

Unsigned Windows release based on 5.0.1. Both executables report version 5.0.3. The installer contains the exact app binary.

- Setup SHA-256 6bf1024c4d0b0d278406e1da11f2b77f979495306d20670b0b5b3ef29bfd1c12
- App SHA-256 fd3b780b796ca3e3433a81ff093ac2ba3e4c8b86aed301159e1b2eabc2e9c4e3

## Changes

Removed the voice assistant, wake word, microphone calibration, speech command routing and spoken replies. The app ignores previous voice preferences. No Gemini API integration was added. The VEYL Pilot panel retains routines and workspaces. Alt+K opens typed commands. Alt+M controls the Windows microphone mute state.

The updater now reads the version from Cargo package metadata.

## Verification

- Tested the Rust version comparison against 5.0.1, 5.0.3 and 8.0.0. The installer contains the updated 5.0.3 user agent.

- All 17 Rust core tests passed.
- tests/pilot_contract.cjs passed with both fresh settings and a simulated upgrade from a profile with voice enabled. The checks cover the absence of microphone capture and voice listeners, stale voice events, typed app dispatch, routines and microphone mute.
- tests/setup_contract.cjs passed for all three legacy storage scenarios.
- Both UI suites used Playwright with a simulated native bridge. No live installation, physical device control or in-place migration was performed.
- Compared the embedded app bytes with the release EXE and checked the app binary for obsolete assistant commands.

For a normal upgrade, leave Start fresh unchecked to keep existing data.
