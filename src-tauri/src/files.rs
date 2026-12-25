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

#[path = "../../shared/output.rs"]
mod output;
use output::unused_output;

/// Converts or compresses images (JPG, PNG, WEBP, BMP, PDF) natively in Rust,
/// supports Resize + Save-to-Desktop options, and delegates video/audio to FFmpeg.
pub fn convert_or_compress(
    input_path: &str,
    target_format: &str,
    quality: Option<u8>,
    resize: Option<&str>,
    save_to: Option<&str>,
    custom_out_path: Option<&str>,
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
    let custom_target = custom_out_path.map(|s| s.trim()).filter(|s| !s.is_empty());
    let custom_is_dir = custom_target.map(|p| Path::new(p).is_dir()).unwrap_or(false);
    if let Some(file) = custom_target.filter(|_| !custom_is_dir) {
        if !Path::new(file).parent().is_some_and(Path::is_dir) || Path::new(file).extension().is_none() {
            return Err("Select a valid destination again.".into());
        }
        if let (Ok(a),Ok(b))=(src.canonicalize(),Path::new(file).canonicalize()) {
            if a == b { return Err("Choose a different name to preserve the original.".into()); }
        }
    }
    let out_dir: PathBuf = if let Some(ct) = custom_target {
        let p = Path::new(ct);
        if custom_is_dir {
            p.to_path_buf()
        } else {
            p.parent().unwrap_or_else(|| Path::new(".")).to_path_buf()
        }
    } else {
        match save_to {
            Some("desktop") => dirs::desktop_dir()
                .unwrap_or_else(|| src.parent().unwrap_or_else(|| Path::new(".")).to_path_buf()),
            _ => src
                .parent()
                .unwrap_or_else(|| Path::new("."))
                .to_path_buf(),
        }
    };
    let fmt = target_format.trim().to_lowercase();

    let is_image_target = matches!(
        fmt.as_str(),
        "jpg" | "jpeg" | "png" | "webp" | "bmp" | "pdf" | "compress"
    );

    if is_image_target {
        let src_ext = src
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();
        let mut img = if src_ext == "pdf" {
            if fmt == "pdf" {
                return Err("File is already a PDF. Pick PNG, JPG, or WEBP.".to_string());
            }
            render_pdf_first_page_to_image(src)?
        } else {
            image::open(src).map_err(|e| format!("Cannot decode image ({}): {}", src_ext.to_uppercase(), e))?
        };
        let _ = fs::create_dir_all(&out_dir);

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
            let out_path = if let (Some(ct), false) = (custom_target, custom_is_dir) { PathBuf::from(ct) } else { unused_output(out_dir.join(format!("{}_converted.pdf", stem))) };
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
                unused_output(out_dir.join(format!("{}_compressed.{}", stem, target_ext))),
            )
        } else {
            let clean_ext = if fmt == "jpeg" { "jpg" } else { fmt.as_str() };
            (
                clean_ext,
                if let (Some(ct), false) = (custom_target, custom_is_dir) {
                    PathBuf::from(ct)
                } else {
                    unused_output(out_dir.join(format!("{}_converted.{}", stem, clean_ext)))
                },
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
        let out_path = if let (Some(ct), false) = (custom_target, custom_is_dir) { PathBuf::from(ct) } else { unused_output(out_dir.join(format!("{}_converted.{}", stem, fmt))) };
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


/// Opens a native Windows File Explorer "Save As" dialog (or Folder picker for batch) and returns chosen path.
pub fn pick_save_destination(default_name: &str, target_format: &str, is_batch: bool) -> Result<Option<String>, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let ext = target_format.trim().to_lowercase();
        let safe_name = default_name.replace('\'', "");
        let ps = if is_batch {
            "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Choose folder for converted files'; if ($d.ShowDialog() -eq 'OK') { Write-Output $d.SelectedPath }".to_string()
        } else {
            format!(
                "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.SaveFileDialog; $d.FileName = '{name}'; $d.Filter = '{ext_u} (*.{ext})|*.{ext}|All files (*.*)|*.*'; if ($d.ShowDialog() -eq 'OK') {{ Write-Output $d.FileName }}",
                name = safe_name,
                ext = ext,
                ext_u = ext.to_uppercase()
            )
        };
        let out = Command::new("powershell")
            .args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        let chosen = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if chosen.is_empty() {
            return Ok(None);
        }
        return Ok(Some(chosen));
    }
    #[cfg(not(windows))]
    {
        let _ = (default_name, target_format, is_batch);
        Ok(None)
    }
}


