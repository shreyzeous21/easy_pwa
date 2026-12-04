# Publishing

Everything is set up to publish a clean package. The name **`easy-pwa-setup`**
was checked and is available on npm at the time of writing.

## 1. Before the first publish

Fill in the repository details (optional, but recommended — npm uses them for
the package page and provenance):

```bash
npm pkg set author="Your Name <you@example.com>"
npm pkg set homepage="https://github.com/YOUR_NAME/easy-pwa-setup#readme"
npm pkg set repository.type=git
npm pkg set repository.url="git+https://github.com/YOUR_NAME/easy-pwa-setup.git"
npm pkg set bugs.url="https://github.com/YOUR_NAME/easy-pwa-setup/issues"
```

If you use a different GitHub handle in `CHANGELOG.md`, replace `OWNER` there
too.

## 2. Verify the package

```bash
npm install
npm test                 # builds dist/ and runs the test suite
npm publish --dry-run    # shows exactly what would be uploaded
```

`npm publish --dry-run` runs `prepublishOnly` (tests) and `prepack` (build), so
it is the same pipeline as a real publish.

You can also inspect the tarball:

```bash
npm pack
tar -tzf easy-pwa-setup-1.0.0.tgz
```

The tarball contains only `dist/`, `assets/`, `README.md`, `CHANGELOG.md`,
`LICENSE`, and `package.json`.

## 3. Publish

```bash
npm login
npm publish
```

`publishConfig.access` is already `public`, so no extra flag is needed.

Then verify:

```bash
npm view easy-pwa-setup
npx easy-pwa-setup@latest init --help
```

## 4. Later releases

Use the built-in version bump and changelog flow:

```bash
npm version patch   # or minor / major
```

Update `CHANGELOG.md`, commit, then publish:

```bash
npm publish
git push --follow-tags
```

## GitHub Actions

`.github/workflows/ci.yml` runs the test suite on every push and pull request.

`.github/workflows/publish.yml` publishes when you create a GitHub release.
To enable it:

1. Create an npm **Automation** token at
   <https://www.npmjs.com/settings/~/tokens>.
2. Add it as the repository secret `NPM_TOKEN`.
3. Publish the first version manually (above), then create a GitHub release for
   the next version to publish from CI.

For even better supply-chain guarantees, configure
[trusted publishing](https://docs.npmjs.com/trusted-publishers) on npmjs.com
for this repository and switch the workflow to plain `npm publish` with
`id-token: write` — no `NPM_TOKEN` secret needed.

## If the name is taken

Publish under a scope you own instead:

```bash
npm pkg set name="@your-scope/easy-pwa-setup"
npm publish --access public
```

Remember to update the commands in `README.md` and `src/cli.ts` if the bin name
changes.
