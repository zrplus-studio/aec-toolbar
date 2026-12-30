# Contributing

Bug reports, ideas and code are welcome.

## Before you write code

Open an issue first for anything bigger than a small fix, so we can agree the approach.

## Set up

You need Git, Node.js 22 or later and the .NET 10 SDK.

```
cd app/ui
npm ci
npm test
npm run build
cd ../..
dotnet run --project app/desktop
```

## Rules for code

- **Lose nothing.** The app must keep comments, settings and files it does not recognise. Add a test for any change that touches saving.
- **pyRevit rules live in `rules/`.** Do not hard-code pyRevit names or limits anywhere else.
- **No tracking, no pop-ups, no remote code.** Product lists are text, images and links.
- **Works without Claude.** Only AI help may depend on it.
- **Only use code you may share.** It must be compatible with GPL-3.0. Do not copy from jmcouffin/extension-builder, which has no licence.
- **List what you add.** A new package that ships with the app needs its licence text in `licences/` and a line in `app/ui/src/licences.ts`. A test checks this. After updating .NET or WebView2, copy their new notices too.
- **No real office data.** Remove project names, paths and scripts from samples and screenshots.

## Pull requests

Keep each one to a single change, include tests, and check that `npm test` and `npm run build` pass. By contributing you agree to license your work under GPL-3.0.
