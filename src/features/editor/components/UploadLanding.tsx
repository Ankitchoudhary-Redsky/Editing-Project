import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  Check,
  AtSign,
  BriefcaseBusiness,
  Camera,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  FolderOpen,
  GraduationCap,
  House,
  ImagePlus,
  LayoutTemplate,
  LoaderCircle,
  MessageCircle,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  RefreshCw,
  Search,
  Square,
  Share2,
  Trash2,
  Upload,
  UsersRound,
  Video,
  X,
} from "lucide-react";
import type { CanvasLibraryItem } from "../collaboration/canvasDocumentService";
import {
  SOCIAL_CANVAS_PRESETS,
  SOCIAL_PLATFORMS,
  SOCIAL_PRESET_CATEGORIES,
  type SocialCanvasPreset,
  type SocialPlatformId,
} from "../model/socialCanvasPresets";
import img1 from "../../../assets/logo.png";
import { TEMPLATE_CATEGORIES, useTemplateFeature } from "../../templates";
import { TemplatePreview } from "../../templates/components/TemplatePreview";

const HOME_TEMPLATE_SUBCATEGORIES = [
  "Presentation Templates",
  "Instagram Posts",
  "Instagram Stories",
  "Instagram Reels Covers",
  "YouTube Thumbnails",
  "YouTube Channel Banners",
  "Resume Templates",
  "Business Cards",
  "Portfolio Designs",
  "Academic Posters",
  "Technical Presentations",
  "Greeting Cards",
];

type HomeTemplateCategory = { id: string; categoryId: string; subcategory: string };

const HOME_TEMPLATE_CATEGORIES: HomeTemplateCategory[] = TEMPLATE_CATEGORIES.flatMap((category) =>
  category.subcategories
    .filter((subcategory) => HOME_TEMPLATE_SUBCATEGORIES.includes(subcategory))
    .map((subcategory) => ({
      id: `${category.id}:${subcategory}`,
      categoryId: category.id,
      subcategory,
    })),
);

const TEMPLATE_QUICK_FILTERS = [
  { id: "social-media", label: "Social media", icon: Share2 },
  { id: "video", label: "Video", icon: Video },
  { id: "business-professional", label: "Business", icon: BriefcaseBusiness },
  { id: "education-students", label: "Education", icon: GraduationCap },
];

type UploadLandingProps = {
  restoring: boolean;
  onUpload: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<string | null>;
  onUploadStart: () => void;
  onUploadFinish: () => void;
  libraryItems: CanvasLibraryItem[];
  libraryLoading: boolean;
  libraryError: string;
  onRefreshLibrary: (force?: boolean) => void;
  onDeleteDocument: (documentId: string, storageOnly: boolean) => Promise<void>;
  onOpenDocument: (documentId: string) => void;
  onCreateBlankCanvas: (width: number, height: number) => Promise<unknown>;
  openingDocumentId: string;
  initialView?: "upload" | "new" | "workspace";
  workspaceOnly?: boolean;
  onClose?: () => void;
};

