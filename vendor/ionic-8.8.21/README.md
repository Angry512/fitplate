# Ionic Framework 8.8.21 (vendored)

Unmodified runtime files from the npm package `@ionic/core@8.8.21` (MIT license, see LICENSE), so the app loads no code from a third-party CDN.

- Tarball: https://registry.npmjs.org/@ionic/core/-/core-8.8.21.tgz
- npm integrity (sha512): 1biiXPNSbnp+HiRbD/R1rmOBop5mcbgIq2ooARLfu5B+Saygr4m/ecRMuVnBHZ2yLZzuOWTw3crh/CL8/+lQoA==
- Copied: `dist/ionic/*.js`, `css/ionic.bundle.css`, `css/palettes/dark.always.css`, `LICENSE`.
- Left out: `dist/ionic/svg/` (ionicons images, used only by `<ion-icon name>`, which FitPlate does not use), source maps, typings.

To upgrade: download the new tarball with `npm pack @ionic/core@X`, check its integrity against `npm view @ionic/core@X dist.integrity`, copy the same files into `vendor/ionic-X/`, and update the paths in index.html and sw.js.
