import { ArrowLeft, LoaderCircle, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useEditor } from "../EditorContext";
import { sidebarCategories } from "../model/sidebarCategories";
import type { SidebarCategoryId } from "../model/sidebarCategories";
import { editorHeadings } from "../model/editorCopy";
import { AdjustmentsPanel } from "./panels/AdjustmentsPanel";
import { UploadPanel } from "./panels/UploadPanel";
import { LibraryPanel } from './panels/LibraryPanel'
import { CropPanel } from "./panels/CropPanel";
import { ResizePanel } from "./panels/ResizePanel";
import { TextPanel } from "./panels/TextPanel";
import { ShapesPanel } from "./panels/ShapesPanel";
import { FiltersPanel } from "./panels/FiltersPanel";
import { BackgroundPanel } from "./panels/BackgroundPanel";
import { DrawingPanel } from "./panels/DrawingPanel";
import { StickersPanel } from "./panels/StickersPanel";
import { VideoUploadPanel } from "./panels/VideoUploadPanel";
import { VideoTrimPanel } from "./panels/VideoTrimPanel";

import { LayersPanel } from "./panels/LayersPanel";
import { SignaturePanel } from "./panels/SignaturePanel";
import { StickyNotePanel } from "./panels/StickyNotePanel";
import { FramesLayoutPanel } from "./panels/FramesLayoutPanel";
import { ChartPanel } from "./panels/ChartPanel";
import { ShadowPanel } from "./panels/ShadowPanel";
import { AnimatePanel } from "./panels/AnimatePanel";
import { ImageEditPanel } from "./panels/ImageEditPanel";
import { ElementsPanel } from "./panels/ElementsPanel";

type ToolPanelProps = {
  activeCategory: SidebarCategoryId;
  onOpenWorkspace: (workspaceId: string) => void;
  onClose: () => void;
};

