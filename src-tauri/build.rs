use std::{fs, fs::File, path::Path};
use image::{Rgba, RgbaImage};
use ico::{IconDir, IconDirEntry, IconImage, ResourceType};

fn icon(size: u32) -> RgbaImage {
    RgbaImage::from_fn(size, size, |x, y| {
        let u = x * 16 / size;
        let v = y * 16 / size;
        let color = if u >= 3 && u <= 12 && v >= 3 && v <= 12 {
            if v <= 6 { [76, 175, 80, 255] }
            else if (u + v) % 4 < 2 { [135, 88, 52, 255] }
            else { [100, 63, 38, 255] }
        } else { [24, 35, 52, 255] };
        Rgba(color)
    })
}
fn generate_icons(dir: &Path) {
    fs::create_dir_all(dir).expect("create icons directory");
    for (name, size) in [("icon.png", 256), ("32x32.png", 32), ("128x128.png", 128), ("128x128@2x.png", 256)] {
        icon(size).save(dir.join(name)).expect("save PNG icon");
    }
    let mut ico = IconDir::new(ResourceType::Icon);
    for size in [16, 32, 48, 64, 128, 256] {
        let image = icon(size);
        let entry = IconDirEntry::encode(&IconImage::from_rgba_data(size, size, image.into_raw())).expect("encode ICO entry");
        ico.add_entry(entry);
    }
    ico.write(File::create(dir.join("icon.ico")).expect("create ICO")).expect("write ICO");
}
fn main() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("icons");
    generate_icons(&dir);
    tauri_build::build();
}
