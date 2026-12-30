using System.Diagnostics;
using System.Text.Json;
using AecToolbar.Core;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace AecToolbar.Desktop;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        using var one = new Mutex(true, @"Local\AecToolbar" + (Environment.GetEnvironmentVariable("AEC_TOOLBAR_DATA") is { } data ? Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(data)))[..8] : ""), out var first);
        if (!first)
        {
            foreach (var p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Environment.ProcessPath)))
                if (p.MainWindowHandle != 0) SetForegroundWindow(p.MainWindowHandle);
            return;
        }
        Application.Run(new Window());
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(nint window);
}

/// <summary>One window showing app/ui. The page can only call the named methods in <see cref="Api"/>.</summary>
internal sealed class Window : Form
{
    private const string Host = "aec-toolbar.example";
    private readonly WebView2 view = new() { Dock = DockStyle.Fill };
    private readonly Api api;
    private bool unsaved;

    public Window()
    {
        Text = "AEC Toolbar";
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        ClientSize = new(1280, 860);
        MinimumSize = new(640, 480);
        StartPosition = FormStartPosition.CenterScreen;
        if (Settings.Load().Window is { } last && last.Fit(Screen.AllScreens.Select(s => s.WorkingArea), MinimumSize) is { } place)
        {
            StartPosition = FormStartPosition.Manual;
            Bounds = place;
            // Moving to a screen with a different scale resizes the window, so set the size again once it is there.
            Load += (_, _) => { Bounds = place; if (last.Maximized) WindowState = FormWindowState.Maximized; };
        }
        api = new(this);
        Controls.Add(view);
        TitleBar.Colour(this, Settings.Load().Theme);
        // Windows can switch between light and dark while the app is open.
        UserPreferenceChangedEventHandler changed = (_, _) => { if (IsHandleCreated && !IsDisposed) BeginInvoke(() => TitleBar.Colour(this, Settings.Load().Theme)); };
        SystemEvents.UserPreferenceChanged += changed;
        FormClosed += (_, _) => { SystemEvents.UserPreferenceChanged -= changed; api.Leave(); };
        Load += async (_, _) => await Start();
        FormClosing += (_, e) =>
        {
            if (unsaved && e.CloseReason == CloseReason.UserClosing)
                e.Cancel = MessageBox.Show(this, "Your toolbar has changes you have not saved. Close without saving?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.No;
            if (!e.Cancel) RememberPlace();
        };
    }

    private void RememberPlace()
    {
        // Never worth stopping the app from closing.
        try { var place = WindowPlace.Of(this); Settings.Change(p => p with { Window = place }); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    private async Task Start()
    {
        try
        {
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Settings.Home, "browser"));
            await view.EnsureCoreWebView2Async(environment);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show(this, "This app needs Microsoft Edge WebView2, which comes with Windows 11. Install it from Microsoft's website, then open the app again.", Text);
            Close();
            return;
        }
        var web = view.CoreWebView2;
        web.Settings.AreDefaultContextMenusEnabled = false;
        web.Settings.IsStatusBarEnabled = false;
        web.Settings.AreBrowserAcceleratorKeysEnabled = false;
        web.Settings.IsPasswordAutosaveEnabled = false;
        web.Settings.IsGeneralAutofillEnabled = false;
        // Text size in Settings is the one way to zoom, so the choice shown there is always true.
        web.Settings.IsZoomControlEnabled = false;
        view.ZoomFactor = Settings.Scale(Settings.Load());
        web.SetVirtualHostNameToFolderMapping(Host, Path.Combine(AppContext.BaseDirectory, "ui"), CoreWebView2HostResourceAccessKind.Deny);
        web.NavigationStarting += (_, e) => { if (!Ours(e.Uri)) e.Cancel = true; };
        web.NewWindowRequested += (_, e) => { e.Handled = true; Api.OpenWeb(e.Uri); };
        web.WebMessageReceived += async (_, e) => { if (Ours(e.Source)) await Answer(e.WebMessageAsJson); };
        web.Navigate($"https://{Host}/index.html");
    }

    private static bool Ours(string uri) => Uri.TryCreate(uri, UriKind.Absolute, out var u) && u.Scheme == "https" && u.Host == Host;

    private async Task Answer(string message)
    {
        using var m = JsonDocument.Parse(message);
        var id = m.RootElement.GetProperty("id").GetInt32();
        var method = m.RootElement.GetProperty("method").GetString()!;
        var args = m.RootElement.GetProperty("args").Clone();
        object reply;
        try
        {
            if (method == "unsaved") { unsaved = args.GetBoolean(); return; }
            reply = new { id, result = await api.Call(method, args) };
            if (method == "settings")
            {
                var chosen = Settings.Load();
                view.ZoomFactor = Settings.Scale(chosen);
                TitleBar.Colour(this, chosen.Theme);
            }
        }
        catch (RefusedException e) { reply = new { id, error = e.Message }; }
        catch (Exception e)
        {
            Settings.Note($"Unexpected problem in {method}: {e.GetType().Name}: {e.Message}", bad: true);
            reply = new { id, error = $"Something unexpected went wrong. The details are in the log. {e.Message}" };
        }
        if (!IsDisposed) view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(reply, Office.Json));
    }
}
