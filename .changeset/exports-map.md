---
'datocms-listen': minor
---

Load the ES module build in Node.js

An `import` of `datocms-listen` in Node.js now loads the ES module build, with no
change to your code. If you import a file inside the package, write its full
path with the extension, such as `datocms-listen/dist/cjs/index.js`.

The package now contains ES2017 code, in place of ES5.
