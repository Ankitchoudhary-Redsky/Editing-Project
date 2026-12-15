import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  Check,
  AtSign,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  Camera,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  LogOut,
  CirclePlay,
  Crown,
  FolderOpen,
  GraduationCap,
  House,
  ImagePlus,
  LayoutTemplate,
  LoaderCircle,
  MessageCircle,
  MoreHorizontal,
  Pencil,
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
  Zap,
} from "lucide-react";
import type { CanvasWorkspaceLibraryItem } from "../collaboration/canvasDocumentService";
import {
  listCanvasWorkspaceShares,
  shareCanvasWorkspace,
  unshareCanvasWorkspace,
  type CanvasWorkspaceShare,
} from "../collaboration/canvasDocumentService";
import {
  SOCIAL_CANVAS_PRESETS,
  SOCIAL_PLATFORMS,
  SOCIAL_PRESET_CATEGORIES,
  type SocialCanvasPreset,
  type SocialPlatformId,
} from "../model/socialCanvasPresets";
import img1 from "../../../assets/logo.png";
import whatsappLogo from "../../../assets/whatshapp.jpeg";
import { TEMPLATE_CATEGORIES, useTemplateFeature } from "../../templates";
import { TemplatePreview } from "../../templates/components/TemplatePreview";
import { useAuth } from "../../auth/authContext";
import useClickOutside from "../hooks/useClickOutside"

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

const HOME_TEMPLATE_FILTERS = [
  { id: "all", label: "All" },
  { id: "social-media", label: "Social Media" },
  { id: "posters", label: "Posters" },
  { id: "banners", label: "Banners" },
  { id: "thumbnails", label: "Thumbnails" },
  { id: "presentations", label: "Presentations" },
  { id: "stories", label: "Stories" },
] as const;

type HomeTemplateFilterId = (typeof HOME_TEMPLATE_FILTERS)[number]["id"];

