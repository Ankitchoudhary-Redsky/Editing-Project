import { useCallback, useRef, useState, type DragEvent } from "react";
import { useEditor } from "../EditorContext";
import { getSidebarCategoryForTool } from "../model/sidebarCategories";
import type { SidebarCategoryId } from "../model/sidebarCategories";
import { EditorNotice, ExportDialog, PreviewDialog } from "./EditorDialogs";
import { EditorHeader } from "./EditorHeader";
import { EditorWorkspace } from "./EditorWorkspace";
import { ToolPanel } from "./ToolPanel";
import { ToolRail } from "./ToolRail";
import { EditImageSidebar } from "./panels/EditImageSidebar";
import { ColourSidebar } from "./panels/ColourSidebar";
import type { EditorShellProps, EditorTool } from "../model/types";

export function EditorShell({
  historyVersion,
  setUploadInputElement,
  setCanvasElement,
  setStageElement,
}: EditorShellProps) {
  const { tools, canvas, pages, background, handleDrop } = useEditor();
  const workspaceOpener = useRef<(workspaceId: string) => Promise<void>>(async () => {});
  const [featureSearch, setFeatureSearch] = useState("");
  const [closedCategory, setClosedCategory] = useState<SidebarCategoryId | null>(null);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [editImageOpen, setEditImageOpen] = useState(false);
  const [editImageMode, setEditImageMode] = useState<'edit' | 'colour'>('edit');
  const [colourSidebarOpen, setColourSidebarOpen] = useState(false);
  const [resizePanelOpen, setResizePanelOpen] = useState(false);
  const [backgroundPanelOpen, setBackgroundPanelOpen] = useState(false);
  const inferredCategory = getSidebarCategoryForTool(tools.active);
  const activeSidebarCategory = projectsOpen
    ? "projects"
    : resizePanelOpen ? "tools"
    : closedCategory === inferredCategory ? null : inferredCategory;
  const showEditorTools = canvas.hasDocument || pages.activeId !== null;
  const registerWorkspaceOpener = useCallback((opener: (workspaceId: string) => Promise<void>) => {
    workspaceOpener.current = opener;
  }, []);

  const setActiveSidebarCategory = (category: SidebarCategoryId | null) => {
    setBackgroundPanelOpen(false);
    setEditImageOpen(false);
    setColourSidebarOpen(false);
    setResizePanelOpen(false);
    if (category === null) {
      if (activeSidebarCategory === "projects") {
        setProjectsOpen(false);
        setClosedCategory(inferredCategory);
      }
      else setClosedCategory(inferredCategory);
      return;
    }
    setClosedCategory(null);
    setProjectsOpen(category === "projects");
  };

  const activateToolPanel = (tool: EditorTool) => {
    setBackgroundPanelOpen(false);
    setEditImageOpen(false);
    setColourSidebarOpen(false);
    setResizePanelOpen(false);
    setClosedCategory(null);
    setProjectsOpen(false);
    tools.setActive(tool);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    tools.setDraggingFile(event.dataTransfer?.types.includes("Files"));
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    if (event.currentTarget === event.target) tools.setDraggingFile(false);
  };
  

  return (
    <>
    <main
      className="editor-app"
      inert={background.isRemoving}
      aria-busy={background.isRemoving}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
       {canvas.hasDocument && (
        <EditorHeader
          featureSearch={featureSearch}
          setFeatureSearch={setFeatureSearch}
          onOpenResize={() => {
            setClosedCategory(null)
            setProjectsOpen(false)
            setEditImageOpen(false)
            setResizePanelOpen(true)
            tools.setActive("resize")
          }}
        />
      )}
      <input
        ref={setUploadInputElement}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          void tools.uploadFile(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <section className="editor-body">
        {showEditorTools && (
          <ToolRail
            activeCategory={editImageOpen || colourSidebarOpen || resizePanelOpen || backgroundPanelOpen ? null : activeSidebarCategory}
            setActiveCategory={setActiveSidebarCategory}
          />
        )}
        {showEditorTools && editImageOpen && canvas.selectedIsImage ? (
          <EditImageSidebar key={canvas.objects.indexOf(canvas.selected!)} mode={editImageMode} onClose={() => setEditImageOpen(false)} />
        ) : showEditorTools && colourSidebarOpen ? (
          <ColourSidebar onClose={() => setColourSidebarOpen(false)} />
        ) : showEditorTools && (backgroundPanelOpen || activeSidebarCategory) && (
          <ToolPanel
            activeCategory={backgroundPanelOpen ? "tools" : activeSidebarCategory!}
            onClose={() => {
              setBackgroundPanelOpen(false);
              setActiveSidebarCategory(null);
            }}
            onOpenWorkspace={(workspaceId) => {
              void workspaceOpener.current(workspaceId).catch((error: unknown) => {
                tools.setNotice(error instanceof Error ? error.message : "Workspace could not be opened.");
              });
            }}
          />
        )}
        <EditorWorkspace
          historyVersion={historyVersion}
          setCanvasElement={setCanvasElement}
          setStageElement={setStageElement}
          registerWorkspaceOpener={registerWorkspaceOpener}
          activateToolPanel={activateToolPanel}
          onEditImage={() => {
            setEditImageMode('edit')
            setColourSidebarOpen(false)
            setEditImageOpen(true)
          }}
          onOpenColour={() => {
            setEditImageMode('colour')
            setEditImageOpen(false)
            setColourSidebarOpen(true)
            setBackgroundPanelOpen(false)
            setResizePanelOpen(false)
            setProjectsOpen(false)
            setClosedCategory(null)
          }}
          onOpenBackground={() => {
            setBackgroundPanelOpen(true);
            setEditImageOpen(false);
            setColourSidebarOpen(false);
            setEditImageOpen(false);
            setResizePanelOpen(false);
            setProjectsOpen(false);
            setClosedCategory(null);
            tools.setActive("background");
          }}
        />
      </section>
      <EditorNotice />
      <ExportDialog />
      <PreviewDialog />
      <span className="visually-hidden" aria-live="polite">
        {historyVersion > 0 ? "Document updated" : ""}
      </span>
    </main>
    </>
  );
}
