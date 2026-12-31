<p align="center"><img src="app/ui/src/assets/logo.svg" width="88" alt=""></p>

<h1 align="center">AEC Toolbar</h1>

<p align="center">Edit, publish and roll back your office's own <a href="https://github.com/pyrevitlabs/pyRevit">pyRevit</a> toolbar, without writing code.<br>
A free Windows app for BIM managers, for use with Autodesk® Revit®.</p>

![The Edit screen, with a toolbar laid out as it looks in Revit](docs/images/edit.png)

Open the toolbar you already have, drag buttons where you want them, send it to every PC in the office, and go back to an earlier version if something breaks. You don't need an account.

> **Status: version 1.0.0, not released yet.** It has been tested on copies of real toolbars and in Revit 2026, but not in a working office.

[Highlights](#highlights) · [All features](#features) · [Screenshots](#screenshots) · [Get started](#get-started) · [Set up an office](#set-up-an-office) · [Privacy](#privacy) · [Build it yourself](#build-it-yourself)

## Highlights

### Arrange the toolbar by dragging

The ribbon looks as it does in Revit. Drag buttons into panels, stacks and open pulldowns, change names and icons, and undo until you save. Every save keeps a backup.

### Publish to the office, and go back if something breaks

Send a version to a test group first, then to everyone. Office PCs update by themselves at sign-in. Each version is kept in a revision schedule, and one click rolls back to it.

![The Publish screen, with what changed and the revision schedule](docs/images/publish.png)

### Know what a script changes before staff run it

Read what changed in each script line by line, with risky parts pointed out. Test a Python script in your open model, and pyRevit undoes its changes to the model afterwards.

![A changed script, with added and removed lines and what to look out for](docs/images/review.png)

### Get scripts written by AI, and catch the names it makes up

Use the AI tool you already have, such as Claude, Codex, Cursor or Copilot, or a model on your own PC. It can look things up in pyRevit's guides and in Revit's own API reference on your PC. You choose what it uses, and can add your own links.

AI often invents Revit names that look right. The app checks each draft against the Revit on your PC and lists the ones that don't exist, before the button fails for someone. It can't tell whether a script does the right thing, so still test it.

| Choose what AI can use | Check what it wrote |
| --- | --- |
| ![Switches for each reference AI can use, with a token estimate](docs/images/ai-references.png) | ![A draft with a warning about two Revit names that don't exist](docs/images/ai-check.png) |

## Features

The app shows this same list under **About, All features**.

### Edit your toolbar

- Open a pyRevit toolbar you already have, or start a new one.
- See it laid out as in Revit, in light or dark, and drag buttons, panels and stacks into place.
- Add buttons for Python and C# scripts, Dynamo graphs, web links, files and folders.
- Switch between your toolbars with the tabs above the ribbon.
- Group buttons in pulldowns, or stack two or three on top of each other. Open a pulldown on the ribbon to drag buttons in, out and into order.
- Change names, descriptions and icons. Pick a built-in icon or use your own PNG.
- Make a dark version of an icon in one click.
- Hide a button from staff without deleting it.
- Open a script in Notepad, VS Code or another editor you choose.
- Undo and redo until you save.
- Keep what the app doesn't recognise, such as comments, unknown settings, extra files and names in other languages.

### Stay safe

- Every save first makes a backup you can restore.
- Problems such as missing links, empty panels and icons that are hard to see are pointed out before you publish.
- Anything that deletes or replaces something asks first.
- See when a colleague has the same toolbar open, so you can agree who is editing.
- Try the toolbar in Revit on your own PC before anyone else gets it.

### Publish to the office

- Publish to a shared folder. No server is needed.
- Send a version to a test group first, then to everyone.
- See what changed since the last version, and keep a note with each one.
- Roll back to an earlier version.
- Mark new and updated buttons with a small badge in Revit.
- Delete the files of old versions to save space.

### Look after office PCs

- Make one script that sets up PCs through Intune, Group Policy or by hand.
- PCs update when someone signs in to Windows, and only while Revit is closed.
- See which PCs are up to date, which are waiting and which have a problem.
- Update pyRevit on the test group or the whole office.
- Sort the list, and remove PCs that are gone.

### Check and test scripts

- Read exactly what changed in each script before it goes out, with risky lines pointed out.
- Changed scripts must be marked as read before you can publish.
- Test a Python script in your open model. pyRevit then undoes its changes to the model.
- The history shows how many scripts were read and tested for each version.

### Guide staff with office rules

- Show a message when someone starts a Revit command, such as Import CAD, with a link to your guide.
- Let them carry on, or stop the command.
- Pick a common command, or search the commands Revit lists on your PC.

### Find failing buttons

- See which buttons fail in the office, how often, on how many PCs, and the error.
- Staff, PC and model names are left out.
- Open the button, or ask AI to fix it, straight from the list.

### Follow model health

- Chart warnings, file size, CAD imports, in-place families, unplaced rooms and views not on sheets for every project.
- Models are counted as staff sync or save, so you don't have to open them.
- Find the day a number jumped.
- Sort models by biggest rise or any number, and remove old ones.

### Get help from AI, if you want it

- Write, explain, fix or review scripts with the AI tool and account you already have.
- Works with Claude Desktop, Claude Code, Codex, Cursor, VS Code, OpenCode and GitHub Copilot.
- Or use a model on your own PC with LM Studio, Unsloth Studio or Ollama, or an online one with OpenRouter.
- Give AI pyRevit's guides and Revit's own API reference from your PC, plus links of your own. Switch each one on or off to save tokens.
- See when an AI draft uses Revit names that don't exist.
- AI works on a copy. Your button changes only when you choose to use the draft.
- Turn AI off in Settings, and everything else still works.

### Manage pyRevit on your PC

- See your pyRevit version, hear when a new one is out, and install or update it.
- See which pyRevit each Revit on your PC uses.
- Clear pyRevit's temporary files when buttons are missing or out of date.
- Turn extensions on or off, and choose what can be changed from inside Revit.
- Put a button in Revit that opens this app.

### Know what is stored

- See everything the app keeps, where it is and how big it is.
- Clear older backups, AI drafts, installers and the log.
- Make a support report with names and paths removed.
- Built-in help for every task, with steps for the page you are on and ? buttons beside the parts that need explaining.
- Choose light or dark colours, which the Windows title bar follows, and one of three text sizes.
- The window opens where you left it, at the same size.

## Screenshots

All names and numbers in the pictures on this page are made up.

**Office PCs:** see which PCs are up to date, waiting or have a problem.

![The Office PCs screen, with the status of each PC](docs/images/office-pcs.png)

| Office rules | Model health |
| --- | --- |
| ![The Rules screen, with a message for Import CAD](docs/images/rules.png) | ![The Models screen, with charts for one project](docs/images/models.png) |

## Get started

You need 64-bit Windows 10 or 11 and pyRevit 7.2 or later. Windows 11 already has the WebView2 part the app uses.

There is no download yet. Until the first release, [build it yourself](#build-it-yourself).

1. Unpack the zip and run `AecToolbar.exe`. There is nothing to install.
2. Click **Open a toolbar folder** and choose a folder that ends in `.extension`. Try it on a copy first.
3. Drag a button, then click **Save**. Only what you changed is written.
4. Click **Try in my Revit** to see it on your own PC.

The app is not signed yet, so Windows may warn you the first time you run it.

**To update the app,** close it and unpack the newer zip over the old folder. Your settings and backups stay.

**To remove it,** open **Settings, What this app stores**. It lists every place the app uses and has the steps.

## Set up an office

1. Make a shared folder, such as `\\server\BIM\Toolbar`. Staff need to read it. Only people who publish need to change it.
2. Open your toolbar in the app, go to **Publish** and choose that folder.
3. Let staff write to the `status` folder inside it. It is needed for PC status, button errors and model health. Nothing else needs staff to write.
4. On **Office PCs**, click **Set up office PCs** and run the script on each PC with Intune, Group Policy or by hand.

The set-up script is not signed. To remove the updater from a PC, run the script again with `-Uninstall`. If Button errors is on, turn it off first and let the PC sign in once, or pyRevit keeps noting button runs on that PC.

## Privacy

- There is no tracking. Nothing about you, your office or your models is sent to us.
- PC status, button errors and model counts go to a folder your office owns. Button errors and model health are off until you turn them on. The folder also notes who has the toolbar open in the app, until they close it.
- The app goes online to look for new pyRevit versions and download them, and once a day asks GitHub whether there is a new version of itself. If a web address is set for it in `app/links.json`, it also looks for a list of our products. Send feedback opens a public GitHub page in your browser, and you press Submit there.
- AI help sends your script to the AI tool or model you chose, under your own account. You see your request first, and choose which references go with it. Keys for AI services are locked by Windows to your account on your PC.

## Build it yourself

You need [Node.js](https://nodejs.org) 22 or later and the [.NET 10 SDK](https://dotnet.microsoft.com/download).

```
pwsh app/build.ps1
```

This makes `dist/AEC Toolbar <version>.zip`.

| Folder | What it holds |
| --- | --- |
| `app/ui` | The screens, in React |
| `app/desktop` | The Windows app that shows them |
| `app/core` | Opening, saving, backups and the office folder |
| `app/updater` | The small updater that runs on office PCs |
| `rules` | What the app knows about each pyRevit version |

To run the tests:

```
dotnet test app/core.tests/Core.Tests.csproj
cd app/ui
npm ci
npm test
```

## Who pays for this

AEC Toolbar is made by ZRPlus Studio. It is free and supported by our other products, including AEC Folio. You will see them in three places:

- a card on the home screen
- one suggestion after publishing, which you can turn off for good
- a "More tools" button in your office toolbar, which you can hide

You can also support it with a donation on [Ko-fi](https://ko-fi.com/zrplus_studio). Every feature stays free either way.

There are no pop-ups. The product list contains only text, images and links.

## Help out

Ideas, bug reports and code are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as described in [SECURITY.md](SECURITY.md). See [CHANGELOG.md](CHANGELOG.md) for what changed.

## Licence

[GPL-3.0](LICENSE). You can use, change and share it, and shared versions must stay open source.

The app also uses .NET, WebView2, YamlDotNet, React, Lucide, daisyUI, Tailwind CSS and the Instrument Sans typeface. Their licences are in [licences](licences) and in the app under **About**.

The AEC Folio name and logo (`app/ui/src/assets/aec-folio.svg`) belong to ZRPlus Studio and are not covered by that licence.

Autodesk and Revit are registered trademarks of Autodesk, Inc. This project is independent of Autodesk and of the pyRevit team.
