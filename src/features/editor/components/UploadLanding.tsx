import { useRef, useState, type DragEvent } from "react";
import {
  Check,
  AtSign,
  BriefcaseBusiness,
  Camera,
  CirclePlay,
  FolderOpen,
  ImagePlus,
  LoaderCircle,
  MessageCircle,
  RectangleHorizontal,
  RectangleVertical,
  RefreshCw,
  Search,
  Upload,
  UsersRound,
  X,
} from "lucide-react";
import type { CanvasLibraryItem } from "../collaboration/canvasDocumentService";
import { getCanvasAssetSignedUrl } from "../collaboration/canvasStorageService";
import {
  SOCIAL_CANVAS_PRESETS,
  SOCIAL_PLATFORMS,
  SOCIAL_PRESET_CATEGORIES,
  type SocialCanvasPreset,
  type SocialPlatformId,
} from "../model/socialCanvasPresets";
import img1 from "../../../assets/logo.png";
import { useTemplateFeature } from "../../templates";
import { TemplatePreview } from "../../templates/components/TemplatePreview";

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
  onOpenDocument,
  onCreateBlankCanvas,
  openingDocumentId,
  initialView = "new",
  workspaceOnly = false,
  onClose,
}: UploadLandingProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"upload" | "new" | "workspace">(initialView);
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
  const { templates, loading: templatesLoading, applyTemplateToNewCanvas, busy: templateBusy } = useTemplateFeature();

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


  const matchingItems = libraryItems.filter((item) =>
    `${item.name} ${item.storage_path}`
      .toLowerCase()
      .includes(search.toLowerCase()),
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

  return (
    <section className="upload-landing" aria-label="Start editing">
      <header className="upload-landing-header">
        <div className="upload-brand-mark">
                  <img src={img1} alt="Logo" width="35" height="35" />
                </div>
        <span className="brand-name">e<span>studio</span></span>
        <span className="upload-local-label">LOCAL IMAGE EDITOR</span>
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
      <div className="upload-landing-main">
        {!workspaceOnly && (
          <nav className="workspace-tabs" aria-label="Start options">
            <button
              type="button"
              className={view === "upload" ? "active" : ""}
              aria-pressed={view === "upload"}
              onClick={() => setView("upload")}
            >
              <Upload size={15} /> Upload
            </button>
            <button
              type="button"
              className={view === "new" ? "active" : ""}
              aria-pressed={view === "new"}
              onClick={() => {
                setError("");
                setTemplateError("");
                setView("new");
              }}
            >
              <ImagePlus size={15} /> New canvas
            </button>
            <button
              type="button"
              className={view === "workspace" ? "active" : ""}
              aria-pressed={view === "workspace"}
              onClick={() => {
                setView("workspace");
                void onRefreshLibrary();
              }}
            >
              <FolderOpen size={15} /> Workspace
              {libraryItems.length > 0 && <span>{libraryItems.length}</span>}
            </button>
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
          <section className="new-canvas-picker" aria-label="Create a new canvas">
            <header className="new-canvas-heading">
              <div>
                <span className="upload-eyebrow">A fresh start</span>
                <h1>Choose a canvas</h1>
                <p>Start with a blank page or an editable template.</p>
              </div>
            </header>

            <section className="blank-canvas-option" aria-labelledby="blank-canvas-title">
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

            <section className="social-presets-section" aria-labelledby="social-presets-title">
              <div className="social-presets-heading">
                <div>
                  <span className="upload-eyebrow">Sized for your next post</span>
                  <h2 id="social-presets-title">Social media</h2>
                </div>
              </div>
              <div className="social-platform-grid">
                {SOCIAL_PLATFORMS.map((platform) => {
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
              <div><span className="upload-eyebrow">Ready-made starting points</span><h2>Templates</h2></div>
              {templateBusy && <span role="status"><LoaderCircle size={15} className="upload-spinner" /> Opening</span>}
            </div>
            {(templateError || error) && <p className="workspace-library-warning" role="alert">{templateError || error}</p>}
            {templatesLoading ? (
              <div className="workspace-library-message" role="status"><LoaderCircle size={20} className="upload-spinner" /><span>Loading templates…</span></div>
            ) : (
              <div className="new-template-grid">
                {templates.slice(0, visibleTemplateCount).map((template) => (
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
            {!templatesLoading && templates.length > 10 && (
              <button
                type="button"
                className="template-show-more"
                onClick={() => setVisibleTemplateCount((count) => count >= templates.length ? 10 : Math.min(count + 10, templates.length))}
              >
                {visibleTemplateCount >= templates.length ? "See less" : "See more"}
              </button>
            )}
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
                {matchingItems.map((item) => (
                  <button
                    type="button"
                    className={`workspace-image-item${openingDocumentId === item.id ? " opening" : ""}`}
                    key={item.id}
                    onClick={() => onOpenDocument(item.id)}
                    disabled={Boolean(openingDocumentId)}
                    title={`Open ${item.name}`}
                  >
                    <span className="workspace-image-preview">
                      {item.imageUrl
                        ? <img
                            src={item.imageUrl}
                            alt=""
                            loading="lazy"
                            onError={(event) => {
                              const image = event.currentTarget;
                              if (image.dataset.signedFallback === "true") {
                                image.hidden = true;
                                return;
                              }
                              image.dataset.signedFallback = "true";
                              void getCanvasAssetSignedUrl(
                                item.storage_path,
                                item.storage_bucket,
                              )
                                .then((signedUrl) => {
                                  if (signedUrl) image.src = signedUrl;
                                  else image.hidden = true;
                                })
                                .catch(() => {
                                  image.hidden = true;
                                });
                            }}
                          />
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
                ))}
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
      <footer className="upload-landing-footer">
        <span>PHOTO EDITING STUDIO</span>
        <span>Make room for a little imagination.</span>
      </footer>
    </section>
  );
}
