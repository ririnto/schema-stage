# Spatial point plot

This private prototype mounts in a trusted Schema Stage slot. The host supplies a validated Stage document, a slot ID, a declared event ID, axis labels, and observations with stable IDs and finite X/Y/Z coordinates. The host registers the mount function under the matching document and slot IDs. The plot returns the core `point` event shape through the host's callback.

The host can pass a locale and message overrides. The supplied catalogs support English and Korean.

The plot owns its camera, zoom, accessible data table, and selection feedback. The host maps its data into coordinates and decides what a selected ID means. It also owns authorization, actions, and persistence. This prototype accepts up to 512 points and leaves the document schema and the native renderer’s dependencies alone.

The catalog loads Three.js on demand for this specimen. A single instanced mesh draws the points. The plot renders on changes to the camera, viewport, or selection. If WebGL is unavailable, the table remains operable. Leaving the specimen removes listeners and releases the renderer, geometry, material, and context.

[The 2D comparison](https://github.com/ririnto/schema-stage/issues/136) tracks initial load, interaction latency and memory for a matched Canvas, SVG and orthographic Three.js workload. A software-rendered Chromium screen found a large WebGL readback cost. Hardware-backed input-to-paint measurements are still needed.
