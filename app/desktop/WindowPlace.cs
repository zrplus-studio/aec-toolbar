namespace AecToolbar.Desktop;

/// <summary>Where the window was when it closed, and how big.</summary>
public sealed record WindowPlace(int X, int Y, int Width, int Height, bool Maximized)
{
    public static WindowPlace Of(Form w)
    {
        // A maximized or minimized window still knows the size it goes back to.
        var b = w.WindowState == FormWindowState.Normal ? w.Bounds : w.RestoreBounds;
        return new(b.X, b.Y, b.Width, b.Height, w.WindowState == FormWindowState.Maximized);
    }

    /// <summary>The same place, moved and shrunk if needed to fit the screens there are now. Null if it was on a screen that is gone.</summary>
    public Rectangle? Fit(IEnumerable<Rectangle> screens, Size smallest)
    {
        var was = new Rectangle(X, Y, Width, Height);
        // Windows draws an invisible edge around a window, so one placed against the side of a screen is a little outside it.
        const int edge = 16;
        var best = screens.Select(s => (Screen: s, Shared: Rectangle.Intersect(s, was))).MaxBy(s => (long)s.Shared.Width * s.Shared.Height);
        if (best.Shared.Width < 100 || best.Shared.Height < 100) return null;
        var room = Rectangle.Inflate(best.Screen, edge, edge);
        var (w, h) = (Math.Clamp(Width, smallest.Width, Math.Max(smallest.Width, room.Width)), Math.Clamp(Height, smallest.Height, Math.Max(smallest.Height, room.Height)));
        // The title bar has to stay reachable, so the top never goes above the screen.
        return new(Math.Clamp(X, room.Left, Math.Max(room.Left, room.Right - w)), Math.Clamp(Y, best.Screen.Top, Math.Max(best.Screen.Top, room.Bottom - h)), w, h);
    }
}
