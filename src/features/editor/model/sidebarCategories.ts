import {
  AppWindow,
  BriefcaseBusiness,
  CloudUpload,
  LayoutTemplate,
  Shapes,
  SlidersHorizontal,
  Type,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { EditorTool } from "./types";

export type SidebarCategoryId =
  | "templates"
  | "elements"
  | "text"
  | "uploads"
  | "tools"
  | "projects"
  | "apps";

export type SidebarCategory = {
  id: SidebarCategoryId;
  label: string;
  icon: LucideIcon;
  tools: { id: EditorTool; label: string }[];
};

export const sidebarCategories: SidebarCategory[] = [
  {
    id: "templates",
    label: "Templates",
    icon: LayoutTemplate,
    tools: [{ id: "templates", label: "Browse templates" }],
  },
  {
    id: "elements",
    label: "Elements",
    icon: Shapes,
    tools: [
      { id: "elements-home", label: "Browse elements" },
      { id: "shapes", label: "Shapes" },
      { id: "stickers", label: "Stickers" },
      { id: "signature", label: "Signature" },
      { id: "sticky-note", label: "Sticky notes" },
      { id: "frames-layout", label: "Frames" },
      { id: "grids-layout", label: "Grids" },
      { id: "charts", label: "Charts" },
    ],
  },
  {
    id: "text",
    label: "Text",
    icon: Type,
    tools: [{ id: "text", label: "Text" }],
  },
  {
    id: "uploads",
    label: "Uploads",
    icon: CloudUpload,
    tools: [
      { id: "upload", label: "Upload images" },
      { id: "library", label: "Uploaded media" },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    icon: SlidersHorizontal,
    tools: [
      { id: "select", label: "Edit image" },
      { id: "adjust", label: "Adjustments" },
      { id: "crop", label: "Crop" },
      { id: "resize", label: "Resize" },
      { id: "filters", label: "Filters" },
      { id: "background", label: "Background" },
      { id: "shadows", label: "Shadows" },
      { id: "animate", label: "Animate" },
      { id: "layers", label: "Layers" },
      { id: "pencil", label: "Pencil" },
      { id: "table", label: "Table" },
      { id: "draw-remove", label: "Draw & Remove" },
    ],
  },
  {
    id: "projects",
    label: "Projects",
    icon: BriefcaseBusiness,
    tools: [],
  },
  {
    id: "apps",
    label: "Apps",
    icon: AppWindow,
    tools: [
      { id: "video-upload", label: "Video" },
      { id: "video-trim", label: "Trim video" },
      { id: "music", label: "Music & audio" },
    ],
  },
];

export function getSidebarCategoryForTool(tool: EditorTool): SidebarCategoryId {
  if (tool === "elements-home") return "elements";
  if (tool === "templates") return "templates";
  if (tool === "upload" || tool === "library") return "uploads";
  if (tool === "text") return "text";
  if (tool === "signature") return "elements";
  if (tool === "video-upload" || tool === "video-trim" || tool === "music") return "apps";
  if (["shapes", "stickers", "sticky-note", "frames-layout", "grids-layout", "charts"].includes(tool)) return "elements";
  return "tools";
}