# Design

Schema Stage renders structured data and actions without introducing a product-specific interface or requiring a component library. Use [Carbon](https://carbondesignsystem.com/) as the primary reference for data-focused layouts, semantic color roles and [spacing](https://carbondesignsystem.com/elements/spacing/overview/). Keep the existing Schema Stage identity instead of reproducing IBM branding.

## Foundations

- Use the scoped `--stage-*` tokens in [the React stylesheet](packages/react/style.css) for the renderer and its demo and viewer shells.
- Keep page, surface, text, secondary text, decorative border, control border, action and status colors distinct. Use their light and dark variants together.
- Use the spacing ramp of 2, 4, 8, 12, 16, 24, 32 and 40 CSS pixels at the default text size. Use smaller spacing within related controls and larger spacing between sections.
- Use system sans-serif for content and controls, the existing serif face for page titles and monospace for event payloads. Reserve tabular numerals for comparable data.
- Keep control targets at least 44 CSS pixels high at the default text size. Use visible focus and preserve native interaction.

## Layout and interaction

- Align page headers, cards and related content. Preserve the document's content hierarchy and actions instead of inventing new structure or copy in the renderer.
- Use the accent color for primary actions, outlined controls for table actions, and text plus color for statuses. Separate active selection from action styling.
- Adapt to the renderer's container width rather than assuming a viewport. At narrow widths, keep metric labels and values readable, stack independent content and preserve access to every table or grid item.
- The demo and viewer consume the renderer's palette and spacing tokens. Host-specific headers, file controls and event feedback remain the host's responsibility.

[Apple HIG](https://developer.apple.com/design/human-interface-guidelines/layout) emphasizes adaptable hierarchy, [Material 3](https://m3.material.io/) adaptive layouts, [Fluent 2](https://fluent2.microsoft.design/layout) proximity, [Atlassian](https://atlassian.design/foundations/spacing/) spacing, [Ant Design](https://ant.design/docs/spec/layout/) structured application layouts and [Astryx](https://astryx.atmeta.com/) semantic tokens and accessible component states. Use these as secondary references for shared principles, not visual styles to mix into Carbon.

## Review

Inspect the real demo and viewer in desktop, tablet and mobile sizes, in both color schemes, with real documents and keyboard interaction. Check visible labels, focus, overflow, disabled and selected states, and event behavior. Do not replace implementation checks with screenshot or token-presence assertions.
