# VEYL 5.0.3 for Windows x64

Unsigned preview based on 5.0.1. Both executables report version 5.0.3. The installer contains the exact app binary.

- Setup SHA-256 a540259cbce0f9edcc06507bdf55e4eb29a4bd2ae63e7838fd65464be6ed3768
- App SHA-256 2f454c65c824bd7d8852cf9ba48f66a20d722cc2241eb3064244494b6502deac

## Changes

Removed the voice assistant, wake word, microphone calibration, speech command routing and spoken replies. The app ignores previous voice preferences. No Gemini API integration was added. The VEYL Pilot panel retains routines and workspaces. Alt+K opens typed commands. Alt+M controls the Windows microphone mute state.

## Verification

- All 17 Rust core tests passed.
- tests/pilot_contract.cjs passed with both fresh settings and a simulated upgrade from a profile with voice enabled. The checks cover the absence of microphone capture and voice listeners, stale voice events, typed app dispatch, routines and microphone mute.
- tests/setup_contract.cjs passed for all three legacy storage scenarios.
- Both UI suites used Playwright with a simulated native bridge. No live installation, physical device control or in-place migration was performed.
- Compared the embedded app bytes with the release EXE and checked the app binary for obsolete assistant commands.

For a normal upgrade, leave Start fresh unchecked to keep existing data.