export function UploadLanding({
  restoring,
  onUpload,
  onUploadStart,
  onUploadFinish,
  libraryItems,
  libraryLoading,
  libraryError,
  onRefreshLibrary,
  onDeleteDocument,
  onOpenDocument,
  onCreateBlankCanvas,
  openingDocumentId,
  initialView = "new",
  workspaceOnly = false,
  onClose,
}: UploadLandingProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const categoryRail = useRef<HTMLDivElement>(null);
  const templateRail = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLElement>(null);
  const homeTop = useRef<HTMLElement>(null);
  const blankCanvasSection = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingDocumentId, setDeletingDocumentId] = useState("");
  const [recentPageIndexes, setRecentPageIndexes] = useState<Record<string, number>>({});
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [view, setView] = useState<"upload" | "new" | "workspace">(initialView);
  const [activeSideNav, setActiveSideNav] = useState<"create" | "home" | "templates" | null>("home");
  const [search, setSearch] = useState("");
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [creatingCanvas, setCreatingCanvas] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatformId | null>(null);
  const [presetSearch, setPresetSearch] = useState("");
  const [customWidth, setCustomWidth] = useState("1200");
  const [customHeight, setCustomHeight] = useState("800");
  const [customUnit, setCustomUnit] = useState<"px" | "in" | "cm">("px");
  const [visibleTemplateCount, setVisibleTemplateCount] = useState(10);
  const [showAllHomeCategories, setShowAllHomeCategories] = useState(false);
  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState<{ categoryId: string; subcategory: string } | null>(null);
  const [templateBrowseCategory, setTemplateBrowseCategory] = useState<string | null>(null);
  const { templates, loading: templatesLoading, applyTemplateToNewCanvas, busy: templateBusy } = useTemplateFeature();

  useEffect(() => {
    if (!workspaceOnly && view === "new") void onRefreshLibrary();
  }, [onRefreshLibrary, view, workspaceOnly]);

  const platformIcon = {
    message: MessageCircle,
    camera: Camera,
    play: CirclePlay,
    at: AtSign,
    users: UsersRound,
    briefcase: BriefcaseBusiness,
  };

  const createCanvas = async (width: number, height: number) => {
    setSelectedPlatform(null);
    setCreatingCanvas(true);
    setError("");
    try {
      await onCreateBlankCanvas(width, height);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "The blank canvas could not be created.");
    } finally {
      setCreatingCanvas(false);
    }
  };

  const filteredPresets = selectedPlatform
    ? SOCIAL_CANVAS_PRESETS.filter((item) => item.platformId === selectedPlatform
      && `${item.name} ${item.category}`.toLowerCase().includes(presetSearch.trim().toLowerCase()))
    : [];

  const customDimensions = (value: string) => {
    const number = Number(value);
    const multiplier = customUnit === "in" ? 96 : customUnit === "cm" ? 96 / 2.54 : 1;
    return Math.round(number * multiplier);
  };
  const customWidthPx = customDimensions(customWidth);
  const customHeightPx = customDimensions(customHeight);
  const customSizeValid = Number.isFinite(customWidthPx) && Number.isFinite(customHeightPx)
    && customWidthPx >= 1 && customHeightPx >= 1
    && customWidthPx <= 8192 && customHeightPx <= 8192
    && customWidthPx * customHeightPx <= 40_000_000;

  const createPresetCanvas = (item: SocialCanvasPreset) => {
    void createCanvas(item.width, item.height);
  };

  const deleteRecentItem = async (item: CanvasLibraryItem) => {
    if (deletingDocumentId) return;
    const name = item.name || "Untitled design";
    if (!window.confirm(`Permanently delete "${name}" and its stored image?`)) return;
    setDeletingDocumentId(item.id);
    setDeleteError("");
    try {
      await onDeleteDocument(item.id, Boolean(item.storageOnly));
    } catch (deleteFailure) {
      setDeleteError(deleteFailure instanceof Error ? deleteFailure.message : "The design could not be deleted.");
      void onRefreshLibrary(true);
    } finally {
      setDeletingDocumentId("");
    }
  };

  const navigateSide = (destination: "home" | "templates") => {
    setActiveSideNav(destination);
    setView("new");
    setSelectedPlatform(null);
    if (destination === "templates") {
      setSelectedTemplateCategory(null);
      setTemplateBrowseCategory(null);
    }
    requestAnimationFrame(() => {
      const target = destination === "templates" ? pickerRef.current : homeTop.current;
      if (destination === "templates") {
        pickerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      }
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const navigateToTemplateCategory = (category: HomeTemplateCategory) => {
    setActiveSideNav("templates");
    setView("new");
    setSelectedPlatform(null);
    setTemplateBrowseCategory(null);
    setSelectedTemplateCategory(category);
    requestAnimationFrame(() => pickerRef.current?.scrollTo({ top: 0, behavior: "smooth" }));
  };


  const matchingItems = libraryItems.filter((item) =>
    `${item.name} ${item.storage_path}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const getLibraryPreviewUrl = (item: CanvasLibraryItem) =>
    item.imageUrl || templates.find((template) => template.name === item.name)?.thumbnail || "";
  const homeSearch = search.trim().toLowerCase();
  const matchingTemplates = templates.filter((template) => {
    const matchesQuickFilter = !templateBrowseCategory || (templateBrowseCategory === "video"
      ? template.category === "social-media" && /youtube|reels|video/i.test(`${template.name} ${template.subcategory ?? ""}`)
      : template.category === templateBrowseCategory);
    return `${template.name} ${template.orientation}`.toLowerCase().includes(homeSearch)
      && matchesQuickFilter
      && (!selectedTemplateCategory || (
        template.category === selectedTemplateCategory.categoryId
        && template.subcategory === selectedTemplateCategory.subcategory
      ));
  });
  const visibleHomeTemplateCategories = HOME_TEMPLATE_CATEGORIES.filter((category) =>
    !homeSearch
    || category.subcategory.toLowerCase().includes(homeSearch)
    || templates.some((template) =>
      template.category === category.categoryId
      && template.subcategory === category.subcategory
      && `${template.name} ${template.orientation}`.toLowerCase().includes(homeSearch),
    ),
  );
  const recentItems = libraryItems
    .filter((item) => `${item.name} ${item.storage_path}`.toLowerCase().includes(homeSearch))
    .slice(0, 5);
  const matchingPlatforms = SOCIAL_PLATFORMS.filter((platform) =>
    `${platform.name} ${platform.description}`.toLowerCase().includes(homeSearch),
  );

  const upload = async (file?: File) => {
    if (!file || restoring || busy) return;
    setError("");
    setProgress(0);
    setBusy(true);
    onUploadStart();
    try {
      const result = await onUpload(file, setProgress);
      if (result) {
        setError(result);
        setProgress(0);
        return;
      }
      setProgress(100);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "The image could not be opened.",
      );
      setProgress(0);
    } finally {
      setBusy(false);
      onUploadFinish();
    }
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    void upload(event.dataTransfer.files[0]);
  };

  const closeUploadModal = () => {
    setUploadModalOpen(false);
    setActiveSideNav(view === "new" ? "home" : null);
  };

  return (
    <section
      className={`upload-landing${!workspaceOnly && view === "workspace" ? " workspace-page" : ""}`}
      aria-label="Start editing"
    >
      <header className="upload-landing-header">
        <div className="upload-brand-mark">
                  <img src={img1} alt="Logo" width="35" height="35" />
                </div>
        <span className="brand-name">e<span>studio</span></span>
        {/* <span className="upload-local-label">LOCAL IMAGE EDITOR</span> */}
        {onClose && (
          <button
            type="button"
            className="workspace-dialog-close"
            onClick={onClose}
            aria-label="Close workspace"
            title="Close workspace"
          >
            <X size={19} />
          </button>
        )}
      </header>
      {!workspaceOnly && (
        <input
          ref={fileInput}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            void upload(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      )}
      <div className={`upload-landing-main${!workspaceOnly ? " has-side-nav" : ""}${activeSideNav === "templates" && view === "new" ? " template-browse-main" : ""}`}>
        {!workspaceOnly && (
          <nav className="landing-side-nav" aria-label="Main navigation">
            <button type="button" className={activeSideNav === "create" ? "active" : ""} aria-haspopup="dialog" onClick={() => {
              setActiveSideNav("create");
              setUploadModalOpen(true);
            }}>
              <span><Plus size={19} /></span><small>Create</small>
            </button>
            <button type="button" className={activeSideNav === "home" ? "active" : ""} aria-current={activeSideNav === "home" ? "page" : undefined} onClick={() => navigateSide("home")}>
              <span><House size={18} /></span><small>Home</small>
            </button>
            <button type="button" className={activeSideNav === "templates" ? "active" : ""} aria-current={activeSideNav === "templates" ? "page" : undefined} onClick={() => navigateSide("templates")}>
              <span><LayoutTemplate size={18} /></span><small>Templates</small>
            </button>
            <div className="landing-side-profile" role="img" aria-label="Account profile: AR" title="Account profile">AR</div>
          </nav>
        )}
        {!workspaceOnly && view === "upload" ? (
          <div
            className={`upload-dropzone${dragging ? " is-dragging" : ""}${busy ? " is-loading" : ""}`}
            onDragEnter={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              event.stopPropagation();
              if (event.currentTarget === event.target) setDragging(false);
            }}
            onDrop={handleDrop}
          >
            <div className="upload-art" aria-hidden="true">
              {busy && progress >= 100 ? (
                <Check size={30} />
              ) : busy ? (
                <LoaderCircle className="upload-spinner" size={30} />
              ) : (
                <ImagePlus size={30} strokeWidth={1.5} />
              )}
            </div>
            <span className="upload-eyebrow">A new canvas</span>
            <h1>
              {restoring
                ? "Opening shared document"
                : busy
                  ? "Preparing your image"
                  : dragging
                    ? "Drop to open your image"
                    : "Start with a photo"}
            </h1>
            <p className="upload-description">
              {restoring
                ? "Loading the original image and saved canvas…"
                : busy
                  ? "Reading and preparing the image on this device."
                  : "Bring an image into the studio, then make it yours."}
            </p>

            {busy ? (
              <div
                className="upload-progress-block"
                role="status"
                aria-live="polite"
              >
                <div className="upload-progress-label">
                  <span>
                    {progress >= 100 ? "Image ready" : "Loading image"}
                  </span>
                  <strong>{progress}%</strong>
                </div>
                <div
                  className="upload-progress-track"
                  role="progressbar"
                  aria-label="Image loading progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                >
                  <span style={{ width: `${progress}%` }} />
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="upload-primary-button"
                  disabled={restoring}
                  onClick={() => fileInput.current?.click()}
                >
                  <Upload size={17} /> Choose an image
                </button>
                <span className="upload-drop-hint">
                  or drop it anywhere in this frame
                </span>
              </>
            )}

            {error && (
              <p className="upload-error" role="alert">
                {error}
              </p>
            )}
            <div className="upload-file-meta">
              <span>PNG</span>
              <i />
              <span>JPG</span>
              <i />
              <span>WEBP</span>
              <i />
              <span>UP TO 30 MB</span>
            </div>
          </div>
        ) : !workspaceOnly && view === "new" ? (
          <section className={`new-canvas-picker${activeSideNav === "templates" ? " template-browse-view" : ""}${selectedTemplateCategory ? " category-filtered" : ""}`} aria-label={activeSideNav === "templates" ? "Browse templates" : "Create a new canvas"} ref={pickerRef}>
            <header className="new-home-hero" ref={homeTop}>
              <span className="upload-eyebrow">{activeSideNav === "templates" ? "Your creative templates" : "Your creative workspace"}</span>
              <h1>What will you create <em>today?</em></h1>
              <p>Start with a canvas, pick a format, or continue where you left off.</p>
              <div className="template-search-row">
                <label className="new-home-search">
                  <Search size={19} aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={activeSideNav === "templates" ? "Search templates" : "Search templates, formats, and designs"}
                    aria-label={activeSideNav === "templates" ? "Search templates" : "Search templates, formats, and designs"}
                  />
                </label>
                {activeSideNav === "templates" && selectedTemplateCategory && (
                  <button type="button" className="template-category-back" aria-label="Back to categories" title="Back to categories" onClick={() => setSelectedTemplateCategory(null)}>
                    <X size={17} />
                  </button>
                )}
              </div>
            </header>

            {activeSideNav === "templates" && !selectedTemplateCategory && (
              <nav className="template-browse-filters" aria-label="Filter templates by type">
                {TEMPLATE_QUICK_FILTERS.map(({ id, label, icon: Icon }) => (
                  <button
                    type="button"
                    key={id}
                    className={templateBrowseCategory === id ? "active" : ""}
                    aria-pressed={templateBrowseCategory === id}
                    onClick={() => {
                      setTemplateBrowseCategory(templateBrowseCategory === id ? null : id);
                      setSelectedTemplateCategory(null);
                    }}
                  >
                    <Icon size={16} aria-hidden="true" /> {label}
                  </button>
                ))}
              </nav>
            )}

            <section className="social-presets-section" aria-labelledby="social-presets-title">
              <div className="social-presets-heading">
                <div>
                  <span className="upload-eyebrow">Quick start</span>
                  <h2 id="social-presets-title">Create for a platform</h2>
                </div>
              </div>
              <div className="social-platform-grid">
                {matchingPlatforms.map((platform) => {
                  const Icon = platformIcon[platform.icon];
                  return (
                    <button
                      type="button"
                      key={platform.id}
                      className={`social-platform-card social-platform-${platform.id}`}
                      onClick={() => {
                        setPresetSearch("");
                        setSelectedPlatform(platform.id);
                      }}
                      aria-label={`Browse ${platform.name} canvas presets`}
                    >
                      <span className="social-platform-orb"><Icon size={22} strokeWidth={1.8} /></span>
                      <strong>{platform.name}</strong>
                      <small>{platform.description}</small>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="blank-canvas-option" aria-labelledby="blank-canvas-title" ref={blankCanvasSection}>
              <div className="blank-canvas-copy">
                <div className="blank-canvas-icon" aria-hidden="true">
                  {orientation === "landscape"
                    ? <RectangleHorizontal size={23} />
                    : <RectangleVertical size={23} />}
                </div>
                <div>
                  <h2 id="blank-canvas-title">Blank canvas</h2>
                  <p>{orientation === "landscape" ? "1200 × 800 · Landscape" : "800 × 1200 · Portrait"}</p>
                </div>
              </div>
              <div className="orientation-control" role="group" aria-label="Blank canvas orientation">
                <button
                  type="button"
                  className={orientation === "landscape" ? "active" : ""}
                  aria-pressed={orientation === "landscape"}
                  onClick={() => setOrientation("landscape")}
                  title="Landscape canvas"
                ><RectangleHorizontal size={16} /><span>Landscape</span></button>
                <button
                  type="button"
                  className={orientation === "portrait" ? "active" : ""}
                  aria-pressed={orientation === "portrait"}
                  onClick={() => setOrientation("portrait")}
                  title="Portrait canvas"
                ><RectangleVertical size={16} /><span>Portrait</span></button>
              </div>
              <button
                type="button"
                className="blank-canvas-create"
                disabled={creatingCanvas}
                onClick={() => {
                  const dimensions = orientation === "landscape"
                    ? { width: 1200, height: 800 }
                    : { width: 800, height: 1200 };
                  void createCanvas(dimensions.width, dimensions.height);
                }}
              >
                {creatingCanvas ? <LoaderCircle size={16} className="upload-spinner" /> : <ImagePlus size={16} />}
                Create blank canvas
              </button>
            </section>

            <section className="new-home-recents" aria-labelledby="recent-designs-title">
              <div className="home-section-heading">
                <div>
                  <span className="upload-eyebrow">Pick up where you left off</span>
                  <h2 id="recent-designs-title">Continue designing</h2>
                </div>
                {libraryItems.length > 5 && (
                  <button type="button" className="home-see-all" onClick={() => {
                    setSearch("");
                    setView("workspace");
                    void onRefreshLibrary();
                  }}>See all</button>
                )}
              </div>
              {recentItems.length ? (
                <div className="home-recent-grid">
                  {recentItems.map((item) => {
                    const previewUrl = getLibraryPreviewUrl(item);
                    const pagePreviews = item.pagePreviews?.length ? item.pagePreviews : [previewUrl];
                    console.log("pagePreviews", pagePreviews, recentPageIndexes[item.id], item.id);
                    const pageIndex = Math.min(recentPageIndexes[item.id] ?? 0, pagePreviews.length - 1);
                    return (
                      <article className="home-recent-card" key={item.id}>
                        <button
                          type="button"
                          className="home-recent-open"
                          onClick={() => onOpenDocument(item.pageDocumentIds?.[pageIndex] ?? item.id)}
                          disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                          title={`Open ${item.name || "Untitled design"}`}
                        >
                          <span className="home-recent-preview">
                            {pagePreviews[pageIndex]
                              ? <img src={pagePreviews[pageIndex]} alt="" />
                              : <ImagePlus size={27} aria-hidden="true" />}
                            {openingDocumentId === item.id && <LoaderCircle size={19} className="upload-spinner" />}
                          </span>
                          <strong>{item.name || "Untitled design"}</strong>
                          <small>Edited {new Date(item.updated_at).toLocaleDateString()}</small>
                        </button>
                        {pagePreviews.length > 1 && (
                          <div className="home-recent-carousel-controls" aria-label={`Pages for ${item.name || "Untitled design"}`}>
                            <button
                              type="button"
                              aria-label="Previous page"
                              title="Previous page"
                              disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                              onClick={() => setRecentPageIndexes((current) => ({
                                ...current,
                                [item.id]: (pageIndex - 1 + pagePreviews.length) % pagePreviews.length,
                              }))}
                            ><ChevronLeft size={12} /></button>
                            <span aria-live="polite">{pageIndex + 1} of {pagePreviews.length}</span>
                            <button
                              type="button"
                              aria-label="Next page"
                              title="Next page"
                              disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                              onClick={() => setRecentPageIndexes((current) => ({
                                ...current,
                                [item.id]: (pageIndex + 1) % pagePreviews.length,
                              }))}
                            ><ChevronRight size={12} /></button>
                          </div>
                        )}
                        <button
                          type="button"
                          className="home-recent-delete"
                          aria-label={`Delete ${item.name || "Untitled design"}`}
                          title="Delete design and stored image"
                          disabled={Boolean(deletingDocumentId) || Boolean(openingDocumentId)}
                          onClick={() => void deleteRecentItem(item)}
                        >
                          {deletingDocumentId === item.id
                            ? <LoaderCircle size={16} className="upload-spinner" />
                            : <Trash2 size={16} />}
                        </button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="home-recent-empty">
                  {homeSearch ? "No recent designs match your search." : "Your recent designs will appear here."}
                </p>
              )}
              {deleteError && <p className="workspace-library-warning" role="alert">{deleteError}</p>}
            </section>

            {error && <p className="workspace-library-warning" role="alert">{error}</p>}

            {selectedPlatform && (() => {
              const platform = SOCIAL_PLATFORMS.find((item) => item.id === selectedPlatform);
              if (!platform) return null;
              const Icon = platformIcon[platform.icon];
              return (
                <div className="social-preset-backdrop" role="presentation" onMouseDown={(event) => {
                  if (event.target === event.currentTarget) setSelectedPlatform(null);
                }}>
                  <section className="social-preset-dialog" role="dialog" aria-modal="true" aria-labelledby="social-preset-title">
                    <header className="social-preset-dialog-header">
                      <div className={`social-platform-orb social-platform-orb-${platform.id}`}><Icon size={21} /></div>
                      <div><span className="upload-eyebrow">Canvas presets</span><h2 id="social-preset-title">{platform.name}</h2></div>
                      <button type="button" className="social-preset-close" onClick={() => setSelectedPlatform(null)} aria-label="Close presets"><X size={19} /></button>
                    </header>
                    <label className="social-preset-search">
                      <Search size={16} />
                      <input autoFocus value={presetSearch} onChange={(event) => setPresetSearch(event.target.value)} placeholder="Search canvas types" aria-label="Search canvas presets" />
                    </label>
                    <div className="social-preset-content">
                      {SOCIAL_PRESET_CATEGORIES.map((category) => {
                        const items = filteredPresets.filter((item) => item.category === category);
                        if (!items.length) return null;
                        return (
                          <section className="social-preset-category" key={category}>
                            <h3>{category}</h3>
                            <div className="social-preset-grid">
                              {items.map((item) => (
                                <button type="button" className="social-preset-card" key={item.id} disabled={creatingCanvas} onClick={() => createPresetCanvas(item)} title={`Create ${item.name}, ${item.width} by ${item.height} pixels`}>
                                  <span className="social-preset-preview-wrap">
                                    <span className="social-preset-preview" style={{ aspectRatio: `${item.width} / ${item.height}` }}>
                                      {item.width === item.height
                                        ? <Square className="social-preset-shape-icon" size={22} strokeWidth={1.5} aria-hidden="true" />
                                        : item.width > item.height
                                          ? <RectangleHorizontal className="social-preset-shape-icon" size={22} strokeWidth={1.5} aria-hidden="true" />
                                          : <RectangleVertical className="social-preset-shape-icon" size={22} strokeWidth={1.5} aria-hidden="true" />}
                                      {item.safeArea && <span className="social-preset-safe-area" style={{ width: `${item.safeArea.width / item.width * 100}%`, height: `${item.safeArea.height / item.height * 100}%` }} />}
                                    </span>
                                  </span>
                                  <span className="social-preset-card-copy">
                                    <strong>{item.name}</strong>
                                    <span>{item.width} × {item.height} px <i>·</i> {item.aspectRatio}</span>
                                    <small>{item.specification === "official-guidance" ? "Platform guidance" : "Recommended size"}</small>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </section>
                        );
                      })}
                      {filteredPresets.length === 0 && <p className="social-preset-empty">No presets match “{presetSearch}”.</p>}
                      {selectedPlatform === "youtube" && filteredPresets.some((item) => item.safeArea) && (
                        <p className="social-safe-area-note">YouTube banner preview marks the central 1546 × 423 px safe area that remains visible across devices.</p>
                      )}
                      <section className="social-custom-size">
                        <div><h3>Custom size</h3><p>Set an exact canvas size in pixels, inches, or centimeters.</p></div>
                        <div className="social-custom-controls">
                          <label>Width<input type="number" min="1" max={customUnit === "px" ? 8192 : 8192 / (customUnit === "in" ? 96 : 96 / 2.54)} value={customWidth} onChange={(event) => setCustomWidth(event.target.value)} /></label>
                          <label>Height<input type="number" min="1" max={customUnit === "px" ? 8192 : 8192 / (customUnit === "in" ? 96 : 96 / 2.54)} value={customHeight} onChange={(event) => setCustomHeight(event.target.value)} /></label>
                          <label>Unit<select value={customUnit} onChange={(event) => setCustomUnit(event.target.value as "px" | "in" | "cm")}><option value="px">px</option><option value="in">in</option><option value="cm">cm</option></select></label>
                          <button type="button" className="blank-canvas-create" disabled={!customSizeValid || creatingCanvas} onClick={() => void createCanvas(customWidthPx, customHeightPx)}><ImagePlus size={16} /> Create canvas</button>
                        </div>
                        {!customSizeValid && <p className="social-custom-error" role="alert">Use positive dimensions up to 8,192 px per side and 40 million pixels total.</p>}
                        <small className="social-custom-conversion">Creates {customWidthPx || 0} × {customHeightPx || 0} px</small>
                      </section>
                    </div>
                  </section>
                </div>
              );
            })()}

            <div className="template-picker-heading">
              <div>
                {activeSideNav !== "templates" && <span className="upload-eyebrow">Ready-made starting points</span>}
                <h2>{selectedTemplateCategory?.subcategory ?? "Templates for you"}</h2>
              </div>
              <div className="home-template-actions">
                {templateBusy && <span role="status"><LoaderCircle size={15} className="upload-spinner" /> Opening</span>}
                {!selectedTemplateCategory && matchingTemplates.length > 10 && (
                  <button
                    type="button"
                    className="home-see-all"
                    onClick={() => setVisibleTemplateCount((count) => count >= matchingTemplates.length ? 10 : matchingTemplates.length)}
                  >
                    {visibleTemplateCount >= matchingTemplates.length ? "See less" : "See all"}
                  </button>
                )}
                <div className="home-category-controls">
                  <button type="button" aria-label="Scroll templates left" title="Scroll templates left" onClick={() => templateRail.current?.scrollBy({ left: -420, behavior: "smooth" })}>
                    <ChevronLeft size={18} />
                  </button>
                  <button type="button" aria-label="Scroll templates right" title="Scroll templates right" onClick={() => templateRail.current?.scrollBy({ left: 420, behavior: "smooth" })}>
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </div>
            {(templateError || error) && <p className="workspace-library-warning" role="alert">{templateError || error}</p>}
            {templatesLoading ? (
              <div className="workspace-library-message" role="status"><LoaderCircle size={20} className="upload-spinner" /><span>Loading templates…</span></div>
            ) : matchingTemplates.length === 0 ? (
              <div className="workspace-library-message">No templates match this search.</div>
            ) : (
              <div className={`new-template-grid${visibleTemplateCount > 10 ? " expanded" : ""}`} ref={templateRail}>
                {matchingTemplates.slice(0, selectedTemplateCategory ? matchingTemplates.length : visibleTemplateCount).map((template) => (
                  <button
                    type="button"
                    key={template.id}
                    className="new-template-card"
                    disabled={templateBusy || creatingCanvas}
                    onClick={() => {
                      setTemplateError("");
                      void applyTemplateToNewCanvas(template).then((applied) => {
                        if (!applied) setTemplateError("This template could not be opened.");
                      });
                    }}
                    title={`Create a new canvas from ${template.name}`}
                  >
                    <TemplatePreview template={template} />
                    <span><strong>{template.name}</strong><small>{template.orientation} · {template.width} × {template.height}</small></span>
                  </button>
                ))}
              </div>
            )}
            {!selectedTemplateCategory && <section className="home-categories" aria-labelledby="home-categories-title">
              <div className="home-section-heading">
                <div>
                  <span className="upload-eyebrow">Find a starting point</span>
                  <h2 id="home-categories-title">Browse template categories</h2>
                </div>
                <div className="home-category-heading-actions">
                  {(showAllHomeCategories || visibleHomeTemplateCategories.length > 6) && (
                    <button
                      type="button"
                      className="home-see-all"
                      aria-expanded={showAllHomeCategories}
                      onClick={() => setShowAllHomeCategories((showAll) => !showAll)}
                    >
                      {showAllHomeCategories ? "See less" : "See all"}
                    </button>
                  )}
                  {!showAllHomeCategories && (
                    <div className="home-category-controls">
                      <button type="button" aria-label="Scroll categories left" title="Scroll categories left" onClick={() => categoryRail.current?.scrollBy({ left: -280, behavior: "smooth" })}>
                        <ChevronLeft size={18} />
                      </button>
                      <button type="button" aria-label="Scroll categories right" title="Scroll categories right" onClick={() => categoryRail.current?.scrollBy({ left: 280, behavior: "smooth" })}>
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className={`home-category-track${showAllHomeCategories ? " expanded" : ""}`} ref={categoryRail}>
                {visibleHomeTemplateCategories.map((category, index) => {
                  const preview = templates.find((template) =>
                    template.category === category.categoryId && template.subcategory === category.subcategory,
                  );
                  return (
                    <button
                      type="button"
                      key={category.id}
                      className={`home-category-card home-category-tone-${index % 6}`}
                      onClick={() => navigateToTemplateCategory(category)}
                    >
                      <span className="home-category-name">{category.subcategory}</span>
                      <span className="home-category-art">
                        {preview
                          ? <img src={preview.thumbnail} alt="" loading="lazy" />
                          : <ImagePlus size={23} aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
              {homeSearch && visibleHomeTemplateCategories.length === 0 && (
                <p className="home-recent-empty">No template categories match your search.</p>
              )}
            </section>}
          </section>
        ) : (
          <section
            className="workspace-library"
            aria-label="Saved image workspace"
          >
            <header className="workspace-library-heading">
              <div>
                <span className="upload-eyebrow">Your saved images</span>
                <h1>Workspace</h1>
              </div>
              <button
                type="button"
                className="workspace-refresh"
                title="Refresh saved images"
                aria-label="Refresh saved images"
                onClick={() => onRefreshLibrary(true)}
                disabled={libraryLoading}
              >
                <RefreshCw
                  size={16}
                  className={libraryLoading ? "spinning" : ""}
                />
              </button>
            </header>
            <label className="workspace-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search images or storage paths"
                aria-label="Search saved images"
              />
            </label>
            {libraryError && libraryItems.length === 0 ? (
              <div className="workspace-library-message" role="status">
                <strong>Workspace unavailable</strong>
                <span>{libraryError}</span>
              </div>
            ) : libraryLoading && libraryItems.length === 0 ? (
              <div className="workspace-library-message" role="status">
                <LoaderCircle size={20} className="upload-spinner" />
                <span>Loading saved images…</span>
              </div>
            ) : matchingItems.length === 0 ? (
              <div className="workspace-library-message">
                <FolderOpen size={25} />
                <strong>
                  {search ? "No matching images" : "No saved images yet"}
                </strong>
                <span>
                  {search
                    ? "Try a different name or path."
                    : "Upload an image to add it to this workspace."}
                </span>
              </div>
            ) : (
              <div className="workspace-image-grid">
                {libraryError && libraryItems.length > 0 && (
                  <p className="workspace-library-warning" role="status">
                    {libraryError}
                  </p>
                )}
                {matchingItems.map((item) => {
                  const previewUrl = getLibraryPreviewUrl(item);
                  return (
                    <button
                      type="button"
                      className={`workspace-image-item${openingDocumentId === item.id ? " opening" : ""}`}
                      key={item.id}
                      onClick={() => onOpenDocument(item.id)}
                      disabled={Boolean(openingDocumentId)}
                      title={`Open ${item.name}`}
                    >
                      <span className="workspace-image-preview">
                        {previewUrl
                          ? <img src={previewUrl} alt="" loading="lazy" />
                          : <ImagePlus size={24} aria-hidden="true" />}
                        {openingDocumentId === item.id && (
                          <span className="workspace-image-opening">
                            <LoaderCircle size={18} />
                          </span>
                        )}
                      </span>
                      <span className="workspace-image-meta">
                        <strong>{item.name || "Untitled image"}</strong>
                        <small className="workspace-image-path">
                          {item.storage_bucket}/{item.storage_path}
                        </small>
                        {item.storageOnly && (
                          <small className="workspace-storage-only-label">
                            Original only · saved edits unavailable
                          </small>
                        )}
                        <small>
                          Updated {new Date(item.updated_at).toLocaleDateString()}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {!workspaceOnly && view === "upload" && (
          <p className="upload-privacy-note">
            Local drafts stay in this browser. Shared originals use your
            Supabase Storage bucket.
          </p>
        )}
      </div>
      <footer className={`upload-landing-footer${!workspaceOnly ? " has-side-nav" : ""}`}>
        <span>PHOTO EDITING STUDIO</span>
        <span>Make room for a little imagination.</span>
      </footer>
      {uploadModalOpen && !workspaceOnly && (
        <div
          className="modal-backdrop upload-start-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeUploadModal();
            }
          }}
        >
          <section
            className={`upload-dropzone upload-start-modal${dragging ? " is-dragging" : ""}${busy ? " is-loading" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-modal-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") closeUploadModal();
            }}
            onDragEnter={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              event.stopPropagation();
              if (event.currentTarget === event.target) setDragging(false);
            }}
            onDrop={handleDrop}
          >
            <button
              type="button"
              className="upload-modal-close"
              autoFocus
              aria-label="Close upload dialog"
              title="Close"
              onClick={closeUploadModal}
            >
              <X size={19} />
            </button>
            <div className="upload-art" aria-hidden="true">
              {busy && progress >= 100 ? <Check size={30} /> : busy ? <LoaderCircle className="upload-spinner" size={30} /> : <ImagePlus size={30} strokeWidth={1.5} />}
            </div>
            <span className="upload-eyebrow">A new canvas</span>
            <h1 id="upload-modal-title">
              {restoring ? "Opening shared document" : busy ? "Preparing your image" : dragging ? "Drop to open your image" : "Start with a photo"}
            </h1>
            <p className="upload-description">
              {restoring ? "Loading the original image and saved canvas…" : busy ? "Reading and preparing the image on this device." : "Bring an image into the studio, then make it yours."}
            </p>
            {busy ? (
              <div className="upload-progress-block" role="status" aria-live="polite">
                <div className="upload-progress-label"><span>{progress >= 100 ? "Image ready" : "Loading image"}</span><strong>{progress}%</strong></div>
                <div className="upload-progress-track" role="progressbar" aria-label="Image loading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
              </div>
            ) : (
              <>
                <button type="button" className="upload-primary-button" disabled={restoring} onClick={() => fileInput.current?.click()}>
                  <Upload size={17} /> Choose an image
                </button>
                <span className="upload-drop-hint">or drop it anywhere in this frame</span>
              </>
            )}
            {error && <p className="upload-error" role="alert">{error}</p>}
            <div className="upload-file-meta"><span>PNG</span><i /><span>JPG</span><i /><span>WEBP</span><i /><span>UP TO 30 MB</span></div>
          </section>
        </div>
      )}
    </section>
  );
}
