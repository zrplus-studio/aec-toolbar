import { renderToStaticMarkup } from "react-dom/server";
import {
  ListOrdered, PackageCheck, Triangle, TableOfContents, FileText, Files, FileCheck, FileDown, FileUp, FileSearch,
  FilePlus, FileSpreadsheet, Printer, Stamp, ClipboardList, ClipboardCheck, BookOpen, Folder, FolderOpen,
  FolderSync, Image, Archive, Newspaper, NotebookPen, DoorOpen, DoorClosed, House, Building, Building2, BrickWall,
  Fence, Warehouse, Factory, Hospital, School, Hotel, Store, Landmark, Columns3, Blinds, Bath, Toilet, Sofa,
  Armchair, Lamp, BedDouble, CookingPot, Trees, Mountain, ParkingCircle, Accessibility, Construction, HardHat,
  Droplets, Flame, Wind, Fan, AirVent, Heater, Thermometer, Snowflake, Zap, Plug, Cable, Lightbulb, ShowerHead,
  Wrench, Cctv, Wifi, SolarPanel, BatteryCharging, FireExtinguisher, Siren, Layers, Box, Boxes, Cuboid, Grid3x3,
  Grid2x2, Eye, EyeOff, Camera, Map, MapPin, Compass, Scan, Crop, Axis3d, Rotate3d, Focus, SquareDashed, Maximize,
  Minimize, ZoomIn, Sun, Moon, Frame, Ruler, PencilRuler, DraftingCompass, Tag, Tags, PenTool, Pencil, Highlighter,
  Type, Hash, Paintbrush, PaintBucket, Palette, Scissors, Copy, Move, Pin, AlignCenterVertical,
  AlignCenterHorizontal, FlipHorizontal, Eraser, Trash2, Replace, Group, Ungroup, Spline, HeartPulse, ShieldCheck,
  TriangleAlert, CircleCheck, CircleX, Search, Funnel, ArrowUpDown, Table, ChartColumn, ChartPie, Gauge, Calculator,
  Database, RefreshCw, Clock, CalendarDays, Bug, ListChecks, Scale, Euro, Link, Globe, Workflow, Braces, Terminal,
  Settings, SlidersHorizontal, Users, User, MessageSquare, Mail, Phone, Video, GraduationCap, Download, Upload,
  Send, Star, Heart, Flag, Rocket, Lock, KeyRound, CircleQuestionMark, Info, Puzzle, WandSparkles, Play, LayoutGrid,
  Square,
  type LucideIcon,
} from "lucide-react";

/** The picker shows these. Lucide icons are ISC licensed, which is compatible with GPL-3.0. */
export const iconGroups: { title: string; icons: Record<string, LucideIcon> }[] = [
  { title: "Sheets and documents", icons: { ListOrdered, PackageCheck, Triangle, TableOfContents, FileText, Files, FileCheck, FileDown, FileUp, FileSearch, FilePlus, FileSpreadsheet, Printer, Stamp, ClipboardList, ClipboardCheck, BookOpen, Folder, FolderOpen, FolderSync, Image, Archive, Newspaper, NotebookPen } },
  { title: "Building", icons: { DoorOpen, DoorClosed, House, Building, Building2, BrickWall, Fence, Warehouse, Factory, Hospital, School, Hotel, Store, Landmark, Columns3, Blinds, Bath, Toilet, Sofa, Armchair, Lamp, BedDouble, CookingPot, Trees, Mountain, ParkingCircle, Accessibility, Construction, HardHat } },
  { title: "Services", icons: { Droplets, Flame, Wind, Fan, AirVent, Heater, Thermometer, Snowflake, Zap, Plug, Cable, Lightbulb, ShowerHead, Wrench, Cctv, Wifi, SolarPanel, BatteryCharging, FireExtinguisher, Siren } },
  { title: "Model and views", icons: { Layers, Box, Boxes, Cuboid, Grid3x3, Grid2x2, Eye, EyeOff, Camera, Map, MapPin, Compass, Scan, Crop, Axis3d, Rotate3d, Focus, SquareDashed, Maximize, Minimize, ZoomIn, Sun, Moon, Frame } },
  { title: "Edit and annotate", icons: { Ruler, PencilRuler, DraftingCompass, Tag, Tags, PenTool, Pencil, Highlighter, Type, Hash, Paintbrush, PaintBucket, Palette, Scissors, Copy, Move, Pin, AlignCenterVertical, AlignCenterHorizontal, FlipHorizontal, Eraser, Trash2, Replace, Group, Ungroup, Spline } },
  { title: "Checks and data", icons: { HeartPulse, ShieldCheck, TriangleAlert, CircleCheck, CircleX, Search, Funnel, ArrowUpDown, Table, ChartColumn, ChartPie, Gauge, Calculator, Database, RefreshCw, Clock, CalendarDays, Bug, ListChecks, Scale, Euro } },
  { title: "General", icons: { Link, Globe, Workflow, Braces, Terminal, Settings, SlidersHorizontal, Users, User, MessageSquare, Mail, Phone, Video, GraduationCap, Download, Upload, Send, Star, Heart, Flag, Rocket, Lock, KeyRound, CircleQuestionMark, Info, Puzzle, WandSparkles, Play } },
];
const icons: Record<string, LucideIcon> = Object.assign({ LayoutGrid }, ...iconGroups.map((g) => g.icons));