type UploadLandingProps = {
  restoring: boolean;
  onUpload: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<string | null>;
  onUploadStart: () => void;
  onUploadFinish: () => void;
  libraryItems: CanvasWorkspaceLibraryItem[];
  libraryLoading: boolean;
  libraryError: string;
  onRefreshLibrary: (force?: boolean) => void;
  onDeleteDocument: (documentId: string, storageOnly: boolean) => Promise<void>;
  onOpenDocument: (documentId: string, workspaceId?: string) => void;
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
  const safeLibraryItems = useMemo(
    () => Array.isArray(libraryItems) ? libraryItems : [],
    [libraryItems],
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const categoryRail = useRef<HTMLDivElement>(null);
  const templateRail = useRef<HTMLDivElement>(null);
  const recentRail = useRef<HTMLDivElement>(null);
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
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [templateModalSearch, setTemplateModalSearch] = useState("");
  const [categoryModalSearch, setCategoryModalSearch] = useState("");
  const [view, setView] = useState<"upload" | "new" | "workspace">(initialView);
  const [activeSideNav, setActiveSideNav] = useState<"create" | "home" | "templates" | "projects" | null>("home");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [recentMenuWorkspaceId, setRecentMenuWorkspaceId] = useState("");
  const [workspaceMenuId, setWorkspaceMenuId] = useState("");
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [creatingCanvas, setCreatingCanvas] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [templateRailPosition, setTemplateRailPosition] = useState({ canPrevious: false, canNext: true });
  const [categoryRailPosition, setCategoryRailPosition] = useState({ canPrevious: false, canNext: true });
  const [recentRailPosition, setRecentRailPosition] = useState({ canPrevious: false, canNext: true });
  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatformId | null>(null);
  const [presetSearch, setPresetSearch] = useState("");
  const [customWidth, setCustomWidth] = useState("1200");
  const [customHeight, setCustomHeight] = useState("800");
  const [customUnit, setCustomUnit] = useState<"px" | "in" | "cm">("px");
   const [sharingWorkspaceId, setSharingWorkspaceId] = useState("");
  const [shareEmail, setShareEmail] = useState("");
  const [workspaceShares, setWorkspaceShares] = useState<CanvasWorkspaceShare[]>([]);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState("");
  const [shareNotice, setShareNotice] = useState("");
  const [homeTemplateFilter, setHomeTemplateFilter] = useState<HomeTemplateFilterId>("all");
  const [templatesPageFilter, setTemplatesPageFilter] = useState<HomeTemplateFilterId>("all");
  const [homeCategoryFilter, setHomeCategoryFilter] = useState<HomeTemplateFilterId>("all");
  const [templatesCategoryFilter, setTemplatesCategoryFilter] = useState<HomeTemplateFilterId>("all");
  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState<{ categoryId: string; subcategory: string } | null>(null);
  const [templateBrowseCategory, setTemplateBrowseCategory] = useState<string | null>(null);
  const { templates, loading: templatesLoading, applyTemplateToNewCanvas, busy: templateBusy } = useTemplateFeature();
  const { user, signOut } = useAuth();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const profileRef = useRef<any>(null);
  useClickOutside(profileRef, () => setProfileOpen(false));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const notificationRef = useRef<any>(null);
  useClickOutside(notificationRef, () => setNotificationsOpen(false));

  const profileInitial = user?.email?.trim().charAt(0).toUpperCase() || "A";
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
      return true;
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "The blank canvas could not be created.");
      return false;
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

  useEffect(() => {
    if (!workspaceOnly && view === "new") void onRefreshLibrary();
  }, [onRefreshLibrary, view, workspaceOnly]);

  const updateTemplateRailPosition = () => {
    const rail = templateRail.current;
    if (!rail) return;
    setTemplateRailPosition({
      canPrevious: rail.scrollLeft > 2,
      canNext: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
    });
  };

  const updateCategoryRailPosition = () => {
    const rail = categoryRail.current;
    if (!rail) return;
    setCategoryRailPosition({
      canPrevious: rail.scrollLeft > 2,
      canNext: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
    });
  };

  const updateRecentRailPosition = () => {
    const rail = recentRail.current;
    if (!rail) return;
    setRecentRailPosition({
      canPrevious: rail.scrollLeft > 2,
      canNext: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
    });
  };

  const scrollRecentRail = (direction: -1 | 1) => {
    const rail = recentRail.current;
    if (!rail) return;
    const card = rail.firstElementChild as HTMLElement | null;
    const gap = 14;
    const distance = card
      ? card.getBoundingClientRect().width + gap
      : rail.clientWidth * 0.8;
    const nextLeft = Math.max(0, Math.min(
      rail.scrollWidth - rail.clientWidth,
      rail.scrollLeft + distance * direction,
    ));
    rail.scrollTo({ left: nextLeft, behavior: "smooth" });
    setRecentRailPosition({
      canPrevious: nextLeft > 2,
      canNext: nextLeft + rail.clientWidth < rail.scrollWidth - 2,
    });
  };



  const deleteRecentItem = async (item: CanvasWorkspaceLibraryItem) => {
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
      setHomeTemplateFilter("all");
      setTemplatesPageFilter("all");
      setHomeCategoryFilter("all");
      setTemplatesCategoryFilter("all");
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


  const matchingItems = safeLibraryItems.filter((item) =>
    `${item.name} ${item.firstPageName}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
   const ownedItems = matchingItems.filter((item) => !item.isSharedWithMe);
  const sharedItems = matchingItems.filter((item) => item.isSharedWithMe);
  const sharingWorkspace = safeLibraryItems.find((item) => item.id === sharingWorkspaceId);

  useEffect(() => {
    if (!sharingWorkspaceId) return;
    let active = true;
    void listCanvasWorkspaceShares(sharingWorkspaceId)
      .then((shares) => {
        if (active) setWorkspaceShares(shares);
      })
      .catch((loadError) => {
        if (active) setShareError(
          loadError instanceof Error ? loadError.message : "Access list could not be loaded.",
        );
      })
      .finally(() => {
        if (active) setShareLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sharingWorkspaceId]);

  const addWorkspaceShare = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sharingWorkspaceId || !shareEmail.trim() || shareBusy) return;
    setShareBusy(true);
    setShareError("");
    setShareNotice("");
    try {
      const email = await shareCanvasWorkspace(sharingWorkspaceId, shareEmail);
      setWorkspaceShares(await listCanvasWorkspaceShares(sharingWorkspaceId));
      setShareEmail("");
      setShareNotice(`Shared with ${email}.`);
    } catch (shareFailure) {
      setShareError(
        shareFailure instanceof Error ? shareFailure.message : "Workspace could not be shared.",
      );
    } finally {
      setShareBusy(false);
    }
  };

  const removeWorkspaceShare = async (email: string) => {
    if (!sharingWorkspaceId || shareBusy) return;
    setShareBusy(true);
    setShareError("");
    setShareNotice("");
    try {
      await unshareCanvasWorkspace(sharingWorkspaceId, email);
      setWorkspaceShares((shares) => shares.filter((share) => share.email !== email));
      setShareNotice(`Access removed for ${email}.`);
    } catch (shareFailure) {
      setShareError(
        shareFailure instanceof Error ? shareFailure.message : "Access could not be removed.",
      );
    } finally {
      setShareBusy(false);
    }
  };

  const renderWorkspaceCards = (items: CanvasWorkspaceLibraryItem[]) => (
    <div className="workspace-image-grid">
      {items.map((item) => {
        const isOpening = Boolean(
          item.firstPageDocumentId && openingDocumentId === item.firstPageDocumentId,
        );
        return (
          <article className="workspace-image-card" key={item.id}>
            <div className="workspace-card-menu">
              <button
                type="button"
                className="workspace-card-menu-trigger"
                aria-label={`More options for ${item.name || "Untitled design"}`}
                aria-haspopup="menu"
                aria-expanded={workspaceMenuId === item.id}
                title="More options"
                onClick={(event) => {
                  event.stopPropagation();
                  setWorkspaceMenuId((openId) => openId === item.id ? "" : item.id);
                  setRecentMenuWorkspaceId("");
                }}
              >
                {deletingDocumentId === item.id
                  ? <LoaderCircle size={15} className="upload-spinner" />
                  : <MoreHorizontal size={18} />}
              </button>
              {workspaceMenuId === item.id && (
                <div className="workspace-card-menu-popover" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(event) => {
                      event.stopPropagation();
                      setWorkspaceMenuId("");
                      setSharingWorkspaceId(item.id);
                      setShareEmail("");
                      setShareError("");
                      setShareNotice("");
                      setWorkspaceShares([]);
                      setShareLoading(true);
                    }}
                  >
                    <UsersRound size={15} /> Share
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="danger"
                    disabled={Boolean(deletingDocumentId) || Boolean(openingDocumentId)}
                    onClick={(event) => {
                      event.stopPropagation();
                      setWorkspaceMenuId("");
                      void deleteRecentItem(item);
                    }}
                  >
                    <Trash2 size={15} /> Delete
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className={`workspace-image-item${isOpening ? " opening" : ""}`}
              onClick={() => onOpenDocument(item.firstPageDocumentId, item.id)}
              disabled={Boolean(openingDocumentId) || !item.firstPageDocumentId}
              title={item.firstPageDocumentId ? `Open ${item.name}` : `${item.name}: no pages available`}
            >
              <span className="workspace-image-preview">
                {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <FolderOpen size={24} />}
                {isOpening && (
                  <span className="workspace-image-opening">
                    <LoaderCircle size={18} />
                  </span>
                )}
              </span>
              <span className="workspace-image-meta">
                <strong>{item.name || "Untitled image"}</strong>
                <small>{item.firstPageDocumentId ? item.firstPageName : "No pages yet"}</small>
                <small>Updated {new Date(item.updated_at).toLocaleDateString()}</small>
              </span>
            </button>
          </article>
        );
      })}
    </div>
  );

  const getLibraryPreviewUrl = (item: CanvasWorkspaceLibraryItem) =>
    item.imageUrl
    || item.pages?.find((page) => Boolean(page.imageUrl))?.imageUrl
    || item.pagePreviews?.find((preview) => Boolean(preview))
    || templates.find((template) => template.name === item.name)?.thumbnail
    || "";
  const homeSearch = search.trim().toLowerCase();
  const activeTemplateFilter = activeSideNav === "templates" ? templatesPageFilter : homeTemplateFilter;
  const matchingTemplates = templates.filter((template) => {
    const subcategory = `${template.name} ${template.subcategory ?? ""}`.toLowerCase();
    const matchesHomeFilter = activeTemplateFilter === "all"
      || (activeTemplateFilter === "social-media" && template.category === "social-media")
      || (activeTemplateFilter === "posters" && /poster/i.test(subcategory))
      || (activeTemplateFilter === "banners" && /banner/i.test(subcategory))
      || (activeTemplateFilter === "thumbnails" && /thumbnail/i.test(subcategory))
      || (activeTemplateFilter === "presentations" && /presentation/i.test(subcategory))
      || (activeTemplateFilter === "stories" && /stories|story|reels/i.test(subcategory));
    const matchesQuickFilter = !templateBrowseCategory || (templateBrowseCategory === "video"
      ? template.category === "social-media" && /youtube|reels|video/i.test(`${template.name} ${template.subcategory ?? ""}`)
      : template.category === templateBrowseCategory);
    return `${template.name} ${template.orientation}`.toLowerCase().includes(homeSearch)
      && matchesHomeFilter
      && matchesQuickFilter
      && (!selectedTemplateCategory || (
        template.category === selectedTemplateCategory.categoryId
        && template.subcategory === selectedTemplateCategory.subcategory
      ));
  });
  const activeCategoryFilter = activeSideNav === "templates" ? templatesCategoryFilter : homeCategoryFilter;
  const visibleHomeTemplateCategories = HOME_TEMPLATE_CATEGORIES.filter((category) => {
    const matchesFilter = activeCategoryFilter === "all"
      || (activeCategoryFilter === "social-media" && category.categoryId === "social-media")
      || (activeCategoryFilter === "posters" && /poster/i.test(category.subcategory))
      || (activeCategoryFilter === "banners" && /banner/i.test(category.subcategory))
      || (activeCategoryFilter === "thumbnails" && /thumbnail/i.test(category.subcategory))
      || (activeCategoryFilter === "presentations" && /presentation/i.test(category.subcategory))
      || (activeCategoryFilter === "stories" && /stories|story|reels/i.test(category.subcategory));

    const matchesQuickFilter = !templateBrowseCategory
      || (templateBrowseCategory === "video"
        ? category.categoryId === "social-media" && /youtube|reels|video/i.test(category.subcategory)
        : category.categoryId === templateBrowseCategory);

    return matchesFilter
      && matchesQuickFilter
      && (!homeSearch
        || category.subcategory.toLowerCase().includes(homeSearch)
        || templates.some((template) =>
          template.category === category.categoryId
          && template.subcategory === category.subcategory
          && `${template.name} ${template.orientation}`.toLowerCase().includes(homeSearch),
        ))
  });
  const recentItems = safeLibraryItems
    .filter((item) => `${item.name} ${item?.storage_path}`.toLowerCase().includes(homeSearch));

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      updateRecentRailPosition();
    });

    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(updateRecentRailPosition);

    if (recentRail.current) resizeObserver?.observe(recentRail.current);

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
    };
  }, [recentItems.length, safeLibraryItems, homeSearch]);

  useEffect(() => {
    if (openingDocumentId || deletingDocumentId) return;

    const intervalId = window.setInterval(() => {
      setRecentPageIndexes((current) => {
        const next = { ...current };
        const visibleItems = safeLibraryItems
          .filter((item) => `${item.name} ${item?.storage_path}`.toLowerCase().includes(homeSearch));
        for (const item of visibleItems) {
          const pageCount = item.pages?.length
            ? item.pages.length
            : item.pagePreviews?.length || 1;
          if (pageCount > 1) {
            next[item.id] = ((current[item.id] ?? 0) + 1) % pageCount;
          }
        }
        return next;
      });
    }, 3000);

    return () => window.clearInterval(intervalId);
  }, [deletingDocumentId, homeSearch, safeLibraryItems, openingDocumentId]);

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
        <a className="upload-brand" href="#" onClick={(event) => {
          event.preventDefault();
          navigateSide("home");
        }} aria-label="Estudio home">
          <img src={img1} alt="" width="28" height="28" />
          <span className="brand-name">estudio</span>
        </a>
        {!workspaceOnly && (
          <div className="landing-header-actions">
            {user?.email && (
              <span className="landing-account-email" title={user.email}>{user.email}</span>
            )}
            <button type="button" className="landing-notifications" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => {
              setNotificationsOpen((open) => !open);
              setProfileOpen(false);
            }}>
              <Bell size={19} />
            </button>
            {user && (
              <div className="landing-profile-control">
                <button
                  type="button"
                  className="landing-side-profile"
                  aria-label="Open profile menu"
                  aria-expanded={profileOpen}
                  onClick={() => {
                    setProfileOpen((open) => !open);
                    setNotificationsOpen(false);
                  }}
                  title="Profile"
                >
                  {profileInitial}
                </button>
                {profileOpen && (
                  <div className="landing-profile-popover" role="menu" ref={profileRef}>
                    <div className="landing-profile-details">
                      <strong>Signed in</strong>
                      <span title={user.email ?? "Account"}>{user.email ?? "Account"}</span>
                    </div>
                    <button
                      type="button"
                      className="landing-profile-logout"
                      role="menuitem"
                      onClick={() => void signOut().catch((signOutError) => setError(
                        signOutError instanceof Error ? signOutError.message : "Could not sign out.",
                      ))}
                    >
                      <LogOut size={15} />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            )}
            {notificationsOpen && (
              <div className="landing-notification-popover" role="status" ref={notificationRef}>
                <strong>You're all caught up</strong>
                <span>New updates will appear here.</span>
              </div>
            )}
          </div>
        )}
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
            <button type="button" className={`landing-create-button${activeSideNav === "create" ? " active" : ""}`} aria-haspopup="dialog" onClick={() => {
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
            <div className="landing-pro-card">
              <Crown size={18} aria-hidden="true" />
              {/* <strong>Go Pro</strong>
              <span>Unlock premium features</span> */}
              <button type="button" onClick={() => setUpgradeOpen(true)}>WELCOME</button>
            </div>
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
              <div className="new-home-hero-copy">
                <h1><span>What will you</span><span>create <em>today?</em></span></h1>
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
                <button type="button" className="new-home-search-submit" aria-label="Browse templates" title="Browse templates" onClick={() => navigateSide("templates")}>
                  <ArrowRight size={19} />
                </button>
                {activeSideNav === "templates" && selectedTemplateCategory && (
                  <button type="button" className="template-category-back" aria-label="Back to categories" title="Back to categories" onClick={() => setSelectedTemplateCategory(null)}>
                    <X size={17} />
                  </button>
                )}
              </div>
              </div>
              <div className="new-home-hero-art" aria-hidden="true">
                <div className="hero-art-sparkle sparkle-one">✦</div>
                <div className="hero-art-sparkle sparkle-two">✦</div>
                <div className="hero-art-frame">
                  <div className="hero-art-sun" />
                  <div className="hero-art-hill hill-one" />
                  <div className="hero-art-hill hill-two" />
                </div>
                <span className="hero-art-tool tool-type">T</span>
                <span className="hero-art-tool tool-crop">⌗</span>
                <span className="hero-art-tool tool-image"><ImagePlus size={21} /></span>
                <span className="hero-art-cursor" />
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
                  <h2 id="social-presets-title"><Zap size={18} aria-hidden="true" /> Quick Start</h2>
                </div>
                <button type="button" className="home-see-all" onClick={() => navigateSide("templates")}>See all <ArrowRight size={14} /></button>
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
                      <span className="social-platform-orb">
                        {platform.id === "whatsapp"
                          ? <img src={whatsappLogo} alt="" />
                          : <Icon size={22} strokeWidth={1.8} />}
                      </span>
                      <strong>{platform.name}</strong>
                      <small>{platform.description}</small>
                    </button>
                  );
                })}
                {!homeSearch && (
                  <button type="button" className="social-platform-card social-platform-more" onClick={() => navigateSide("templates")} aria-label="See more canvas formats">
                    <span className="social-platform-orb"><MoreHorizontal size={22} strokeWidth={2} /></span>
                    <strong>More</strong>
                  </button>
                )}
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
                  <p className="blank-canvas-hint">Start from scratch with a blank design</p>
                  <small className="blank-canvas-dimensions">{orientation === "landscape" ? "1200 × 800 · Landscape" : "800 × 1200 · Portrait"}</small>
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
                  <h2 id="recent-designs-title">Continue designing</h2>
                  <p className="home-section-subtitle">Pick up where you left off</p>
                </div>
                {safeLibraryItems.length > 0 && (
                  <button type="button" className="home-see-all see-more-button" onClick={() => {
                    setSearch("");
                    setWorkspaceModalOpen(true);
                    void onRefreshLibrary();
                  }}>See all <ArrowRight size={14} /></button>
                )}
              </div>
              {recentItems.length ? (
                <div className={`home-recent-rail-wrap${recentRailPosition.canPrevious ? " can-scroll-prev" : ""}${recentRailPosition.canNext ? " can-scroll-next" : ""}`}>
                  <button type="button" className="home-rail-arrow home-rail-arrow-left" aria-label="Previous designs" title="Previous designs" onClick={() => scrollRecentRail(-1)}>
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <div className="home-recent-grid" ref={recentRail} onScroll={updateRecentRailPosition}>
                  {recentItems.map((item) => {
                    const previewUrl = getLibraryPreviewUrl(item);
                    const pagePreviews = item.pages?.length
                      ? item.pages.map((page) => page.imageUrl)
                      : item.pagePreviews?.length ? item.pagePreviews : [previewUrl];
                    const pageDocumentIds = item.pages?.length
                      ? item.pages.map((page) => page.id)
                      : item.pageDocumentIds ?? [];
                    const pageIndex = Math.min(recentPageIndexes[item.id] ?? 0, pagePreviews.length - 1);
                    const pageDocumentId = pageDocumentIds[pageIndex] ?? item.firstPageDocumentId ?? item.id;
                    return (
                      <article className="home-recent-card" key={item.id}>
                        <button
                          type="button"
                          className="home-recent-open"
                          onClick={() => onOpenDocument(pageDocumentId, item.id)}
                          disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                          title={`Open ${item.name || "Untitled design"}`}
                        >
                          <span className="home-recent-preview">
                            {pagePreviews[pageIndex]
                              ? <img src={pagePreviews[pageIndex]} alt="" />
                              : <ImagePlus size={27} aria-hidden="true" />}
                            {openingDocumentId === item.id && <LoaderCircle size={19} className="upload-spinner" />}
                          </span>
                          {pagePreviews.length === 1 && <strong>{item.name || "Untitled design"}</strong>}
                        </button>
                        {pagePreviews.length > 1 && (
                          <div className="home-recent-title-row">
                            <strong>{item.name || "Untitled design"}</strong>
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
                          </div>
                        )}
                        <div className="home-recent-meta-row">
                          <span><CalendarDays size={12} aria-hidden="true" /> {new Date(item.updated_at).toLocaleDateString()}</span>
                          <button
                            type="button"
                            className="home-recent-edit"
                            disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                            onClick={() => onOpenDocument(pageDocumentId, item.id)}
                          >
                            {openingDocumentId === pageDocumentId
                              ? <LoaderCircle size={13} className="upload-spinner" />
                              : <Pencil size={13} aria-hidden="true" />}
                            Edit
                          </button>
                        </div>
                        <div className="home-recent-menu">
                          <button
                            type="button"
                            className="home-recent-menu-trigger"
                            aria-label={`More options for ${item.name || "Untitled design"}`}
                            aria-haspopup="menu"
                            aria-expanded={recentMenuWorkspaceId === item.id}
                            title="More options"
                            onClick={() => setRecentMenuWorkspaceId((openId) => openId === item.id ? "" : item.id)}
                          >
                            {deletingDocumentId === item.id
                              ? <LoaderCircle size={16} className="upload-spinner" />
                              : <MoreHorizontal size={18} />}
                          </button>
                          {recentMenuWorkspaceId === item.id && (
                            <div className="home-recent-menu-popover" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setRecentMenuWorkspaceId("");
                                  setSharingWorkspaceId(item.id);
                                  setShareEmail("");
                                  setShareError("");
                                  setShareNotice("");
                                  setWorkspaceShares([]);
                                  setShareLoading(true);
                                }}
                              >
                                <UsersRound size={15} /> Share
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="danger"
                                disabled={Boolean(deletingDocumentId) || Boolean(openingDocumentId)}
                                onClick={() => {
                                  setRecentMenuWorkspaceId("");
                                  void deleteRecentItem(item);
                                }}
                              >
                                <Trash2 size={15} /> Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                  </div>
                  <button type="button" className="home-rail-arrow home-rail-arrow-right" aria-label="Next designs" title="Next designs" onClick={() => scrollRecentRail(1)}>
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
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
                      <div className={`social-platform-orb social-platform-orb-${platform.id}`}>
                        {platform.id === "whatsapp"
                          ? <img src={whatsappLogo} alt="" />
                          : <Icon size={21} />}
                      </div>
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
                <h2>{selectedTemplateCategory?.subcategory ?? "Templates for you"}</h2>
                {activeSideNav !== "templates" && <p className="template-picker-subtitle">Trending templates, handpicked for you</p>}
              </div>
            </div>
            {!selectedTemplateCategory && (
              <nav className="home-template-filters template-picker-filters" aria-label="Filter templates">
                {HOME_TEMPLATE_FILTERS.map((filter) => (
                  <button
                    type="button"
                    key={filter.id}
                    className={activeTemplateFilter === filter.id ? "active" : ""}
                    aria-pressed={activeTemplateFilter === filter.id}
                    onClick={() => {
                      if (activeSideNav === "templates") setTemplatesPageFilter(filter.id);
                      else setHomeTemplateFilter(filter.id);
                    }}
                  >
                    {filter.label}
                  </button>
                ))}
                {activeSideNav !== "templates" && (
                  <button type="button" className="home-see-all" onClick={() => navigateSide("templates")}>
                    See all <ArrowRight size={14} aria-hidden="true" />
                  </button>
                )}
              </nav>
            )}
            {(templateError || error) && <p className="workspace-library-warning" role="alert">{templateError || error}</p>}
            {templatesLoading ? (
              <div className="workspace-library-message" role="status"><LoaderCircle size={20} className="upload-spinner" /><span>Loading templates…</span></div>
            ) : matchingTemplates.length === 0 ? (
              <div className="workspace-library-message">No templates match this search.</div>
            ) : (
              <div className={`home-template-rail-wrap${templateRailPosition.canPrevious ? " can-scroll-prev" : ""}${templateRailPosition.canNext ? " can-scroll-next" : ""}`}>
                <button type="button" className="home-rail-arrow home-rail-arrow-left" aria-label="Previous templates" title="Previous templates" onClick={() => templateRail.current?.scrollBy({ left: -720, behavior: "smooth" })}>
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <div className="new-template-grid" ref={templateRail} onScroll={updateTemplateRailPosition}>
                {matchingTemplates.map((template) => (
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
                <button type="button" className="home-rail-arrow home-rail-arrow-right" aria-label="Next templates" title="Next templates" onClick={() => templateRail.current?.scrollBy({ left: 720, behavior: "smooth" })}>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            )}
            {!selectedTemplateCategory && <section className="home-categories" aria-labelledby="home-categories-title">
              <div className="home-section-heading">
                <div>
                 
                  <h2 id="home-categories-title">Browse template categories</h2>
                   <span className="upload-eyebrow">Find a starting point</span>
                </div>
                <div className="home-category-heading-actions" />
              </div>
              <nav className="home-template-filters browse-category-filters" aria-label="Filter template categories">
                {HOME_TEMPLATE_FILTERS.map((filter) => (
                  <button
                    type="button"
                    key={filter.id}
                    className={activeCategoryFilter === filter.id ? "active" : ""}
                    aria-pressed={activeCategoryFilter === filter.id}
                    onClick={() => {
                      if (activeSideNav === "templates") setTemplatesCategoryFilter(filter.id);
                      else setHomeCategoryFilter(filter.id);
                    }}
                  >
                    {filter.label}
                  </button>
                ))}
                {activeSideNav !== "templates" && (
                  <button type="button" className="home-see-all" onClick={() => navigateSide("templates")}>
                    See all <ArrowRight size={14} aria-hidden="true" />
                  </button>
                )}
              </nav>
              <div className={`home-category-rail-wrap${categoryRailPosition.canPrevious ? " can-scroll-prev" : ""}${categoryRailPosition.canNext ? " can-scroll-next" : ""}`}>
                <button type="button" className="home-rail-arrow home-rail-arrow-left" aria-label="Previous categories" title="Previous categories" onClick={() => categoryRail.current?.scrollBy({ left: -720, behavior: "smooth" })}>
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <div className="home-category-track" ref={categoryRail} onScroll={updateCategoryRailPosition}>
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
                <button type="button" className="home-rail-arrow home-rail-arrow-right" aria-label="Next categories" title="Next categories" onClick={() => categoryRail.current?.scrollBy({ left: 720, behavior: "smooth" })}>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
              {homeSearch && visibleHomeTemplateCategories.length === 0 && (
                <p className="home-recent-empty">No template categories match your search.</p>
              )}
            </section>}
          </section>
        ) : (
          <section
            className="workspace-library"
            aria-label="Saved workspaces"
          >
            <header className="workspace-library-heading">
              <div>
                <span className="upload-eyebrow">Your saved workspaces</span>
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
                placeholder="Search workspaces"
                aria-label="Search workspaces"
              />
            </label>
            {libraryError && safeLibraryItems.length === 0 ? (
              <div className="workspace-library-message" role="status">
                <strong>Workspace unavailable</strong>
                <span>{libraryError}</span>
              </div>
            ) : libraryLoading && safeLibraryItems.length === 0 ? (
              <div className="workspace-library-message" role="status">
                <LoaderCircle size={20} className="upload-spinner" />
                <span>Loading workspaces…</span>
              </div>
            ) : matchingItems.length === 0 ? (
              <div className="workspace-library-message">
                <FolderOpen size={25} />
                <strong>
                    {search ? "No matching workspaces" : "No saved workspaces yet"}
                </strong>
                <span>
                  {search
                    ? "Try a different workspace name."
                    : "Upload an image to create your first workspace."}
                </span>
              </div>
            ) : (
              <div className="workspace-image-grid">
                {libraryError && safeLibraryItems.length > 0 && (
                  <p className="workspace-library-warning" role="status">
                    {libraryError}
                  </p>
                )}
                {/* {matchingItems.map((item) => {
                  const previewUrl = getLibraryPreviewUrl(item);
                  const pagePreviews = item.pages?.length
                    ? item.pages.map((page) => page.imageUrl)
                    : item.pagePreviews?.length ? item.pagePreviews : [previewUrl];
                  const pageDocumentIds = item.pages?.length
                    ? item.pages.map((page) => page.id)
                    : item.pageDocumentIds ?? [];
                  const pageIndex = Math.min(recentPageIndexes[item.id] ?? 0, pagePreviews.length - 1);
                  const documentId = pageDocumentIds[pageIndex] ?? item.firstPageDocumentId ?? item.id;
                  const previewPageUrl = pagePreviews[pageIndex] || previewUrl;
                  const isOpening = openingDocumentId === documentId;
                  return (
                    <article
                      className={`workspace-image-item${isOpening ? " opening" : ""}`}
                      key={item.id}
                    >
                      <button
                        type="button"
                        className="workspace-image-open"
                        onClick={() => onOpenDocument(documentId, item.id)}
                        disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                        title={`Open ${item.name || "Untitled design"}`}
                      >
                        <span className="workspace-image-preview">
                          {previewPageUrl
                            ? <img src={previewPageUrl} alt="" loading="lazy" />
                            : <ImagePlus size={24} aria-hidden="true" />}
                          {isOpening && (
                            <span className="workspace-image-opening">
                              <LoaderCircle size={18} />
                            </span>
                          )}
                        </span>
                      </button>
                      <div className="workspace-title-row">
                        <strong>{item.name || "Untitled image"}</strong>
                        {pagePreviews.length > 1 && (
                        <div className="workspace-page-controls" aria-label={`Pages for ${item.name || "Untitled design"}`}>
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
                      </div>
                      <div className="workspace-image-meta">
                        <span><CalendarDays size={12} aria-hidden="true" /> {new Date(item.updated_at).toLocaleDateString()}</span>
                        <button
                          type="button"
                          className="workspace-image-edit"
                          disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                          onClick={() => onOpenDocument(documentId, item.id)}
                        >
                          {isOpening
                            ? <LoaderCircle size={13} className="upload-spinner" />
                            : <Pencil size={13} aria-hidden="true" />}
                          Edit
                        </button>
                      </div>
                      <button
                        type="button"
                        className="workspace-image-delete"
                        aria-label={`Delete ${item.name || "Untitled design"}`}
                        title="Delete design"
                        disabled={Boolean(openingDocumentId) || Boolean(deletingDocumentId)}
                        onClick={() => void deleteRecentItem(item)}
                      >
                        {deletingDocumentId === item.id
                          ? <LoaderCircle size={16} className="upload-spinner" />
                          : <Trash2 size={16} />}
                      </button>
                    </article>
                  );
                })} */}
                  {ownedItems.length > 0 && (
                  <section className="workspace-library-group" aria-labelledby="owned-workspaces-heading">
                    <h2 id="owned-workspaces-heading">Your Workspaces</h2>
                    {renderWorkspaceCards(ownedItems)}
                  </section>
                )}
                {sharedItems.length > 0 && (
                  <section className="workspace-library-group" aria-labelledby="shared-canvas-heading">
                    <h2 id="shared-canvas-heading">Shared Canvas</h2>
                    {renderWorkspaceCards(sharedItems)}
                  </section>
                )}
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
       {sharingWorkspace && createPortal(
        <div
          className="workspace-share-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSharingWorkspaceId("");
          }}
        >
          <section
            className="workspace-share-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="workspace-share-title"
          >
            <header className="workspace-share-dialog-header">
              <div>
                <span className="upload-eyebrow">Workspace access</span>
                <h2 id="workspace-share-title">Share {sharingWorkspace.name}</h2>
              </div>
              <button
                type="button"
                className="workspace-share-close"
                aria-label="Close sharing dialog"
                title="Close"
                onClick={() => setSharingWorkspaceId("")}
              >
                <X size={18} />
              </button>
            </header>
            <form onSubmit={(event) => void addWorkspaceShare(event)}>
              <label htmlFor="workspace-share-email">Share with an account</label>
              <div className="workspace-share-entry">
                <input
                  id="workspace-share-email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  required
                  value={shareEmail}
                  onChange={(event) => setShareEmail(event.target.value)}
                  placeholder="name@example.com"
                />
                <button type="submit" disabled={shareBusy || !shareEmail.trim()}>
                  {shareBusy ? <LoaderCircle size={15} className="upload-spinner" /> : <UsersRound size={15} />}
                  Share
                </button>
              </div>
            </form>
            <div className="workspace-share-list" aria-live="polite">
              <strong>People with access</strong>
              {shareLoading ? (
                <small>Loading access list…</small>
              ) : workspaceShares.length ? workspaceShares.map((share) => (
                <div className="workspace-share-person" key={share.email}>
                  <span>{share.email}</span>
                  <button
                    type="button"
                    title={`Remove ${share.email}`}
                    aria-label={`Remove access for ${share.email}`}
                    disabled={shareBusy}
                    onClick={() => void removeWorkspaceShare(share.email)}
                  >
                    <X size={15} />
                  </button>
                </div>
              )) : !shareError && <small>No one else has access.</small>}
            </div>
            {shareError && <p className="workspace-share-error" role="alert">{shareError}</p>}
            {shareNotice && <p className="workspace-share-notice" role="status">{shareNotice}</p>}
          </section>
        </div>,
        document.body,
      )}
      {workspaceModalOpen && !workspaceOnly && (
        <div
          className="modal-backdrop workspace-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setWorkspaceModalOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setWorkspaceModalOpen(false);
          }}
        >
          <div
            className="workspace-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Saved workspaces"
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
          >
            <UploadLanding
              restoring={restoring}
              onUpload={onUpload}
              onUploadStart={onUploadStart}
              onUploadFinish={onUploadFinish}
              libraryItems={safeLibraryItems}
              libraryLoading={libraryLoading}
              libraryError={libraryError}
              onRefreshLibrary={onRefreshLibrary}
              onDeleteDocument={onDeleteDocument}
              onOpenDocument={onOpenDocument}
              onCreateBlankCanvas={onCreateBlankCanvas}
              openingDocumentId={openingDocumentId}
              initialView="workspace"
              workspaceOnly
              onClose={() => setWorkspaceModalOpen(false)}
            />
          </div>
        </div>
      )}
      {templatesModalOpen && !workspaceOnly && (
        <div
          className="modal-backdrop workspace-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTemplatesModalOpen(false);
          }}
        >
          <div className="workspace-dialog browse-template-modal browse-templates-dialog" role="dialog" aria-modal="true" aria-label="All templates">
            <header className="browse-modal-brand-header">
              <div className="upload-brand"><img src={img1} alt="" width="28" height="28" /><span className="brand-name">estudio</span></div>
              <button type="button" className="workspace-dialog-close" onClick={() => setTemplatesModalOpen(false)} aria-label="Close templates"><X size={19} /></button>
            </header>
            <main className="browse-templates-main">
              <section className="workspace-library browse-templates-content">
                <header className="workspace-library-heading">
                  <div>
                    <span className="upload-eyebrow">All templates</span>
                    <h1>Templates for you</h1>
                  </div>
                </header>
                <label className="workspace-search">
                  <Search size={16} />
                  <input
                    value={templateModalSearch}
                    onChange={(event) => setTemplateModalSearch(event.target.value)}
                    placeholder="Search templates"
                    aria-label="Search templates"
                  />
                </label>
                <div className="workspace-image-grid browse-template-modal-grid">
                  {templates.filter((template) =>
                    `${template.name} ${template.category} ${template.subcategory ?? ""}`.toLowerCase().includes(templateModalSearch.trim().toLowerCase()),
                  ).map((template) => (
                    <article className="workspace-image-item browse-template-workspace-card" key={template.id}>
                      <button
                        type="button"
                        className="workspace-image-open"
                        disabled={templateBusy || creatingCanvas}
                        onClick={() => {
                          setTemplatesModalOpen(false);
                          void applyTemplateToNewCanvas(template);
                        }}
                        title={`Create a new canvas from ${template.name}`}
                      >
                        <span className="workspace-image-preview">
                          <TemplatePreview template={template} compact />
                        </span>
                      </button>
                      <div className="workspace-title-row">
                        <strong>{template.name}</strong>
                      </div>
                      <div className="workspace-image-meta">
                        <span>{template.orientation} · {template.width} × {template.height}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </main>
            <footer className="upload-landing-footer browse-templates-footer">
              <span>PHOTO EDITING STUDIO</span>
              <span>Make room for a little imagination.</span>
            </footer>
          </div>
        </div>
      )}
      {categoriesModalOpen && !workspaceOnly && (
        <div
          className="modal-backdrop workspace-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCategoriesModalOpen(false);
          }}
        >
          <div className="workspace-dialog browse-template-modal" role="dialog" aria-modal="true" aria-label="All template categories">
            <header className="browse-modal-brand-header">
              <div className="upload-brand"><img src={img1} alt="" width="28" height="28" /><span className="brand-name">estudio</span></div>
              <button type="button" className="workspace-dialog-close" onClick={() => setCategoriesModalOpen(false)} aria-label="Close categories"><X size={19} /></button>
            </header>
            <header className="browse-modal-heading">
              <div>
                <span className="upload-eyebrow">Template categories</span>
                <h2>Browse template categories</h2>
              </div>
            </header>
            <label className="browse-modal-search">
              <Search size={16} />
              <input
                value={categoryModalSearch}
                onChange={(event) => setCategoryModalSearch(event.target.value)}
                placeholder="Search categories"
                aria-label="Search categories"
              />
            </label>
            <div className="browse-category-modal-grid">
              {HOME_TEMPLATE_CATEGORIES.filter((category) =>
                category.subcategory.toLowerCase().includes(categoryModalSearch.trim().toLowerCase()),
              ).map((category) => {
                const preview = templates.find((template) =>
                  template.category === category.categoryId && template.subcategory === category.subcategory,
                );
                return (
                  <button
                    type="button"
                    key={category.id}
                    className="home-category-card"
                    onClick={() => {
                      setCategoriesModalOpen(false);
                      navigateToTemplateCategory(category);
                    }}
                  >
                    <span className="home-category-name">{category.subcategory}</span>
                    <span className="home-category-art">
                      {preview ? <img src={preview.thumbnail} alt="" /> : <ImagePlus size={23} aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {upgradeOpen && !workspaceOnly && (
        <div className="landing-upgrade-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setUpgradeOpen(false);
        }}>
          <section className="landing-upgrade-dialog" role="dialog" aria-modal="true" aria-labelledby="landing-upgrade-title">
            <button type="button" className="landing-upgrade-close" onClick={() => setUpgradeOpen(false)} aria-label="Close upgrade message"><X size={18} /></button>
            <Crown size={28} aria-hidden="true" />
            <h2 id="landing-upgrade-title">Go Pro</h2>
            <p>Premium plans are not available yet. You can keep creating with the features available now.</p>
            <button type="button" className="blank-canvas-create" onClick={() => setUpgradeOpen(false)}>Continue creating</button>
          </section>
        </div>
      )}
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