export function ToolPanel({ activeCategory: activeCategoryId, onOpenWorkspace, onClose }: ToolPanelProps) {
  const { canvas, pages, tools, collaboration, editorMode, drawing, table } = useEditor();
  const previousTool = useRef<typeof tools.active>("upload");
  const [projectSearch, setProjectSearch] = useState("");
  const [showAllWorkspaces, setShowAllWorkspaces] = useState(false);
  const refreshLibrary = collaboration.refreshLibrary;
  const safeWorkspaceItems = Array.isArray(collaboration.workspaceItems) ? collaboration.workspaceItems : [];
  const matchingWorkspaces = safeWorkspaceItems.filter((workspace) =>
    workspace.name.toLowerCase().includes(projectSearch.trim().toLowerCase()),
  );
  const visibleWorkspaces = showAllWorkspaces ? matchingWorkspaces : matchingWorkspaces.slice(0, 4);
  useEffect(() => {
    if (tools.active !== "layers") previousTool.current = tools.active;
  }, [tools.active]);
  useEffect(() => {
    if (activeCategoryId === "projects") void refreshLibrary();
  }, [activeCategoryId, refreshLibrary]);
  // const { openGallery } = useTemplateFeature()
  const isPageSwitching = pages?.switching ?? false
  const activeCategory = sidebarCategories.find(({ id }) => id === activeCategoryId) ?? sidebarCategories[0];
  const categoryTools = activeCategory.tools;
  const selectedTool = categoryTools.some(({ id }) => id === tools.active)
    ? tools.active
    : categoryTools[0]?.id;
  const showSubtools = categoryTools.length > 1 &&
    activeCategory.id !== "elements" &&
    activeCategory.id !== "tools" &&
    selectedTool !== "elements-home";
  const drawingHeading = table.editing
    ? "Table"
    : drawing.activeMode === "eraser"
      ? "Eraser"
      : drawing.activeMode === "magic-remover"
        ? "Object removal"
        : drawing.activeMode === "lasso"
          ? "Freehand select"
          : "Pencil";
  const panelHeading =
    activeCategory.id === "projects"
      ? "Your projects"
      : activeCategory.id === "tools"
        ? selectedTool === "select"
          ? "Tools"
          : selectedTool === "pencil"
            ? "Pencil"
            : selectedTool === "table"
              ? "Table"
          : selectedTool === "draw-remove"
            ? drawingHeading
            : editorHeadings.toolPanels[
                (selectedTool ?? tools.active) as keyof typeof editorHeadings.toolPanels
              ] ?? activeCategory.label
      : selectedTool === "elements-home" && activeCategory.id === "elements"
        ? "Elements"
      : editorHeadings.toolPanels[
          (selectedTool ?? tools.active) as keyof typeof editorHeadings.toolPanels
        ] ?? activeCategory.label;

  return (
    <aside
      className={`tool-panel${showSubtools ? ' has-subtools' : ''}${activeCategory.id === 'tools' && selectedTool === 'select' ? ' has-tools-menu' : ''}`}
      inert={isPageSwitching && tools.active !== 'upload'}
      aria-busy={isPageSwitching}
    >
      <div className={`panel-heading ${showSubtools ? 'has-subtools' : ''} ${activeCategory.id}-panel-heading`}>
        
        <div>
          <h3 className={`panel-kicker ${activeCategory.id}-panel-title`}>{panelHeading}</h3>
        </div>
        <button
          type="button"
          className="icon-button panel-close"
          onClick={onClose}
          title={`Close ${activeCategory.label}`}
          aria-label={`Close ${activeCategory.label}`}
        >
          <X size={17} />
        </button>
        {activeCategory.id === "tools" && selectedTool !== "select" && selectedTool !== "layers" && (
          <button
            type="button"
            className="icon-button panel-close"
            onClick={() => tools.setActive("select")}
            title="Back to tools"
            aria-label="Back to tools"
          >
            <ArrowLeft size={17} />
          </button>
        )}
      </div>
      {showSubtools && (
        <nav
          className="panel-subtools"
          aria-label={`${activeCategory.label} tools`}
        >
          {categoryTools.filter(({ id }) => id !== "elements-home").map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`panel-subtool ${selectedTool === id ? "active" : ""}`}
              disabled={(id === "crop" || id === "resize") && !canvas.hasDocument}
              aria-pressed={selectedTool === id}
              onClick={() => {
                if (id === "video-upload" || id === "video-trim" || id === "music") editorMode.setActive("video");
                else editorMode.setActive("image");
                tools.setActive(id);
                if (id === "crop") tools.beginCrop();
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      {activeCategory.id === "tools" && selectedTool === "select" && <ImageEditPanel />}
      {activeCategory.id === "projects" && (
        <div className="panel-content project-panel-content">
          <label className="project-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={projectSearch}
              onChange={(event) => {
                setProjectSearch(event.target.value);
                setShowAllWorkspaces(false);
              }}
              placeholder="Search your content"
              aria-label="Search your projects"
            />
          </label>
          <section className="project-designs" aria-labelledby="project-designs-title">
            <div className="project-section-heading">
              <h4 id="project-designs-title">Workspace</h4>
              <button
                type="button"
                className="see-more-button"
                aria-expanded={showAllWorkspaces}
                aria-controls="project-design-grid"
                onClick={() => setShowAllWorkspaces((expanded) => !expanded)}
              >
                {showAllWorkspaces ? "See less" : "See all"}
              </button>
            </div>
            {collaboration.libraryLoading ? (
              <div className="project-library-state" role="status">
                <LoaderCircle size={18} className="upload-spinner" /> Loading projects…
              </div>
            ) : matchingWorkspaces.length > 0 ? (
              <div className="project-design-grid" id="project-design-grid">
                {visibleWorkspaces.map((workspace) => (
                  <button
                    type="button"
                    className="project-design-card"
                    key={workspace.id}
                    onClick={() => onOpenWorkspace(workspace.id)}
                    title={`Open ${workspace.name}`}
                  >
                    <span className="project-design-preview">
                      {workspace.imageUrl ? <img src={workspace.imageUrl} alt="" loading="lazy" /> : null}
                    </span>
                    <strong>{workspace.name || "Untitled Design"}</strong>
                    <small>{workspace.pages.length} {workspace.pages.length === 1 ? "page" : "pages"}</small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="project-library-state">
                {collaboration.libraryError || (projectSearch ? "No designs match your search." : "Your saved designs will appear here.")}
              </p>
            )}
          </section>
        </div>
      )}
      {selectedTool === "upload" && <UploadPanel />}
      {selectedTool === "elements-home" && <ElementsPanel />}
      {(selectedTool === 'library' || selectedTool === 'templates') && <LibraryPanel />}
      {selectedTool === "crop" && <CropPanel />}
      {selectedTool === "resize" && <ResizePanel />}
      {selectedTool === "text" && <TextPanel />}
      {selectedTool === "shapes" && <ShapesPanel />}
      {selectedTool === "adjust" && <AdjustmentsPanel />}
      {selectedTool === "filters" && <FiltersPanel />}
      {selectedTool === "background" && <BackgroundPanel />}
      {selectedTool === "draw-remove" && <DrawingPanel />}
      {selectedTool === "pencil" && <DrawingPanel section="pencil" />}
      {selectedTool === "table" && <DrawingPanel section="table" />}
      {selectedTool === "stickers" && <StickersPanel />}
      {selectedTool === "signature" && <SignaturePanel />}
      {selectedTool === "sticky-note" && <StickyNotePanel />}
      {selectedTool === "video-upload" && <VideoUploadPanel />}
      {selectedTool === "video-trim" && <VideoTrimPanel />}
      {selectedTool === "layers" && <LayersPanel />}
      {selectedTool === "frames-layout" && <FramesLayoutPanel />}
      {selectedTool === "charts" && <ChartPanel />}
      {selectedTool === "shadows" && <ShadowPanel />}
      {selectedTool === "animate" && <AnimatePanel />}
    </aside>
  );
}
