# Contributing

Thanks for helping. Issues and pull requests are welcome.

## Before you open a pull request

1. `npm install`, then `npm run check` (typecheck, Biome, Vitest) must pass.
2. Test the change in the app (`npm run dev`). For destructive actions, use a throwaway sandbox,
   never one that holds real work.
3. User-visible text goes into both `src/shared/i18n/de.ts` and `en.ts`; never hard-code it in a component.
4. Add a line to `CHANGELOG.md` under an "Unreleased" heading.

## Rules for code that calls sbx

- Call sbx only through `SbxService` (`src/main/sbx.ts`) or `PtyManager` (`src/main/pty.ts`), always
  with an argument array via `execFile` / node-pty. Never build a command string or use a shell.
- Validate every value that becomes an argument in `src/main/validate.ts`, and add tests for it.
- Read `sbx <command> --help` for the installed version before using a flag; do not guess flags.
- Keep `contextIsolation` on and Node integration off; expose new functions through the preload API only.
- The app must never run `sbx logout` or overwrite an existing global network policy.

## Style

Biome formats and lints the code (`npm run format`). Comments explain why, not what.

By contributing you agree that your contribution is licensed under the MIT license of this project.

## Releases and code signing

1. Set `version` in `package.json`, move the "Unreleased" entries in `CHANGELOG.md` under that version.
2. Push a tag `v<version>`. The *Release* workflow checks that the tag matches, builds the Windows
   executables, the macOS dmg/zip (Apple silicon) and the Linux debs (x64, arm64) on GitHub's runners,
   writes `SHA256SUMS.txt` and creates a **draft** release; publish it by hand after a last look.
3. Signing: add the repository secrets `WIN_CSC_LINK` (base64 of a `.pfx` code-signing certificate)
   and `WIN_CSC_KEY_PASSWORD`. electron-builder then signs the app, the installer and the uninstaller
   with a timestamp. Without them the files are unsigned and Windows SmartScreen warns on first
   start. Certificates kept in a cloud HSM (for example Azure Trusted Signing) need electron-builder's
   `win.azureSignOptions` instead; see its documentation. macOS builds are signed ad hoc
   (`mac.identity: "-"`); signing with a Developer ID and notarizing needs an Apple Developer account
   and `mac.identity`, `hardenedRuntime` and notarize settings in electron-builder.

The app looks for new releases of itself at the GitHub repository named in `package.json`
(`repository`). Forks should point that field at their own repository.
