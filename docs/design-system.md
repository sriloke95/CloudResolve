# CloudResolve interface reference

The React components and [stylesheet](../client/src/style.css) are the source of truth. These measurements can be used to build matching frames in Figma.

## Frames

| Frame | Layout |
| --- | --- |
| Desktop 1440 × 1000 | 236 px navy rail, 65 px workspace bar, fluid canvas with 3% horizontal padding |
| Laptop 1280 × 800 | Same rail. Form fields and dashboard panels share the available width. |
| Tablet 768 × 1024 | Collapsible navigation, two-column counts and single-column work queue |
| Phone 390 × 844 | Compact header, stacked records, wrapped actions and inline filters |
| Compact 320 × 730 | Single-column filters and chart legend, smaller page gutters |

Use a 4 px spacing scale. Most panels use 20–24 px spacing with 12 px corners. Buttons use 8 px corners. The content width stops growing at 1520 px. Below 1051 px, table headers remain available to assistive technology while rows wrap into records. At 850 px and below, the sidebar becomes a menu.

## Variables

| Name | Value | Use |
| --- | --- | --- |
| Navigation | #101C2E | Sidebar and login illustration |
| Canvas | #F5F8FA | Workspace |
| Surface | #FFFFFF | Forms, tables and charts |
| Ink | #172B3A | Titles and primary data |
| Secondary | #526477 | Metadata, labels and descriptions |
| Action | #08786C | Buttons and links |
| Divider | #DEE6EB | Panel boundaries |
| Focus | #2884CF | Keyboard outline |

Use Inter Variable. Page headings use 28 px, section headings 17 px, body text 14 px, controls 13–14 px and supporting labels 12 px. The self-contained [network illustration](../client/src/Network.jsx) and Lucide icons require no remote assets.

## Component states and behavior

- The first dashboard queue answers a different question for each role. Reporters review resolved reports. Resolvers see active assignments by deadline. Administrators see unassigned or overdue work. View queue opens the full filtered set.
- The breakdown can switch between status and severity. Each legend item links to the corresponding list with its count visible. Labels accompany color throughout.
- The incident form explains resolution targets and shows the default route. In detail view, an expandable timeline sits beside the report and discussion. The original report groups its creation fields. Admin audit search retains individual field events.
- Use visible focus for links, buttons and controls, including the skip link. Escape closes mobile navigation. A native confirmation dialog guards archiving. Loading indicators respect reduced motion. Empty queues explain what is missing. Failed reads expose a retry action.
