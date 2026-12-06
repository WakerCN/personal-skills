# Third-party resources

This source package does not vendor the renderer bundle, font binaries, private images or node_modules.
`package-lock.json` pins the dependency graph. `npm run build` creates local artifacts from those packages.

- Excalidraw 0.18.0: MIT, https://github.com/excalidraw/excalidraw/blob/v0.18.0/LICENSE
- Noto Sans SC via @fontsource/noto-sans-sc 5.2.5: SIL Open Font License 1.1; full license in the installed font package.
- React / React DOM 18.3.1: MIT.
- esbuild 0.25.0: MIT.
- puppeteer-core 23.0.0 and sharp 0.33.5: Apache-2.0, with their own transitive notices.

Respect all installed dependency licenses if redistributing built artifacts. esbuild retains legal comments;
the build also copies dependency license/notice files into the generated local renderer.
Personal/shared image libraries remain separate and require their own source and usage permission metadata.
