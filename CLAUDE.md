# AEC Toolbar

Named AEC Folio Ribbon until 30 December 2026; the brief keeps the old name.

Free GPL-3.0 Windows app for offices to edit, publish and roll back their own pyRevit toolbars.

The planning notes are only on the owner's PC and are kept out of this public repo by `.gitignore`. Do not commit them or quote them here. If they are present:

- Read `docs/BRIEF.md` first: it is the owner's brief and sets the order of work.
- `docs/RESEARCH.md` has checked pyRevit facts, what was and was not tested, and proposed changes. Proposed changes are not agreed until the owner says so.
- `docs/TODO.md` lists what is left before and after the release. Tick things off as they are done.
- `docs/IDEAS.md` ranks feature ideas. The version 1 list is agreed; the rest is not.

## Standing rules

- The repo is public: https://github.com/zrplus-studio/aec-toolbar. Ask the owner before each push and before publishing a release. Ask before installing software on the PC.
- Do not copy code from jmcouffin/extension-builder (no licence).
- Keep pyRevit-specific rules in `rules/`, one file per pyRevit version. Nothing else may hard-code them.
- Never lose what the app does not recognise in a toolbar: comments, unknown keys, extra files.
- Only test on a copy of a real toolbar. For Revit tests, put it outside any Git folder.
- Add user-visible changes to `CHANGELOG.md`, which the app displays. Its first version must match `app/ui/package.json`.
- Ask before anything destructive, with the safe choice first. AI features work on a copy and stay optional.
- No tracking and no pop-ups. Product lists are text, images and links only, never code.

## Parts

- `app/ui`: the screens (React). They only talk to Windows through `src/bridge.ts`.
- `app/desktop`: the window (WinForms and WebView2). `Api.cs` lists everything the screens may ask for.
- `app/core`: opening, saving, backups and the office folder.
- `app/desktop/Assistants.cs`: the AI tools the app can open, and how each one starts.
- `app/core/ModelService.cs`: LM Studio, OpenRouter and other services the app asks directly. `app/desktop/Services.cs` keeps the address, model and key.
- `app/core/ScriptGuides.cs`: passes pyRevit's own AI guides on. What AI tools are told about pyRevit is under `guides` in `rules/`.
- `app/updater`: runs on office PCs at sign-in. It uses .NET Framework 4.8 because Windows includes it.
- `app/core/RevitApi.cs` reads the names in Revit's own files, and `app/core/ApiCheck.cs` looks for names in a draft that are not there. After changing either, run `dotnet run --project app/tool -- names <Revit folder> <folder of working scripts>`: nearly everything it lists is a false alarm.
- `app/desktop/References.cs`: what each AI tool may look things up in. The web pages are in `rules/`.
- `app/core/OfficeRules.cs`: writes each office rule as a pyRevit hook script. Changing that script text makes saved rules look hand-written, so read its comment first.
- `app/core/ModelHealth.cs`: the script that counts things in a model after a sync or save. The same warning about changing its text applies. `app/updater/Models.cs` passes the counts on.
- `app/updater/Errors.cs`: takes names and paths out of button errors before they leave a staff PC.
- `app/desktop/Stored.cs`: lists every place the app and updater keep files. Add a new place there and in `app/ui/src/places.ts`, or a test fails.
- `app/core/setup.ps1`: the template for the set-up script.
- `licences/` and `app/ui/src/licences.ts`: the open source work the app ships. Update both when adding or updating a package.
- `README.md`: the app shows its Features section under About, so keep those points as plain text and update them with each feature.
- `app/links.json`: web addresses. An empty one turns its feature off.

## Commands

- Screens, in `app/ui`: `npm ci`, `npm test`, `npm run build`. They need the app around them, so `npm run dev` only shows a notice.
- Core and updater: `dotnet test app/core.tests/Core.Tests.csproj`. The updater tests are skipped while Revit is open.
- Run the app: build the screens, then `dotnet run --project app/desktop`. Set `AEC_TOOLBAR_DATA` to a scratch folder so tests don't touch real settings.
- Release package: `pwsh app/build.ps1`.
- Try saving on a copy in `test-toolbars/` (never committed): `dotnet run --project app/tool -- show <toolbar>`.
- One copy of the app runs per `AEC_TOOLBAR_DATA` folder, so tests can run several with different folders and debugging ports.
- To drive the real window, set `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`.

## Status

Version 1.0.0 is built but not released. It is tested on copies of toolbars, and rules, button errors and model health were also tried in Revit 2026. It has not been used in a working office or on a real network share.
