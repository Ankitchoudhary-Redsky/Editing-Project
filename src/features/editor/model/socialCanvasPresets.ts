export type SocialPlatformId = "whatsapp" | "instagram" | "youtube" | "x" | "facebook" | "linkedin";

export type SocialPresetCategory = "Profile" | "Posts" | "Stories & Reels" | "Banners & Covers" | "Thumbnails" | "Advertisements";

export type SocialCanvasPreset = {
  id: string;
  platformId: SocialPlatformId;
  category: SocialPresetCategory;
  name: string;
  width: number;
  height: number;
  aspectRatio: string;
  specification: "official-guidance" | "recommended";
  source: string;
  safeArea?: { width: number; height: number; label: string };
};

export const SOCIAL_PLATFORMS: { id: SocialPlatformId; name: string; description: string; icon: "message" | "camera" | "play" | "at" | "users" | "briefcase" }[] = [
  { id: "whatsapp", name: "WhatsApp", description: "Status, profile and sharing", icon: "message" },
  { id: "instagram", name: "Instagram", description: "Posts, stories and reels", icon: "camera" },
  { id: "youtube", name: "YouTube", description: "Channel art and video", icon: "play" },
  { id: "x", name: "X", description: "Posts, headers and previews", icon: "at" },
  { id: "facebook", name: "Facebook", description: "Feed, stories and covers", icon: "users" },
  { id: "linkedin", name: "LinkedIn", description: "Professional posts and pages", icon: "briefcase" },
];

const sourceLinks = {
  instagram: "https://help.instagram.com/1631821640426723",
  metaAds: "https://www.facebook.com/business/help/469767027114079",
  youtube: "https://support.google.com/youtube/answer/2972003?hl=en",
  linkedin: "https://www.linkedin.com/help/linkedin/answer/a569456",
  community: "Industry-standard design dimensions; confirm placement requirements before publishing.",
};

function ratio(width: number, height: number) {
  let a = width;
  let b = height;
  while (b) [a, b] = [b, a % b];
  return `${width / a}:${height / a}`;
}

