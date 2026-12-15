use image::imageops::FilterType;
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertResult {
    pub output_path: String,
    pub original_kb: u64,
    pub output_kb: u64,
    pub saved_percent: i32,
}

/// Moves a file or folder safely to the Windows Recycle Bin (or permanently if requested).
pub fn delete_path(path_str: &str, permanent: bool) -> Result<String, String> {
    let path = Path::new(path_str);
    if !path.exists() {
        return Err("File no longer exists.".to_string());
    }
    if permanent {
        if path.is_dir() {
            fs::remove_dir_all(path).map_err(|e| e.to_string())?;
        } else {
            fs::remove_file(path).map_err(|e| e.to_string())?;
        }
        Ok(format!(
            "Permanently deleted {}",
            path.file_name().unwrap_or_default().to_string_lossy()
        ))
    } else {
        trash::delete(path).map_err(|e| format!("Recycle Bin error: {}", e))?;
        Ok(format!(
            "Moved {} to Recycle Bin",
            path.file_name().unwrap_or_default().to_string_lossy()
        ))
    }
}

/// Converts or compresses images (JPG, PNG, WEBP, BMP, PDF) natively in Rust,
/// supports Resize + Save-to-Desktop options, and delegates video/audio to FFmpeg.
pub fn convert_or_compress(
    input_path: &str,
    target_format: &str,
    quality: Option<u8>,
    resize: Option<&str>,
    save_to: Option<&str>,
) -> Result<ConvertResult, String> {
    let src = Path::new(input_path);
    if !src.exists() {
        return Err("Source file not found.".to_string());
    }

    let original_bytes = fs::metadata(src).map(|m| m.len()).unwrap_or(0);
    let stem = src
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("converted");
    let out_dir: PathBuf = match save_to {
        Some("desktop") => dirs::desktop_dir()
            .unwrap_or_else(|| src.parent().unwrap_or_else(|| Path::new(".")).to_path_buf()),
        _ => src
            .parent()
            .unwrap_or_else(|| Path::new("."))
            .to_path_buf(),
    };
    let fmt = target_format.trim().to_lowercase();

    let is_image_target = matches!(
        fmt.as_str(),
        "jpg" | "jpeg" | "png" | "webp" | "bmp" | "pdf" | "compress"
    );

    if is_image_target {
        let mut img = image::open(src).map_err(|e| format!("Cannot decode image: {}", e))?;

        // Optional Lanczos3 high-quality resize
        if let Some(r) = resize {
            let (w, h) = (img.width(), img.height());
            match r {
                "1920" if w > 1920 => img = img.resize(1920, 1920, FilterType::Lanczos3),
                "1280" if w > 1280 => img = img.resize(1280, 1280, FilterType::Lanczos3),
                "800" if w > 800 => img = img.resize(800, 800, FilterType::Lanczos3),
                "50%" => img = img.resize((w / 2).max(1), (h / 2).max(1), FilterType::Lanczos3),
                _ => {}
            }
        }

        if fmt == "pdf" {
            let out_path = out_dir.join(format!("{}_converted.pdf", stem));
            let rgb = img.to_rgb8();
            let (pw, ph) = (rgb.width(), rgb.height());
            let mut jpeg_buf: Vec<u8> = Vec::new();
            let q = quality.unwrap_or(85).clamp(30, 100);
            let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg_buf, q);
            encoder
                .encode_image(&rgb)
                .map_err(|e| format!("PDF JPEG encode error: {}", e))?;
            write_single_image_pdf(&out_path, pw, ph, &jpeg_buf)?;

            let out_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
            let saved = calc_saved(original_bytes, out_bytes);
            return Ok(ConvertResult {
                output_path: out_path.to_string_lossy().into_owned(),
                original_kb: (original_bytes / 1024).max(1),
                output_kb: (out_bytes / 1024).max(1),
                saved_percent: saved,
            });
        }

        let (ext, out_path): (&str, PathBuf) = if fmt == "compress" {
            let orig_ext = src
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("jpg")
                .to_lowercase();
            let target_ext = if orig_ext == "png" { "webp" } else { "jpg" };
            (
                target_ext,
                out_dir.join(format!("{}_compressed.{}", stem, target_ext)),
            )
        } else {
            let clean_ext = if fmt == "jpeg" { "jpg" } else { fmt.as_str() };
            (
                clean_ext,
                out_dir.join(format!("{}_converted.{}", stem, clean_ext)),
            )
        };

        if ext == "jpg" {
            let rgb = img.to_rgb8();
            let mut file = fs::File::create(&out_path).map_err(|e| e.to_string())?;
            let q = quality
                .unwrap_or(if fmt == "compress" { 74 } else { 88 })
                .clamp(30, 100);
            let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut file, q);
            encoder
                .encode_image(&rgb)
                .map_err(|e| format!("JPEG encode error: {}", e))?;
        } else {
            img.save(&out_path)
                .map_err(|e| format!("Save error: {}", e))?;
        }

        let out_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
        return Ok(ConvertResult {
            output_path: out_path.to_string_lossy().into_owned(),
            original_kb: (original_bytes / 1024).max(1),
            output_kb: (out_bytes / 1024).max(1),
            saved_percent: calc_saved(original_bytes, out_bytes),
        });
    }

    // Video / Audio conversion via FFmpeg (spawned on-demand, 0 MB idle RAM)
    if matches!(fmt.as_str(), "mp4" | "mp3" | "wav" | "gif") {
        let out_path = out_dir.join(format!("{}_converted.{}", stem, fmt));
        let mut args: Vec<String> = vec!["-y".into(), "-i".into(), input_path.into()];
        if fmt == "mp4" {
            let crf = match quality.unwrap_or(80) {
                0..=50 => "30",
                51..=75 => "26",
                _ => "22",
            };
            args.extend(["-vcodec".into(), "libx264".into(), "-crf".into(), crf.into()]);
        }
        args.push(out_path.to_string_lossy().into_owned());

        let status = Command::new("ffmpeg")
            .args(&args)
            .status()
            .map_err(|_| {
                "FFmpeg not found in PATH. Install via: winget install Gyan.FFmpeg".to_string()
            })?;

        if !status.success() {
            return Err("FFmpeg conversion failed for this file.".to_string());
        }

        let out_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
        return Ok(ConvertResult {
            output_path: out_path.to_string_lossy().into_owned(),
            original_kb: (original_bytes / 1024).max(1),
            output_kb: (out_bytes / 1024).max(1),
            saved_percent: calc_saved(original_bytes, out_bytes),
        });
    }

    Err(format!("Unsupported target format: {}", target_format))
}