const alsoCalled: Record<string, string> = {
  DoorOpen: "opening",
  DoorClosed: "opening",
  Triangle: "revision delta",
  Stamp: "approve issue",
  PackageCheck: "issue set transmittal",
  TableOfContents: "index list schedule",
  ListOrdered: "renumber numbers",
  Eraser: "clean up",
  Trash2: "delete purge",
  BrickWall: "masonry",
  Columns3: "structure structural",
  Grid2x2: "window glazing curtain wall",
  Blinds: "window shade curtain",
  HardHat: "site safety",
  Droplets: "water plumbing",
  ShowerHead: "plumbing",
  Flame: "fire gas",
  FireExtinguisher: "fire safety",
  Zap: "electrical power",
  Plug: "electrical socket",
  Cable: "electrical wiring",
  Lightbulb: "lighting",
  Fan: "hvac ventilation",
  AirVent: "hvac duct",
  Heater: "hvac radiator",
  Wind: "air ventilation",
  Cuboid: "3d mass",
  Box: "3d family",
  Boxes: "families groups",
  Grid3x3: "gridlines",
  HeartPulse: "model health",
  TriangleAlert: "warnings",
  Funnel: "filter",
  Table: "schedule",
  FileSpreadsheet: "excel schedule",
  ChartColumn: "report graph",
  Accessibility: "disabled wheelchair access",
  Axis3d: "coordinates origin",
  MapPin: "location coordinates",
  Hash: "number",
  Type: "text",
  Copy: "duplicate",
  Pin: "lock",
  KeyRound: "keynote",
  Workflow: "dynamo graph",
  Braces: "code script",
  Terminal: "code script",
  CircleQuestionMark: "help support",
  GraduationCap: "training",
  Euro: "cost price",
  Scale: "compare",
  Toilet: "wc bathroom",
  Bath: "bathroom",
  BedDouble: "bedroom",
  Sofa: "furniture",
  Armchair: "furniture",
  CookingPot: "kitchen",
  Trees: "landscape planting",
  Mountain: "topography site toposolid",
  ParkingCircle: "car",
  Frame: "scope box title block",
  Scan: "section box",
  WandSparkles: "automatic magic",
  Highlighter: "markup",
  DraftingCompass: "drawing"
};

/** "DoorOpen" becomes "Door open". */
export const iconLabel = (name: string) => {
  const s = name.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/(\d)([a-z])/g, "$1$2").toLowerCase();
  return s[0].toUpperCase() + s.slice(1);
};
export const iconMatches = (name: string, group: string, query: string) =>
  query.toLowerCase().split(/\s+/).every((q) => `${iconLabel(name)} ${alsoCalled[name] ?? ""} ${group}`.toLowerCase().includes(q));

export function Icon({ name, size }: { name: string; size: number }) {
  const I = icons[name] ?? Square;
  return <I size={size} strokeWidth={1.6} aria-hidden className="shrink-0 fill-primary/15 text-primary" />;
}

/** An item's own picture, as Revit shows it. */
export function Picture({ item, size, dark, tile }: { item: { icon: string; iconDark?: string }; size: number; dark?: boolean; tile?: boolean }) {
  const src = (dark && item.iconDark) || item.icon;
  return src ? <img src={src} alt="" width={size} height={size} draggable={false} className={`shrink-0 object-contain ${tile ? "box-content rounded-field bg-white p-1" : ""}`} style={{ width: size, height: size }} />
    : <Square size={size} strokeWidth={1} aria-hidden className="shrink-0 opacity-40" />;
}

const side = 96;
async function draw(src: string, change?: (pixels: Uint8ClampedArray) => void): Promise<string> {
  const img = document.createElement("img");
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const c = canvas.getContext("2d")!;
  const scale = Math.min(side / img.width, side / img.height);
  c.drawImage(img, (side - img.width * scale) / 2, (side - img.height * scale) / 2, img.width * scale, img.height * scale);
  if (change) {
    const data = c.getImageData(0, 0, side, side);
    change(data.data);
    c.putImageData(data, 0, 0);
  }
  return canvas.toDataURL("image/png");
}

/** Turns one of the built-in icons into the two PNG files pyRevit uses. */
export async function drawIcon(name: string): Promise<{ icon: string; iconDark: string }> {
  const I = icons[name] ?? Square;
  const [icon, iconDark] = await Promise.all(["#0f5f70", "#7cc7d6"].map((ink) =>
    draw(`data:image/svg+xml,${encodeURIComponent(renderToStaticMarkup(<I size={side} strokeWidth={1.6} color={ink} fill={ink} fillOpacity={0.15} />))}`)));
  return { icon, iconDark };
}

/** Lightens the dark parts of a picture and keeps its colours. */
export function lighten(p: Uint8ClampedArray) {
  for (let i = 0; i < p.length; i += 4) {
    const [hi, lo] = [Math.max(p[i], p[i + 1], p[i + 2]), Math.min(p[i], p[i + 1], p[i + 2])];
    const add = 255 - hi - lo;
    if (add > 0) for (let k = 0; k < 3; k++) p[i + k] += add;
  }
}
export const darkVersion = (icon: string) => draw(icon, lighten);
