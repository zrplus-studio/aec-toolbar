using System.Reflection;
using System.Reflection.Emit;
using AecToolbar.Core;
using Xunit;

namespace Core.Tests;

/// <summary>Uses a small stand-in for Revit's files, so it runs on PCs without Revit.</summary>
public sealed class ApiCheckTests : IDisposable
{
    private readonly string root = Directory.CreateTempSubdirectory("revit").FullName;
    private readonly RevitApi api;
    public void Dispose() => Directory.Delete(root, true);

    public ApiCheckTests()
    {
        Make("RevitAPI", m =>
        {
            var element = Type(m, "Autodesk.Revit.DB.Element", typeof(object), "Delete", "GetTypeId");
            Type(m, "Autodesk.Revit.DB.Wall", element, "Create", "Flip", "ALL_MODEL_MARK", "OLD_MARK");
            Type(m, "Autodesk.Revit.DB.ViewSheet", element, "GetAllPlacedViews");
            Type(m, "Autodesk.Revit.DB.Transaction", typeof(object), "Start", "Commit");
            Type(m, "Autodesk.Revit.DB.Mechanical.Duct", element, "Create");
        });
        Make("RevitAPIUI", m => Type(m, "Autodesk.Revit.UI.TaskDialog", typeof(object), "Show"));
        File.WriteAllText(Path.Combine(root, "RevitAPI.xml"), """
            <doc><members>
            <member name="T:Autodesk.Revit.DB.Wall"><summary>A wall.</summary></member>
            <member name="M:Autodesk.Revit.DB.Wall.Create(Autodesk.Revit.DB.Document,System.Boolean)"><summary>Makes
              a <see cref="T:Autodesk.Revit.DB.Wall" /> wall.</summary></member>
            <member name="T:Autodesk.Revit.DB.ViewSheet"><summary>A sheet.</summary></member>
            </members></doc>
            """);
        api = new("2026", root);
    }

    private void Make(string name, Action<ModuleBuilder> fill)
    {
        var a = new PersistedAssemblyBuilder(new AssemblyName(name), typeof(object).Assembly);
        fill(a.DefineDynamicModule(name));
        a.Save(Path.Combine(root, name + ".dll"));
    }
    private static Type Type(ModuleBuilder m, string name, Type parent, params string[] methods)
    {
        var t = m.DefineType(name, TypeAttributes.Public, parent);
        foreach (var x in methods) t.DefineMethod(x, MethodAttributes.Public | MethodAttributes.Static, typeof(void), []).GetILGenerator().Emit(OpCodes.Ret);
        return t.CreateType();
    }

    private string[] Python(string code) => [.. ApiCheck.Check(code, false, [api]).Problems.Select(p => (p.Sure ? "" : "maybe ") + p.Name + ":" + p.Line)];
    private string[] Csharp(string code) => [.. ApiCheck.Check(code, true, [api]).Problems.Select(p => (p.Sure ? "" : "maybe ") + p.Name + ":" + p.Line)];

    [Fact]
    public void Finds_made_up_names_in_Python() => Assert.Equal(["UI.DynamicMessageBox:3", "DB.Wall.Make:4"], Python("from pyrevit import revit, DB, UI\n\nUI.DynamicMessageBox.Show('x')\nw = DB.Wall.Make(1)\nDB.Wall.Create(1)\nDB.Wall.Delete\n"));

    [Fact]
    public void Knows_other_ways_to_import() => Assert.Equal(["DB.Wal:1", "Wall.Make:4"], Python("from Autodesk.Revit.DB import Wal, ViewSheet as V\nfrom Autodesk.Revit.DB import *\nV.GetAllPlacedViews\nWall.Make()\n"));

    [Fact]
    public void Leaves_comments_text_and_the_scripts_own_names_alone() => Assert.Empty(Python("from pyrevit import DB, forms\n# DB.Nope\n'''DB.Nope\nDB.Nope'''\nx = \"DB.Nope\"\nclass Row(object):\n    def SortKey(self): pass\nr = Row()\nr.SortKey()\nforms.Whatever\n"));

    [Fact]
    public void Is_not_sure_about_a_member_of_something_unknown() => Assert.Equal(["maybe .MakeItSo:3"], Python("from pyrevit import DB\ndef go(e):\n    e.MakeItSo()\n    e.Flip()\n"));

    [Fact]
    public void Finds_made_up_names_in_csharp() => Assert.Equal(["Wall.Make:7", "TaskDialog.Display:8", "maybe WallMaker:9"], Csharp("using System;\nusing Autodesk.Revit.DB;\nusing Autodesk.Revit.UI;\npublic class Go {\n  // Wall.Nope\n  void Run() {\n    Wall.Make();\n    TaskDialog.Display(\"Wall.Nope\");\n    var m = new WallMaker();\n    Wall.Create(); new Transaction(); Console.WriteLine();\n  }\n}\n"));

    [Fact]
    public void Suggests_the_real_name()
    {
        string? Like(string code) => ApiCheck.Check("from pyrevit import DB\n" + code, false, [api]).Problems.Single().Like;
        Assert.Equal("DB.Wall.Create", Like("DB.Wall.Creat()"));
        Assert.Equal("DB.Wall.ALL_MODEL_MARK", Like("DB.Wall.MARK"));
        Assert.Equal("DB.Mechanical.Duct", Like("DB.Duct"));
        Assert.Null(Like("DB.Spaceship"));
    }

    [Fact]
    public void Says_which_Revit_versions_lack_a_name() => Assert.Equal(["2026", "2025"], ApiCheck.Check("from pyrevit import DB\nDB.Nope", false, [api, new("2025", root)]).Problems.Single().Missing);

    [Fact]
    public void Writes_the_reference_one_name_to_a_line()
    {
        var file = Path.Combine(root, "out", "2026.txt");
        Assert.True(api.WriteTo(file));
        var lines = File.ReadAllLines(file);
        Assert.Contains("method DB.Wall.Create(DB.Document, System.Boolean): Makes a wall.", lines);
        Assert.Contains("type DB.Wall also has everything in DB.Element", lines);
    }

    [Fact]
    public void Sends_only_the_parts_that_fit()
    {
        var sent = api.For("Renumber the sheets", ["Autodesk.Revit.DB.Wall"], 5000);
        Assert.StartsWith("DB.Wall: A wall.", sent);
        Assert.Contains("DB.ViewSheet: A sheet.", sent);
        Assert.Equal("", api.For("Say hello", [], 5000));
    }
}
