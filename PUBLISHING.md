# Publishing

Everything is set up to publish a clean package. The name **`easy-pwa-setup`**
was checked and is available on npm at the time of writing.

## 1. Before the first publish

The `repository`, `homepage`, and `bugs` fields point at
`https://github.com/shreyzeous21/easy_pwa`. If you publish from a fork or move
the repo, update them so npm and provenance links stay correct:

```bash
npm pkg set repository.type=git
npm pkg set repository.url="git+https://github.com/YOUR_NAME/YOUR_REPO.git"
npm pkg set homepage="https://github.com/YOUR_NAME/YOUR_REPO#readme"
npm pkg set bugs.url="https://github.com/YOUR_NAME/YOUR_REPO/issues"
```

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

The tarball contains `dist/`, `src/`, `assets/`, `README.md`, `CHANGELOG.md`,
`LICENSE`, and `package.json`. Shipping `src/` keeps the source maps usable.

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
It uses `NPM_TOKEN` and requests `--provenance`, which requires a **public**
repository, a matching `repository` field, and `id-token: write` (all set).
To enable it:

1. Create an npm **Automation** token at
   <https://www.npmjs.com/settings/~/tokens>.
2. Add it as the repository secret `NPM_TOKEN`.
3. Publish the first version manually (above), then create a GitHub release for
   the next version to publish from CI.

If the repository is private, remove `--provenance` from the publish step;
provenance only works for public source repositories. For even better
supply-chain guarantees, configure
[trusted publishing](https://docs.npmjs.com/trusted-publishers) on npmjs.com
for this repository and drop the `NODE_AUTH_TOKEN` env — the `id-token: write`
permission is already in place.

## If the name is taken

Publish under a scope you own instead:

```bash
npm pkg set name="@your-scope/easy-pwa-setup"
npm publish --access public
```

Remember to update the commands in `README.md` and `src/cli.ts` if the bin name
changes.
