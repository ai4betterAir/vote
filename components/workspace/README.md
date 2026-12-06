# SEEDLIN

SEEDLIN is an original, local-first workspace for collecting notes and turning ideas into organized pages.

This repository was started as a clean-room implementation. It does not contain source code, visual assets, documentation, or branding copied from AppFlowy or any other workspace product. Similarities are limited to general productivity-software concepts such as pages, search, and local persistence.

The complete implementation-neutral capability plan is in [PRODUCT_BLUEPRINT.md](PRODUCT_BLUEPRINT.md).

## Run locally

No build step or package installation is required.

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080>.

## Current features

- Create, rename, and delete pages
- Search page titles and content
- Automatic local saving in the browser
- Pin frequently used pages
- Light and dark themes
- Import and export the workspace as JSON
- Responsive layout for smaller screens

## Data and privacy

Workspace data stays in the browser's `localStorage`. Export regularly if the content matters. Clearing browser storage will remove data that has not been exported.

## Clean-room contribution policy

Contributors must submit original work or material they have the right to license. Do not paste source code, UI assets, documentation, or proprietary prompts from another product. General feature ideas may be implemented independently with SEEDLIN's own structure, wording, and design.

## License

MIT. See [LICENSE](LICENSE).