function preset(
  platformId: SocialPlatformId,
  category: SocialPresetCategory,
  name: string,
  width: number,
  height: number,
  specification: SocialCanvasPreset["specification"] = "recommended",
  source = sourceLinks.community,
  safeArea?: SocialCanvasPreset["safeArea"],
): SocialCanvasPreset {
  return {
    id: `${platformId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    platformId,
    category,
    name,
    width,
    height,
    aspectRatio: ratio(width, height),
    specification,
    source,
    safeArea,
  };
}

export const SOCIAL_CANVAS_PRESETS: SocialCanvasPreset[] = [
  preset("whatsapp", "Profile", "Profile Picture", 640, 640),
  preset("whatsapp", "Stories & Reels", "Status Image", 1080, 1920),
  preset("whatsapp", "Stories & Reels", "Status Video Cover", 1080, 1920),
  preset("whatsapp", "Posts", "Square Image / Sharing", 1080, 1080),
  preset("whatsapp", "Posts", "Landscape Image", 1200, 630),
  preset("whatsapp", "Posts", "Business Product Image", 1080, 1080),

  preset("instagram", "Profile", "Profile Picture", 320, 320),
  preset("instagram", "Posts", "Square Post", 1080, 1080, "official-guidance", sourceLinks.instagram),
  preset("instagram", "Posts", "Portrait Post (4:5)", 1080, 1350, "official-guidance", sourceLinks.instagram),
  preset("instagram", "Posts", "Portrait Post (3:4)", 1080, 1440, "official-guidance", sourceLinks.instagram),
  preset("instagram", "Posts", "Landscape Post", 1080, 566, "official-guidance", sourceLinks.instagram),
  preset("instagram", "Stories & Reels", "Instagram Story", 1080, 1920),
  preset("instagram", "Stories & Reels", "Instagram Reel", 1080, 1920),
  preset("instagram", "Stories & Reels", "Reel Cover", 1080, 1920),
  preset("instagram", "Posts", "Carousel Post - Square", 1080, 1080, "official-guidance", sourceLinks.instagram),
  preset("instagram", "Posts", "Carousel Post - Portrait", 1080, 1350, "official-guidance", sourceLinks.instagram),
  preset("instagram", "Advertisements", "Feed Advertisement", 1440, 1800, "recommended", sourceLinks.metaAds),
  preset("instagram", "Advertisements", "Story Advertisement", 1440, 2560, "recommended", sourceLinks.metaAds),

  preset("youtube", "Profile", "Channel Profile Picture", 800, 800),
  preset("youtube", "Banners & Covers", "Channel Banner / Cover", 2560, 1440, "official-guidance", sourceLinks.youtube, { width: 1546, height: 423, label: "Center safe area: 1546 × 423 px (all devices)" }),
  preset("youtube", "Thumbnails", "Video Thumbnail", 1280, 720),
  preset("youtube", "Thumbnails", "Shorts Thumbnail", 1080, 1920),
  preset("youtube", "Banners & Covers", "YouTube Shorts Cover", 1080, 1920),
  preset("youtube", "Posts", "Community Post - Square", 1080, 1080),
  preset("youtube", "Posts", "Community Post - Portrait", 1080, 1350),
  preset("youtube", "Advertisements", "Video Advertisement - Landscape", 1920, 1080),
  preset("youtube", "Advertisements", "Video Advertisement - Portrait", 1080, 1920),
  preset("youtube", "Advertisements", "Video Advertisement - Square", 1080, 1080),

  preset("x", "Profile", "Profile Picture", 400, 400),
  preset("x", "Banners & Covers", "Profile Header / Banner", 1500, 500),
  preset("x", "Posts", "Square Post", 1080, 1080),
  preset("x", "Posts", "Landscape Post", 1600, 900),
  preset("x", "Posts", "Portrait Post", 1080, 1350),
  preset("x", "Posts", "Link Preview Image", 1200, 675),
  preset("x", "Advertisements", "Advertisement - Landscape", 1200, 675),
  preset("x", "Advertisements", "Advertisement - Square", 1080, 1080),

  preset("facebook", "Profile", "Profile Picture", 320, 320),
  preset("facebook", "Banners & Covers", "Personal Cover Photo", 851, 315),
  preset("facebook", "Banners & Covers", "Page Cover Photo", 851, 315),
  preset("facebook", "Banners & Covers", "Group Cover Photo", 1640, 856),
  preset("facebook", "Banners & Covers", "Event Cover Photo", 1920, 1005),
  preset("facebook", "Posts", "Square Feed Post", 1080, 1080, "recommended", sourceLinks.metaAds),
  preset("facebook", "Posts", "Portrait Feed Post", 1080, 1350, "recommended", sourceLinks.metaAds),
  preset("facebook", "Posts", "Landscape Feed Post", 1200, 630),
  preset("facebook", "Stories & Reels", "Facebook Story", 1080, 1920),
  preset("facebook", "Stories & Reels", "Facebook Reel", 1080, 1920),
  preset("facebook", "Advertisements", "Feed Advertisement", 1440, 1800, "recommended", sourceLinks.metaAds),
  preset("facebook", "Advertisements", "Story Advertisement", 1440, 2560, "recommended", sourceLinks.metaAds),
  preset("facebook", "Advertisements", "Link Advertisement", 1200, 630),

  preset("linkedin", "Profile", "Personal Profile Picture", 400, 400),
  preset("linkedin", "Banners & Covers", "Personal Background Banner", 1584, 396),
  preset("linkedin", "Profile", "Company Logo", 400, 400),
  preset("linkedin", "Banners & Covers", "Company Page Cover", 1512, 256),
  preset("linkedin", "Posts", "Square Post", 1200, 1200),
  preset("linkedin", "Posts", "Portrait Post", 1080, 1350),
  preset("linkedin", "Posts", "Landscape Post", 1200, 627, "official-guidance", sourceLinks.linkedin),
  preset("linkedin", "Banners & Covers", "Article Cover", 1920, 1080),
  preset("linkedin", "Banners & Covers", "Newsletter Cover", 1920, 1080),
  preset("linkedin", "Banners & Covers", "Event Cover", 1280, 720),
  preset("linkedin", "Advertisements", "Advertisement - Square", 1080, 1080),
  preset("linkedin", "Advertisements", "Advertisement - Landscape", 1200, 627, "official-guidance", sourceLinks.linkedin),
  preset("linkedin", "Advertisements", "Advertisement - Portrait", 1080, 1350),
];

export const SOCIAL_PRESET_CATEGORIES: SocialPresetCategory[] = [
  "Profile",
  "Posts",
  "Stories & Reels",
  "Banners & Covers",
  "Thumbnails",
  "Advertisements",
];