export type Page = "home" | "editor" | "rules" | "publish" | "office" | "models" | "log";
export interface HelpTopic {
  id: string;
  title: string;
  /** Other words people search for. */
  find?: string;
  /** What to do, in order. */
  steps?: readonly string[];
  /** What a label on screen means. */
  terms?: readonly (readonly [string, string])[];
  /** Exceptions and details, shown under the steps. */
  notes?: readonly string[];
  /** Where the job is done, so Help can open it. */
  at?: Page | "settings" | "stored";
  related?: readonly string[];
}
export interface HelpGroup {
  title: string;
  topics: readonly HelpTopic[];
}

export const groups = [
  { title: "Edit your toolbar", topics: [
    { id: "start", title: "Getting started", find: "begin first new open create", at: "home", related: ["move", "try", "publish"],
      steps: ["On Home, open your pyRevit toolbar folder. Its name ends in .extension.", "Go to Edit and drag buttons where you want them.", "Click Save to update your own copy.", "Go to Publish to send it to the office."],
      notes: ["Nothing changes when you open a toolbar.", "No toolbar yet? Click New toolbar on Home.", "Have more than one? Each toolbar you have opened is a tab above the ribbon in Edit. Click one to switch. To take one off, remove it from Recent on Home."] },
    { id: "move", title: "Move and edit buttons", find: "rename drag icon description delete undo redo", at: "editor", related: ["stack", "add", "backups"],
      steps: ["Drag a button to move it. A red line shows where it will land.", "Click a button to change its name, icon or description.", "Click Save when you are happy."],
      notes: ["Press Enter in the name to start a second line.", "To move without dragging, click a button and use Left and Right.", "Undo is at the top. Saving clears it, so use Backups after that."] },
    { id: "add", title: "Add a button", find: "new python c# dynamo script link url file folder", at: "editor", related: ["ai", "test", "pulldown"],
      steps: ["Under Add to the ribbon, click the kind of button you want.", "Give it a name, icon and description.", "Choose what it opens."],
      terms: [["Python and C# scripts", "Run inside Revit. New ones start with a placeholder until you write one or choose a file."], ["Dynamo graphs", "Use a .dyn file you already have."], ["Web links", "Open in the browser."], ["Files and folders", "Open in their usual Windows app. Use a network path so it works on every PC."]] },
    { id: "editor", title: "Edit a script in your own editor", find: "notepad vs code notepad++ sublime cursor program open with code", at: "settings", related: ["add", "test", "review"],
      steps: ["In Settings, choose a program under Open scripts in. If yours is not listed, click Choose another and find its .exe file.", "On Edit, select a Python or C# button that is saved.", "Click Edit in, followed by your editor's name. Save the script in that program."],
      notes: ["Notepad is used until you choose another.", "Changes to the script count at once. You don't need to save the toolbar as well.", "Backups are made when you save the toolbar here, not when you save in the other program.", "Programs that would run the script, such as python.exe, can't be chosen."] },
    { id: "stack", title: "Stack buttons", find: "small group three rows", at: "editor", related: ["pulldown", "move"],
      steps: ["Drag one button onto the middle of another. Drop on the top half to go above it, or the bottom half to go below.", "Add a third button by dropping it onto the stack."],
      notes: ["Three is the most Revit allows.", "To take one out, drag it away, or select it and click Take out of stack."] },
    { id: "pulldown", title: "Use a pulldown", find: "menu dropdown list group", at: "editor", related: ["stack", "add"],
      steps: ["Click Pulldown under Add to the ribbon.", "Its menu opens on the ribbon. Drag buttons into it, and drag them up or down to change the order.", "To take a button out, drag it from the menu back to a panel."],
      notes: ["Click a pulldown to open its menu, and click anywhere else to close it.", "To add to a closed pulldown, hold the button over it for a moment. The menu opens so you can choose the place.", "Staff see the buttons as a list when they click the pulldown."] },
    { id: "hidden", title: "Why a button is hidden", find: "missing show disappeared", at: "editor", related: ["pyrevit"],
      steps: ["Look under Hidden in Revit on Edit.", "Drag the button onto the ribbon, or click Show."],
      notes: ["pyRevit 7.2 only shows buttons listed in the panel's layout. Older versions showed the rest too.", "Hidden buttons are still in your folder. Nothing is lost."] },
    { id: "dark", title: "Check icons in dark Revit", find: "dark mode theme icon", at: "editor", related: ["look"],
      steps: ["Turn on Show in dark Revit above the ribbon.", "Select a button that is hard to see and click Make a dark version."] },
    { id: "backups", title: "Go back to an earlier save", find: "restore undo revert recover", at: "editor", related: ["rollback", "stored"],
      steps: ["Click Backups on Edit.", "Choose a time and restore it."],
      notes: ["Every save first keeps a copy of the toolbar as it was.", "Restoring replaces your toolbar straight away. What you had is kept as a backup too, so you can go back.", "Backups are only on your PC. To change what the office has, roll back on Publish."] },
    { id: "try", title: "Try your toolbar in Revit", find: "preview my revit reload", at: "editor", related: ["test", "publish"],
      steps: ["Save, then click Try in my Revit on Edit.", "Restart Revit, or use Reload on the pyRevit tab.", "Click Stop showing in my Revit when you finish."],
      notes: ["Other toolbars in the same folder show too, so keep each toolbar in its own folder.", "Your toolbar is not deleted when you stop."] },
  ] },
  { title: "Publish and test", topics: [
    { id: "publish", title: "Publish to the office", find: "send share release everyone", at: "publish", related: ["review", "rollback", "setup"],
      steps: ["Fix anything marked Must fix. The rest is advice.", "Write a short note about what changed.", "Choose the test group first if you can.", "Click Publish.", "When the test group is happy, click Send to everyone."],
      notes: ["Tick the PCs in the test group on Office PCs.", "PCs pick it up at the next Windows sign-in, and Revit shows it the next time it starts."] },
    { id: "review", title: "Read scripts before publishing", find: "check code changes risk diff safe", at: "publish", related: ["test", "ai"],
      steps: ["On Publish, look under Scripts to check. It lists every script and shared file that changed.", "Click Read. Old lines are marked − and new lines are marked +.", "Look at the points listed at the top, then mark the script as read."],
      notes: ["The points are only a guide. They can miss problems.", "If a script changes again, you need to read it again.", "The revision schedule keeps how many scripts were read and tested."] },
    { id: "test", title: "Test a script in Revit", find: "run try dry agent", at: "editor", related: ["try", "ai"],
      steps: ["Select a Python button, save, then click Test in Revit.", "The first time, turn tests on and restart Revit.", "Open a copy of a model.", "On the pyRevit tab, open Agent Panel and click Start.", "Run the test. pyRevit then undoes its changes to the model."],
      notes: ["Files, emails and saves outside the model are not undone.", "Scripts that open their own windows can't be tested this way. Click those buttons yourself.", "C# scripts and Dynamo graphs can't be tested from here.", "You can also test while reading changes on Publish."] },
    { id: "rollback", title: "Roll back a bad version", find: "undo restore revert previous earlier broken", at: "publish", related: ["backups", "publish"],
      steps: ["On Publish, find a version that worked in the revision schedule.", "Click Roll back. It is published again as a new version."],
      notes: ["Your own editable toolbar does not change, so fix the problem there before you publish again."] },
    { id: "badges", title: "New and Updated badges", find: "mark highlight label", at: "publish", related: ["publish"],
      notes: ["Revit shows a small badge on buttons that changed, so staff notice them.", "The next publish clears old badges and adds new ones.", "Turn them off on Publish."] },
  ] },
  { title: "Look after the office", topics: [
    { id: "together", title: "Share the work with a colleague", find: "two people bim managers same time together multiple users conflict", at: "publish", related: ["publish", "backups"],
      steps: ["Keep the toolbar in one shared folder that you both can change, and both open it from there.", "On Publish, both choose the same office folder.", "If the bar at the top says a colleague has it open, agree who is editing. Save and tell them when you finish.", "Open the toolbar again before you start, so you have their changes."],
      notes: ["The bar shows on Edit, Rules and Publish within a minute. It only tells you, so both of you can carry on.", "It needs the same office folder on both PCs, and both people must be able to change that folder.", "If your colleague saved after you opened the toolbar, the app won't save over their work. Open it again and redo your change.", "Only one of you can publish at a time. If someone published before you, the app asks you to look at what changed first.", "The app can't join two people's changes. If you each keep your own copy, publishing yours can remove what they added. Look for Removed in the list of changes.", "Scripts are the exception. One of you can edit a script while the other moves buttons. If you both edit the same script, the last save wins."] },
    { id: "setup", title: "Set up office PCs", find: "install deploy intune group policy network script", at: "office", related: ["office", "publish"],
      steps: ["On Office PCs, click Set up office PCs and save the script.", "Run it once on each PC with Intune, Group Policy or by hand."],
      notes: ["The updater then checks your office folder each time someone signs in to Windows."] },
    { id: "testGroup", title: "Use a test group", find: "pilot try first few pcs staged", at: "office", related: ["publish", "office", "rollback"],
      steps: ["On Office PCs, tick a few PCs under Test group, or add one by its Windows name.", "On Publish, choose the test group.", "Let them use it for a day or two, then click Send to everyone."],
      notes: ["Choose people who use the toolbar often and will tell you when something breaks.", "Everyone else keeps the version they have until you send it."] },
    { id: "office", title: "What the PC statuses mean", find: "up to date waiting failed offline", at: "office", related: ["setup", "tidy", "privacy"],
      terms: [["Up to date", "The PC has the version it should have."], ["Waiting for sign-in", "It will update when someone next signs in."], ["Update failed", "Read the reason beside it."], ["Needs pyRevit 7.2", "Update pyRevit on that PC first."], ["pyRevit not installed", "Install it, or run the office setup script again."], ["Not seen lately", "The PC may be off, away or replaced."]],
      notes: ["Click a column heading to sort by it."] },
    { id: "rules", title: "Office rules", find: "message warn block stop command import cad policy", at: "rules", related: ["publish", "models"],
      steps: ["On Rules, choose a Revit command, or search for one.", "Write what staff should do instead. Add a link to your guide if you have one.", "Let them carry on, or stop the command.", "Save, then publish. Try it with the test group first."],
      notes: ["Rules guide people. They are not security, because some commands can be reached in other ways.", "The search list comes from Revit on this PC. Commands marked Not tested may not allow a rule.", "If another add-in already watches the same command, Revit may not show your message.", "If a rule goes wrong, the command still works.", "The buttons in the message are in English."] },
    { id: "errors", title: "Button errors", find: "fail crash broken report", at: "office", related: ["ai", "privacy"],
      steps: ["On Office PCs, turn it on under Button errors. Tell staff first.", "Click Open to go to a failing button, or Ask AI to fix it.", "Publish the fix, then check that the error is not seen in the new revision."],
      notes: ["Each PC starts noting errors after its next sign-in, and shares them at each sign-in after that.", "You see the button, the error, how often it failed and on how many PCs. You don't see who or which PC.", "A Dynamo graph can fail without pyRevit noticing, so it may not be listed.", "PCs that already keep pyRevit usage records for your office are left as they are."] },
    { id: "models", title: "Model health", find: "warnings size chart graph slow cad imports", at: "models", related: ["tidy", "privacy", "rules"],
      steps: ["Turn it on under Models. Tell staff first.", "Save and publish your toolbar. Try it with the test group first.", "Come back after staff have synced and signed in again.", "Point at a chart to see the same day on all of them. Biggest jump shows the day something went wrong."],
      notes: ["You don't need to open any models. They are counted after a sync, or after a save if they are not shared.", "This happens at most once a day per PC, and once a week for a model that takes long to count.", "Numbers reach your office folder when that PC next signs in to Windows.", "Use Sort by to put the most warnings or the largest files first.", "The size of a cloud model is not known.", "Moving or renaming a model starts a new history."] },
    { id: "tidy", title: "Remove old models, PCs and versions", find: "delete clean purge trim unused space history", at: "models", related: ["stored", "models", "office"],
      terms: [["Old models", "On Models, click Remove old models below the list and choose how old. You can also remove one model."], ["Old PCs", "On Office PCs, click the bin beside a PC. PCs not seen for 90 days can be removed together."], ["Old versions", "On Publish, click Delete their files under the revision schedule. The newest 10 and any still in use are kept."]],
      notes: ["You can't undo these. The app asks first.", "Your models and the PCs themselves are not touched.", "A model or PC that is still in use comes back, but a model starts a new history."] },
    { id: "privacy", title: "What is collected", find: "data tracking names gdpr staff", related: ["stored", "errors", "models"],
      terms: [["Always", "Each office PC reports its name, toolbar version, last check, and Revit and pyRevit versions, unless you turn this off."], ["Button errors, if on", "Which buttons ran and failed, with names and paths taken out. An error can still quote other text from a model."], ["Model health, if on", "Each model's name, date, Revit version and counts, but not who had it open."]],
      notes: ["It goes to a folder your office owns. Nothing is sent to us.", "It does not record who used the PC or what they did.", "Turn PC status and Button errors off on Office PCs, and Model health off on Models.", "While someone has the toolbar open in this app, their name and PC are noted in the office folder, so a colleague can see who is editing.", "Tell staff about anything that is on."] },
  ] },
  { title: "This app and pyRevit", topics: [
    { id: "ai", title: "Get help from AI", find: "claude codex cursor copilot lm studio openrouter write explain fix how works", at: "editor", related: ["aiTool", "aiModel", "test"],
      steps: ["Choose an AI tool in Settings. You only do this once.", "Save, select a Python or C# button, then click Write with AI, Explain it or Fix a problem. On Publish you can ask for a review.", "Say what you want, and read the request before you send it.", "Read the answer. For a script, test the draft in Revit if you can.", "Click Use this draft, then Save."],
      notes: ["The app copies the button's script to a draft folder, and AI works on that copy. Your button changes only when you use the draft and save.", "Your script goes to the AI tool you chose. With a model on your own PC, it goes to that program and not to an online company, unless you pick one of its online models.", "A program such as Claude Code opens in its own window. Claude Desktop needs you to choose the folder and paste one line. LM Studio, OpenRouter and similar answer inside this app.", "If a test fails, Ask AI to fix it passes on the error.", "AI makes mistakes. Test the button on a copy of a model before you publish.", "Don't want it? Turn it off in Settings. Everything else still works."] },
    { id: "aiTool", title: "Choose an AI tool", find: "claude desktop code codex cursor vs code opencode copilot lm studio unsloth ollama openrouter connect account which", at: "settings", related: ["ai", "aiReferences", "aiModel"],
      terms: [["Claude Desktop", "The app you may already have. You need a plan that includes Claude Code. This app opens it, shows you the folder to choose and gives you one line to paste."], ["Claude Code, Codex, Cursor, OpenCode or GitHub Copilot", "Command-line programs that start on the task by themselves. Install one, sign in once, then restart this app."], ["VS Code", "Opens its chat on the task, with the AI you use there."], ["LM Studio, Unsloth Studio or Ollama", "Run a model on your own PC. There is no charge for each request, but it needs a good graphics card or plenty of memory."], ["OpenRouter", "One account for models from many companies. You pay OpenRouter for what you use."], ["Other service", "Anything that answers in the OpenAI format, such as a server in your office."]],
      notes: ["You use your own account with each one. This app adds no charge.", "Not sure? Use the one you already pay for.", "Every tool is told how pyRevit scripts work, for Python or C# to match the button. You choose what else it can look things up in."] },
    { id: "aiReferences", title: "Choose what AI can look things up in", find: "reference docs api revit pyrevit guides tokens cost links web pages made up names", at: "settings", related: ["aiTool", "ai", "aiModel"],
      steps: ["In Settings, under AI tool, open What it can look things up in. It is also in the window where you type your request.", "Switch each reference on or off. Your choice is kept for that AI tool.", "To add a page of your own, click Add your own link."],
      terms: [["pyRevit's guides and code", "Come with pyRevit on this PC, so they match your version. Keep pyRevit up to date to give AI the latest."], ["Revit's API reference", "Autodesk's own list of everything scripts can use in Revit, from the newest Revit on this PC."], ["Web pages", "Claude Code and other programs can open these when the files on this PC don't answer something. Python and C# buttons get the pages that suit them."], ["Tokens", "What AI services count and charge for. A token is about four letters. The numbers are estimates."]],
      notes: ["LM Studio, OpenRouter and similar can't open files or web pages. The app adds the parts that fit to each request instead.", "Models on your PC start with only pyRevit's main guides, because they have less room. Switch on more if yours can take it.", "The app checks each Python or C# draft for Revit names that don't exist in the Revit versions on this PC. This happens on your PC and uses no tokens.", "The check finds made-up names. It can't tell whether a script does the right thing, so still test it."] },
    { id: "aiModel", title: "Connect a local or online model", find: "lm studio unsloth ollama openrouter api key address server offline localhost token", at: "settings", related: ["aiTool", "ai", "stored"],
      steps: ["In Settings, choose the service under AI tool.", "For a model on your PC, start its server first. In LM Studio, use Developer. In Unsloth Studio, load a model. Ollama's runs when Ollama is open.", "Add a key if the service needs one. OpenRouter and Unsloth Studio do.", "Click Find models and choose one."],
      terms: [["Did not answer", "The program or its server is not running, or the address is wrong."], ["Needs a key, or did not accept it", "Copy the key again. Some are shown only once, so you may need a new one."], ["Cut short", "The script is too long for how the model is set up. Give it a longer context, or choose another model. About 16,000 tokens leaves room for pyRevit's main guides."], ["Answered without a script", "Small models do this. Try again, or choose a bigger one."]],
      notes: ["Models made for writing code do best. Very small ones often get Revit scripts wrong.", "Windows locks your key to your account on this PC. It is sent only to that service, and is removed if you change to a different address.", "The model can be on another PC in your office. Change localhost to that PC's name.", "Online addresses must start with https.", "Closing the window or clicking Stop ends the request. An online service may still charge for what it had written."] },
    { id: "pyrevit", title: "Update or repair pyRevit", find: "install version new out cache clear extensions several revit multiple copies", at: "home", related: ["hidden", "update"],
      steps: ["Close Revit. This app never closes it for you.", "On Home, click Manage beside the pyRevit version.", "Update it, or clear its temporary files if buttons are missing or out of date."],
      notes: ["Home tells you when a newer pyRevit is out. The app looks once a day and never updates it by itself.", "Manage lists each Revit on this PC with the pyRevit it uses. One copy of pyRevit often serves them all.", "If they use different copies, an update changes only one. The list shows which Revit is still behind.", "Copies that no Revit uses are listed too, and you can remove your own.", "This is about your PC. For staff, use pyRevit on office PCs on the Office PCs page.", "You can also turn extensions on or off, and choose what people using this PC can change."] },
    { id: "look", title: "Change text size and colours", find: "font bigger larger zoom small read dark light mode theme", at: "settings", related: ["dark"],
      steps: ["Open Settings.", "Choose Normal, Large or Larger under Text size.", "Choose light, dark or Match Windows under App colours."],
      notes: ["Text size makes everything in the app bigger, not only the words.", "These are for you on this PC. They don't change Revit or anyone else's screen."] },
    { id: "update", title: "Update this app", find: "new version upgrade download", at: "home", related: ["stored", "pyrevit"],
      steps: ["Get the newest zip. Home shows a link when a newer version is found.", "Close the app.", "Unpack the zip over the old folder, in the same place."],
      notes: ["Your settings and backups are kept in another folder, so they stay.", "Your copy only looks for new versions if the people who gave it to you turned this on. If not, ask them for the newest zip.", "The app never installs an update by itself.", "After an update, make a new set-up script if you want office PCs to get the newest updater too."] },
    { id: "stored", title: "See or remove what the app stores", find: "data files folder uninstall delete clean space", at: "stored", related: ["tidy", "privacy"],
      steps: ["Click About at the bottom of the window, then What this app stores. It is in Settings too.", "Find the file or folder. You see its size and what it is for.", "Clear older backups, AI drafts, installers and the log there."],
      notes: ["The same page has the steps to remove the app from a PC."] },
    { id: "donate", title: "Support this app", find: "donate donation money ko-fi kofi github sponsors pay free cost price", related: ["report"],
      notes: ["AEC Toolbar is free, and every feature stays free whether you donate or not.", "To donate, click Donate at the bottom of the window. Your browser opens, and you pay on that website, not in the app.", "Telling us what works and what doesn't helps too. Click Send feedback at the bottom."] },
    { id: "report", title: "Send a support report", find: "log problem bug feedback contact", at: "log", related: ["stored"],
      steps: ["Open Log and click Make support report.", "Read it. Names, paths and links are removed.", "Copy it into a support request."],
      notes: ["The app never sends it for you."] },
  ] },
] as const satisfies readonly HelpGroup[];

