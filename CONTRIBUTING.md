# Contributing to Form Rebase

Use synthetic rows in reports and tests. Include the three snapshots, a deterministic ID function, expected outcome and actual outcome. Remove production identifiers, private payloads, access tokens and logs.

## Local checks

With Node.js 24, run `npm ci` and `npm run check`. The latter builds all entry points, typechecks sources and examples, runs the test suite, builds the demo, packs a tarball, and checks runtime and type imports in an offline consumer. The GitHub Actions matrix repeats the checks with React 18 and 19.

Use `npm run demo` for the interactive example on localhost. Re-run it when sources change. A standalone HTML build is available through `npm run demo:build`.

Keep the core free of DOM or framework imports. Add a failing regression test for a new merge case before changing behavior. Include examples for both a clean and an unresolved result. Keep generated output and credentials out of Git.

## Releases

A maintainer verifies the package name and account, checks the CI matrix, runs `npm audit`, reviews `npm pack --dry-run` and tests the exact archive before publishing. Verify the registry integrity and install it in a clean project before updating the install instructions. The CI workflow only tests code.