/// Render the first page directly in WinRT on the blocking conversion worker.
/// No intermediate PowerShell script or temporary file.
#[cfg(windows)]
fn render_pdf_first_page_to_image(pdf_path: &Path) -> Result<image::DynamicImage,String> {
    use windows::{core::HSTRING,Data::Pdf::{PdfDocument,PdfPageRenderOptions},Storage::{StorageFile,Streams::{DataReader,InMemoryRandomAccessStream}},Win32::System::WinRT::{RoInitialize,RoUninitialize,RO_INIT_MULTITHREADED}};
    struct Apartment;
    impl Drop for Apartment { fn drop(&mut self){unsafe {RoUninitialize()}} }
    unsafe{RoInitialize(RO_INIT_MULTITHREADED)}.map_err(|e|format!("PDF engine unavailable: {e}"))?;
    let _apt=Apartment;
    let full=std::path::absolute(pdf_path).map_err(|e|e.to_string())?;
    let file=StorageFile::GetFileFromPathAsync(&HSTRING::from(full.as_os_str())).and_then(|op|op.get())
        .map_err(|e|format!("Cannot read PDF. Check file permissions. {e}"))?;
    let doc=PdfDocument::LoadFromFileAsync(&file).and_then(|op|op.get())
        .map_err(|e|format!("Cannot open PDF. Check for a password or damaged file. {e}"))?;
    let page=doc.GetPage(0).map_err(|e|format!("Cannot read PDF page 1. {e}"))?;
    let render=||->windows::core::Result<Vec<u8>>{
        let dims=page.Size()?;
        let scale=(2400.0/dims.Width.max(dims.Height).max(1.)).min(2.0);
        let opts=PdfPageRenderOptions::new()?;
        opts.SetDestinationWidth((dims.Width*scale).round().clamp(1.,2400.) as u32)?;
        opts.SetDestinationHeight((dims.Height*scale).round().clamp(1.,2400.) as u32)?;
        let stream=InMemoryRandomAccessStream::new()?;
        page.RenderWithOptionsToStreamAsync(&stream,&opts)?.get()?;
        let len=stream.Size()?;
        if len==0 || len>36*1024*1024 {return Ok(Vec::new());}
        let input=stream.GetInputStreamAt(0)?;
        let reader=DataReader::CreateDataReader(&input)?;
        let count=reader.LoadAsync(len as u32)?.get()?;
        if count as u64!=len {return Ok(Vec::new());}
        let mut data=vec![0;count as usize];
        reader.ReadBytes(&mut data)?;
        Ok(data)
    };
    let rendered=render();
    let _=page.Close();
    let bytes=rendered.map_err(|e|format!("Windows could not render page 1. {e}"))?;
    if bytes.is_empty(){return Err("Incomplete or oversized PDF page. Try a smaller file.".into())}
    image::load_from_memory(&bytes).map_err(|e|format!("Page 1 image could not be decoded. {e}"))
}
#[cfg(not(windows))]
fn render_pdf_first_page_to_image(_: &Path)->Result<image::DynamicImage,String>{
    Err("PDF conversion requires Windows.".into())
}


/// Opens a native Windows File Explorer OpenFileDialog and returns real full file paths.
pub fn pick_input_files(multi: bool) -> Result<Vec<String>, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let multi_flag = if multi { "$true" } else { "$false" };
        let ps = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             $d = New-Object System.Windows.Forms.OpenFileDialog; \
             $d.Multiselect = {m}; \
             $d.Title = 'Select file(s) for VEYL'; \
             $d.Filter = 'All Supported (*.*)|*.*|Images & PDF|*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.gif;*.pdf|Video & Audio|*.mp4;*.mkv;*.mov;*.mp3;*.wav'; \
             if ($d.ShowDialog() -eq 'OK') {{ $d.FileNames | ForEach-Object {{ Write-Output $_ }} }}",
            m = multi_flag
        );
        let out = Command::new("powershell")
            .args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        let paths: Vec<String> = String::from_utf8_lossy(&out.stdout)
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();
        Ok(paths)
    }
    #[cfg(not(windows))]
    {
        let _ = multi;
        Ok(vec![])
    }
}
