# Minecraft AI Studio v0.1.0-rc1
Experimental first Windows release candidate. Not a stable production release.

## Included
- Three.js scene workspace and timeline interface.
- Mine-imator model parsing and asset browsing.
- Story compilation and Blender import scripts.
- Original Lecx blend asset and Blender addon source.
- Windows NSIS and MSI packaging.

## Known limitations
- End-to-end story export and original Lecx integration are not validated.
- Skin replacement and Mine-imator object-part controls are not yet wired end-to-end.
- Blender 2.83 compatibility is not verified; use a compatible Blender installation for testing.
- No performance validation on 4 GB RAM or Intel HD 4000.
- AI endpoint and model require user configuration; API key handling is Windows-only.
- No bundled Mine-imator asset library is promised.
- Installers are unsigned; Windows may show a security warning.
- Back up projects before testing.

## Acceptance before publication
- Successful Windows build with both installer artifacts.
- Launch and viewport smoke test.
- Asset import, timeline playback, story export and Blender round-trip.
- Lecx skin and Mine-imator part-control tests.
- Verify installed version, upgrade/uninstall and project preservation.
