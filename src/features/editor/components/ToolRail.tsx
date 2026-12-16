import { useEffect, useRef, useState } from "react";
import { useEditor } from "../EditorContext";
import { sidebarCategories } from "../model/sidebarCategories";
import type { SidebarCategoryId } from "../model/sidebarCategories";
import { House, Layers3, LogOut } from "lucide-react";
import { useAuth } from "../../auth/authContext";

type ToolRailProps = {
  activeCategory: SidebarCategoryId | null;
  setActiveCategory: (category: SidebarCategoryId | null) => void;
};

export function ToolRail({ activeCategory, setActiveCategory }: ToolRailProps) {
  const { tools, editorMode, pages, collaboration } = useEditor();
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const handleHome = async () => {
    setActiveCategory(null);
    await collaboration.prepareForImageUpload();
    tools.deleteImage();
    pages.setActiveId(null);
    pages.setItems([]);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      tools.setNotice(error instanceof Error ? error.message : "Could not sign out.");
      setSigningOut(false);
    }
  };

  return (
    <nav className="tool-rail" aria-label="Design categories">
      <button
        type="button"
        className="rail-tool rail-home"
        onClick={() => void handleHome()}
        title="Home"
        aria-label="Home"
      >
        <House size={19} strokeWidth={1.8} />
        <span>Home</span>
      </button>
      {sidebarCategories.filter(({ id }) => id !== "apps").map(({ id, label, icon: Icon, tools: categoryTools }) => (
        <button
          key={id}
          className={`rail-tool ${activeCategory === id ? "active" : ""}`}
          aria-pressed={activeCategory === id}
          onClick={() => {
            if (activeCategory === id) {
              setActiveCategory(null);
              return;
            }
            setActiveCategory(id);
            if (id === "projects") return;
            const firstTool = categoryTools[0]?.id;
            if (!firstTool) return;
            const isVideoTool = firstTool === "video-upload" || firstTool === "video-trim" || firstTool === "music";
            editorMode.setActive(isVideoTool ? "video" : "image");
            tools.setActive(firstTool);
            if (firstTool === "crop") tools.beginCrop();
          }}
          title={label}
          aria-label={label}
        >
          <Icon size={19} strokeWidth={1.8} />
          <span>{label}</span>
        </button>
      ))}
      <span className="rail-spacer" />
      <button
        type="button"
        className="rail-tool rail-logout"
        onClick={() => void handleSignOut()}
        disabled={signingOut}
        title="Logout"
        aria-label="Logout"
      >
        <LogOut size={19} strokeWidth={1.8} />
        <span>{signingOut ? "Logging out" : "Logout"}</span>
      </button>
    </nav>
  );
}

export function LayersRail() {
  const { tools } = useEditor();
  const previousTool = useRef<typeof tools.active>("upload");
  useEffect(() => {
    if (tools.active !== "layers") previousTool.current = tools.active;
  }, [tools.active]);

  return (
    <nav className="workspace-layers-toggle" aria-label="Layer controls">
      <button
        type="button"
        className={`workspace-layers-button${tools.active === "layers" ? " active" : ""}`}
        onClick={() => tools.setActive(tools.active === "layers" ? previousTool.current : "layers")}
        title="Layers"
        aria-label="Layers"
        aria-pressed={tools.active === "layers"}
      >
        <Layers3 size={19} strokeWidth={1.8} />
        <span>Layers</span>
      </button>
    </nav>
  );
}