export type Topic = (typeof groups)[number]["topics"][number]["id"];
export const topics: readonly HelpTopic[] = groups.flatMap((g) => [...g.topics] as HelpTopic[]);
export const topic = (id: string) => topics.find((t) => t.id === id)!;

/** What people most likely want on each page, best first. */
export const onPage: Record<Page, readonly Topic[]> = {
  home: ["start", "pyrevit", "update"],
  editor: ["move", "add", "stack", "ai", "backups"],
  rules: ["rules", "publish"],
  publish: ["publish", "review", "rollback", "together"],
  office: ["office", "setup", "testGroup", "errors", "tidy"],
  models: ["models", "tidy", "privacy"],
  log: ["report", "stored"],
};

const lines = (t: HelpTopic) => [...(t.steps ?? []), ...(t.terms ?? []).map(([a, b]) => `${a}: ${b}`), ...(t.notes ?? [])];
/** Topics with every word, those with a word in the title first. `line` is the text that matched, if the title didn't. */
export function search(query: string): { topic: HelpTopic; line: string }[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (text: string, w: string) => text.toLowerCase().includes(w);
  return topics
    .filter((t) => words.every((w) => has([t.title, t.find ?? "", ...lines(t)].join("\n"), w)))
    .map((t) => {
      const inTitle = words.filter((w) => has(t.title, w)).length;
      const inFind = words.filter((w) => has(t.find ?? "", w)).length;
      return { topic: t, score: inTitle * 3 + inFind * 2, line: inTitle === words.length ? "" : lines(t).find((l) => words.some((w) => has(l, w))) ?? "" };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ topic, line }) => ({ topic, line }));
}