fn calc_saved(original_bytes: u64, out_bytes: u64) -> i32 {
    if original_bytes > 0 {
        (((original_bytes as f64 - out_bytes as f64) / original_bytes as f64) * 100.0).round()
            as i32
    } else {
        0
    }
}

/// Writes a valid PDF 1.4 wrapping raw JPEG bytes with exact image dimensions (zero external crates).
fn write_single_image_pdf(
    out_path: &Path,
    width: u32,
    height: u32,
    jpeg_bytes: &[u8],
) -> Result<(), String> {
    let mut pdf: Vec<u8> = Vec::with_capacity(jpeg_bytes.len() + 1024);
    let mut offsets: Vec<usize> = Vec::with_capacity(6);

    pdf.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

    offsets.push(pdf.len());
    pdf.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    offsets.push(pdf.len());
    pdf.extend_from_slice(b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

    offsets.push(pdf.len());
    let page_obj = format!(
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {} {}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
        width, height
    );
    pdf.extend_from_slice(page_obj.as_bytes());

    offsets.push(pdf.len());
    let img_header = format!(
        "4 0 obj\n<< /Type /XObject /Subtype /Image /Width {} /Height {} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
        width,
        height,
        jpeg_bytes.len()
    );
    pdf.extend_from_slice(img_header.as_bytes());
    pdf.extend_from_slice(jpeg_bytes);
    pdf.extend_from_slice(b"\nendstream\nendobj\n");

    offsets.push(pdf.len());
    let content_stream = format!("q {} 0 0 {} 0 0 cm /Im0 Do Q\n", width, height);
    let content_obj = format!(
        "5 0 obj\n<< /Length {} >>\nstream\n{}endstream\nendobj\n",
        content_stream.len(),
        content_stream
    );
    pdf.extend_from_slice(content_obj.as_bytes());

    let xref_pos = pdf.len();
    pdf.extend_from_slice(b"xref\n0 6\n0000000000 65535 f \n");
    for off in &offsets {
        pdf.extend_from_slice(format!("{:010} 00000 n \n", off).as_bytes());
    }
    let trailer = format!(
        "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
        xref_pos
    );
    pdf.extend_from_slice(trailer.as_bytes());

    let mut file = fs::File::create(out_path).map_err(|e| e.to_string())?;
    file.write_all(&pdf).map_err(|e| e.to_string())
}


/// Copies an image file directly into the Windows clipboard as RGBA pixels (instant paste in WhatsApp/Discord).
pub fn copy_image_to_clipboard(path_str: &str) -> Result<String, String> {
    let path = Path::new(path_str);
    if !path.exists() {
        return Err("Image file not found.".to_string());
    }
    let img = image::open(path).map_err(|e| format!("Cannot decode image: {}", e))?;
    let rgba = img.to_rgba8();
    let (w, h) = (rgba.width() as usize, rgba.height() as usize);
    let data = arboard::ImageData {
        width: w,
        height: h,
        bytes: std::borrow::Cow::Owned(rgba.into_raw()),
    };
    let mut cb = arboard::Clipboard::new().map_err(|e| format!("Clipboard error: {}", e))?;
    cb.set_image(data)
        .map_err(|e| format!("Failed to copy image: {}", e))?;
    Ok("Copied image to clipboard".to_string())
}

/// Reveals a file or folder in Windows File Explorer with the item selected.
pub fn reveal_in_explorer(path_str: &str) -> Result<(), String> {
    let path = Path::new(path_str);
    if !path.exists() {
        return Err("Path no longer exists.".to_string());
    }
    #[cfg(windows)]
    {
        Command::new("explorer")
            .arg(format!("/select,{}", path_str))
            .spawn()
            .map_err(|e| format!("Explorer launch error: {}", e))?;
    }
    Ok(())
}
