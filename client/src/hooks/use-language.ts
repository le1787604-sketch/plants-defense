import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Language = "vi" | "en";

interface LanguageState {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const translations = {
  vi: {
    "nav.home": "Trang chủ",
    "nav.mods": "Bản Mod",
    "nav.dex": "FusionDex",
    "nav.videos": "Videos",
    "nav.admin": "Quản trị",
    "nav.login": "Đăng nhập",
    "nav.logout": "Đăng xuất",
    "nav.register": "Đăng ký",
    "hero.title": "PvZ Fusion Dex",
    "hero.subtitle": "Khám phá thế giới thực vật và thây ma kết hợp độc đáo nhất.",
    "hero.cta.mods": "Khám phá Mod",
    "hero.cta.dex": "Mở FusionDex",
    "hero.featured": "NỔI BẬT",
    "hero.inside": "CÓ GÌ BÊN TRONG",
    "hero.admin": "QUYỀN QUẢN TRỊ",
    "home.feature.mods.desc": "Xem các bản mod gameplay mới nhất.",
    "home.feature.dex.desc": "Cơ sở dữ liệu đầy đủ về tất cả cây và zombie kết hợp.",
    "home.feature.videos.desc": "Xem hướng dẫn và gameplay trình độ cao.",
    "common.loading": "Đang tải...",
    "common.admin": "Quản trị viên",
    "common.guest": "Khách",
    "common.retry": "Thử lại",
    "common.download": "Tải xuống",
    "common.open_image": "Mở ảnh",
    "common.description": "Mô tả",
    "common.changelog": "Thay đổi",
    "common.recipe": "Công thức",
    "common.ability": "Kỹ năng",
    "common.error": "Đã xảy ra lỗi.",
    "login.title": "Đăng Nhập",
    "login.subtitle": "Đăng nhập vào hệ thống PvZ Fusion",
    "login.email": "Email",
    "login.password": "Mật khẩu",
    "login.submit": "Đăng Nhập",
    "login.success": "Đăng nhập thành công",
    "login.welcome": "Chào mừng bạn quay trở lại!",
    "mods.title": "Kho lưu trữ Mod",
    "mods.search": "Tìm kiếm bản mod...",
    "mods.subtitle": "Duyệt các phiên bản, đọc changelog và tải tệp mới nhất.",
    "mods.error.title": "Không tải được mod",
    "mods.empty.title": "Không tìm thấy mod",
    "mods.empty.desc": "Thử tìm kiếm khác, hoặc nhờ quản trị viên đăng tải bản mới.",
    "dex.title": "Khám phá Fusion",
    "dex.search": "Tìm kiếm fusion...",
    "dex.subtitle": "Danh sách công thức và kỹ năng fusion được tuyển chọn.",
    "dex.filter.all": "Tất cả",
    "dex.filter.plant": "Cây",
    "dex.filter.zombie": "Zombie",
    "dex.error.title": "Không tải được FusionDex",
    "dex.empty.title": "Không tìm thấy fusion",
    "dex.empty.desc": "Thử bộ lọc hoặc từ khóa khác.",
    "dex.download_file": "Tải File",
    "dex.no_file": "Không có file",
    "dex.watch_video": "Xem Video",
    "dex.no_video": "Không có video",
    "dex.type.plant": "Cây",
    "dex.type.zombie": "Zombie",
    "videos.title": "Video Fusion",
    "videos.search": "Tìm kiếm video...",
    "videos.subtitle": "Các link YouTube được tuyển chọn kèm ảnh thu nhỏ.",
    "videos.error.title": "Không tải được video",
    "videos.empty.title": "Không tìm thấy video",
    "videos.empty.desc": "Thử tìm kiếm lại, hoặc nhờ quản trị viên thêm link mới.",
    "videos.no_desc": "Chưa có mô tả.",
    "videos.open_youtube": "Mở trên YouTube",
    "videos.download_mod": "Tải Mod",
    "videos.featured": "Nổi bật",
    "videos.open": "Mở",
    "home.section.featured_mod": "Bảng Mod Nổi Bật",
    "home.section.featured_fusions": "FusionDex Nổi Bật",
    "home.section.recent_videos": "Video Gần Đây",
    "home.section.about": "Về Wiki Này",
    "home.section.quick_nav": "Điều Hướng Nhanh",
    "home.section.recent_updates": "Cập Nhật Gần Đây",
    "home.section.explore": "Khám Phá",
    "home.about.intro": "Chào mừng đến với",
    "home.about.desc": "— cơ sở dữ liệu về mod, fusion và video Plants vs. Zombies Fusion.",
    "home.stat.mods": "Bản Mod",
    "home.stat.fusions": "Fusion",
    "home.stat.videos": "Video",
    "home.stat.categories": "Danh mục",
    "home.btn.view_detail": "Xem chi tiết",
    "home.btn.download": "Tải xuống",
    "home.btn.view_all_dex": "Xem tất cả FusionDex",
    "home.btn.view_all_videos": "Xem tất cả video",
    "sidebar.section.navigation": "Điều hướng",
    "sidebar.section.categories": "Danh mục",
    "sidebar.section.account": "Tài khoản",
    "sidebar.search_placeholder": "Tìm kiếm...",
    "admin.title": "Bảng Điều Khiển",
    "admin.subtitle": "Quản lý mod, fusion và video. Tải tệp lên để lấy URL, sau đó dán vào biểu mẫu.",
    "admin.login_required": "Yêu cầu đăng nhập quản trị",
    "admin.first_login": "Lần đăng nhập đầu tiên sẽ tạo tài khoản nếu chưa tồn tại. Người dùng đầu tiên sẽ trở thành QUẢN TRỊ VIÊN.",
    "admin.tabs.mods": "Bản Mod",
    "admin.tabs.fusions": "Fusion",
    "admin.tabs.videos": "Videos",
    "admin.mod.create": "Thêm Mod",
    "admin.mod.edit": "Sửa Mod",
    "admin.fusion.create": "Thêm Fusion",
    "admin.fusion.edit": "Sửa Fusion",
    "admin.video.create": "Thêm Video",
    "admin.video.edit": "Sửa Video",
    "admin.save": "Lưu lại",
    "admin.cancel": "Hủy",
    "admin.upload.image": "Tải ảnh lên",
    "admin.upload.file": "Tải tệp lên",
    "admin.upload.description": "Tải tệp lên và tự động điền URL",
    "admin.fields.title": "Tiêu đề",
    "admin.fields.version": "Phiên bản",
    "admin.fields.description": "Mô tả",
    "admin.fields.changelog": "Thay đổi",
    "admin.fields.imageUrl": "URL hình ảnh",
    "admin.fields.fileUrl": "URL tệp tin",
    "admin.fields.name": "Tên",
    "admin.fields.type": "Loại",
    "admin.fields.recipe": "Công thức",
    "admin.fields.ability": "Kỹ năng",
    "admin.fields.videoUrl": "URL Video (tùy chọn)",
    "admin.fields.thumbnailUrl": "URL ảnh thu nhỏ",
    "admin.fields.youtubeUrl": "URL Youtube",
    "admin.fields.downloadUrl": "Link tải (tùy chọn)",
    "admin.status.saving": "Đang lưu...",
    "admin.status.deleting": "Đang xóa...",
    "admin.delete.confirm": "Xác nhận xóa",
    "admin.delete.message": "Bạn có chắc chắn muốn xóa mục này không? Hành động này không thể hoàn tác.",
    "nav.settings": "Cài đặt",
    "settings.title": "Cài Đặt",
    "settings.subtitle": "Tùy chỉnh giao diện và trải nghiệm của bạn.",
    "settings.mouse_glow.title": "Hiệu ứng LED Trỏ Chuột",
    "settings.mouse_glow.enable": "Bật/tắt hiệu ứng LED",
    "settings.mouse_glow.mode": "Kiểu hiệu ứng RGB",
    "settings.mouse_glow.mode.rgb_shift": "Chuyển màu RGB mượt",
    "settings.mouse_glow.mode.rgb_wave": "Gợn sóng RGB chớp nháy",
    "settings.mouse_glow.mode.solid": "Cố định một màu",
    "settings.mouse_glow.color": "Chọn màu LED",
    "settings.mouse_glow.brightness": "Độ sáng LED",
    "settings.mouse_glow.size": "Kích thước tỏa sáng",
    "settings.low_end_mode.title": "Chế độ máy yếu",
    "settings.low_end_mode.desc": "Tắt toàn bộ hiệu ứng hình ảnh (Glow, Blur, 3D, Particles) để web chạy mượt hơn trên máy yếu. Rất tiết kiệm pin.",
    "footer.desc": "Cơ sở dữ liệu về mod, fusion và video PvZ do cộng đồng xây dựng.",
    "footer.content": "NỘI DUNG",
    "footer.admin": "QUẢN TRỊ",
  },
  en: {
    "nav.home": "Home",
    "nav.mods": "Mods",
    "nav.dex": "FusionDex",
    "nav.videos": "Videos",
    "nav.admin": "Admin",
    "nav.login": "Login",
    "nav.logout": "Logout",
    "nav.register": "Register",
    "hero.title": "PvZ Fusion Dex",
    "hero.subtitle": "Discover the most unique world of fused plants and zombies.",
    "hero.cta.mods": "Explore Mods",
    "hero.cta.dex": "Open FusionDex",
    "hero.featured": "FEATURED",
    "hero.inside": "WHAT'S INSIDE",
    "hero.admin": "ADMIN POWER",
    "home.feature.mods.desc": "Check out the latest gameplay modifications.",
    "home.feature.dex.desc": "Complete database of all plant and zombie fusions.",
    "home.feature.videos.desc": "Watch guides and high-level gameplay.",
    "common.loading": "Loading...",
    "common.admin": "Administrator",
    "common.guest": "Guest",
    "common.retry": "Retry",
    "common.download": "Download",
    "common.open_image": "Open image",
    "common.description": "Description",
    "common.changelog": "Changelog",
    "common.recipe": "Recipe",
    "common.ability": "Ability",
    "common.error": "Something went wrong.",
    "login.title": "Login",
    "login.subtitle": "Login to PvZ Fusion system",
    "login.email": "Email",
    "login.password": "Password",
    "login.submit": "Login",
    "login.success": "Login successful",
    "login.welcome": "Welcome back!",
    "mods.title": "Mod Vault",
    "mods.search": "Search mods...",
    "mods.subtitle": "Browse releases, read changelogs, and grab the latest files.",
    "mods.error.title": "Failed to load mods",
    "mods.empty.title": "No mods found",
    "mods.empty.desc": "Try a different search, or ask an admin to publish a new build.",
    "dex.title": "Discover Fusions",
    "dex.search": "Search fusions...",
    "dex.subtitle": "A curated dex of fusion recipes and abilities.",
    "dex.filter.all": "All",
    "dex.filter.plant": "Plant",
    "dex.filter.zombie": "Zombie",
    "dex.error.title": "Failed to load FusionDex",
    "dex.empty.title": "No fusions found",
    "dex.empty.desc": "Try another filter or search term. Admins can add new entries anytime.",
    "dex.download_file": "Download File",
    "dex.no_file": "No File",
    "dex.watch_video": "Watch Video",
    "dex.no_video": "No Video",
    "dex.type.plant": "Plant",
    "dex.type.zombie": "Zombie",
    "videos.title": "Fusion Videos",
    "videos.search": "Search videos...",
    "videos.subtitle": "Curated YouTube links with thumbnails.",
    "videos.error.title": "Failed to load videos",
    "videos.empty.title": "No videos found",
    "videos.empty.desc": "Try searching again, or ask an admin to add a new link.",
    "videos.no_desc": "No description provided.",
    "videos.open_youtube": "Open on YouTube",
    "videos.download_mod": "Download Mod",
    "videos.featured": "Featured",
    "videos.open": "Open",
    "home.section.featured_mod": "Featured Mods",
    "home.section.featured_fusions": "Featured FusionDex",
    "home.section.recent_videos": "Recent Videos",
    "home.section.about": "About This Wiki",
    "home.section.quick_nav": "Quick Navigation",
    "home.section.recent_updates": "Recent Updates",
    "home.section.explore": "Explore",
    "home.about.intro": "Welcome to",
    "home.about.desc": "— a database of mods, fusions, and Plants vs. Zombies Fusion videos.",
    "home.stat.mods": "Mods",
    "home.stat.fusions": "Fusions",
    "home.stat.videos": "Videos",
    "home.stat.categories": "Categories",
    "home.btn.view_detail": "View detail",
    "home.btn.download": "Download",
    "home.btn.view_all_dex": "View all FusionDex",
    "home.btn.view_all_videos": "View all videos",
    "sidebar.section.navigation": "Navigation",
    "sidebar.section.categories": "Categories",
    "sidebar.section.account": "Account",
    "sidebar.search_placeholder": "Search...",
    "admin.title": "Control Center",
    "admin.subtitle": "Manage mods, fusions, and videos. Upload files to get URLs, then paste into forms.",
    "admin.login_required": "Admin login required",
    "admin.first_login": "First login will create your account. The very first user becomes ADMIN.",
    "admin.tabs.mods": "Mods",
    "admin.tabs.fusions": "Fusions",
    "admin.tabs.videos": "Videos",
    "admin.mod.create": "Create Mod",
    "admin.mod.edit": "Edit Mod",
    "admin.fusion.create": "Create Fusion",
    "admin.fusion.edit": "Edit Fusion",
    "admin.video.create": "Create Video",
    "admin.video.edit": "Edit Video",
    "admin.save": "Save Changes",
    "admin.cancel": "Cancel",
    "admin.upload.image": "Upload Image",
    "admin.upload.file": "Upload File",
    "admin.upload.description": "Upload file and auto-fill URL",
    "admin.fields.title": "Title",
    "admin.fields.version": "Version",
    "admin.fields.description": "Description",
    "admin.fields.changelog": "Changelog",
    "admin.fields.imageUrl": "Image URL",
    "admin.fields.fileUrl": "File URL",
    "admin.fields.name": "Name",
    "admin.fields.type": "Type",
    "admin.fields.recipe": "Recipe",
    "admin.fields.ability": "Ability",
    "admin.fields.videoUrl": "Video URL (optional)",
    "admin.fields.thumbnailUrl": "Thumbnail URL",
    "admin.fields.youtubeUrl": "Youtube URL",
    "admin.fields.downloadUrl": "Download Link (optional)",
    "admin.status.saving": "Saving...",
    "admin.status.deleting": "Deleting...",
    "admin.delete.confirm": "Confirm Delete",
    "admin.delete.message": "Are you sure you want to delete this item? This action cannot be undone.",
    "nav.settings": "Settings",
    "settings.title": "Settings",
    "settings.subtitle": "Customize your interface and experience.",
    "settings.mouse_glow.title": "Mouse Cursor LED",
    "settings.mouse_glow.enable": "Toggle LED Glow",
    "settings.mouse_glow.mode": "RGB Effect Mode",
    "settings.mouse_glow.mode.rgb_shift": "Smooth RGB Shift",
    "settings.mouse_glow.mode.rgb_wave": "Flashing RGB Wave",
    "settings.mouse_glow.mode.solid": "Solid Color",
    "settings.mouse_glow.color": "Select LED Color",
    "settings.mouse_glow.brightness": "LED Brightness",
    "settings.mouse_glow.size": "Glow Size / Radius",
    "settings.low_end_mode.title": "Low-End Device Mode",
    "settings.low_end_mode.desc": "Disables all visual effects (Glow, Blur, 3D, Particles) for smoother performance on weaker devices. Saves battery.",
    "footer.desc": "Community-built database for PvZ mods, fusions, and videos.",
    "footer.content": "CONTENT",
    "footer.admin": "ADMIN",
  },
};

export const useLanguage = create<LanguageState>()(
  persist(
    (set, get) => ({
      language: "vi",
      setLanguage: (lang) => set({ language: lang }),
      t: (key) => {
        const lang = get().language;
        return translations[lang][key as keyof (typeof translations)["vi"]] || key;
      },
    }),
    { name: "pvz-language" },
  ),
);

// Memory cache for dynamic translations
import * as React from "react";
const translationCache = new Map<string, string>();

export function useTranslateText(text: string | null | undefined): string {
  const { language } = useLanguage();
  const [translated, setTranslated] = React.useState<string>(text || "");

  React.useEffect(() => {
    if (!text) {
      setTranslated("");
      return;
    }

    if (language === "vi") {
      setTranslated(text);
      return;
    }

    const cacheKey = `${language}:${text}`;
    if (translationCache.has(cacheKey)) {
      setTranslated(translationCache.get(cacheKey)!);
      return;
    }

    let isMounted = true;
    fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=vi&tl=en&dt=t&q=${encodeURIComponent(text)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data && data[0]) {
          const result = data[0].map((item: any) => item[0]).join("");
          translationCache.set(cacheKey, result);
          if (isMounted) setTranslated(result);
        }
      })
      .catch(() => {
        if (isMounted) setTranslated(text);
      });

    return () => {
      isMounted = false;
    };
  }, [text, language]);

  return translated;
}

export function AutoTranslate({ text }: { text: string | null | undefined }) {
  const translated = useTranslateText(text);
  return React.createElement(React.Fragment, null, translated);
}
