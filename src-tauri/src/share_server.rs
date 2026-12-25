use qrcode::render::svg;
use qrcode::QrCode;
use serde::Serialize;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio::time::{timeout, Duration};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QrShareInfo {
    pub url: String,
    pub svg: String,
    pub file_name: String,
    pub size_label: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QrStatusEvent {
    pub state: String,
    pub detail: String,
}

pub struct ShareServerHandle {
    shutdown_tx: Mutex<Option<oneshot::Sender<()>>>,
}

impl ShareServerHandle {
    pub fn new() -> Self {
        Self {
            shutdown_tx: Mutex::new(None),
        }
    }

    pub fn stop(&self) {
        if let Ok(mut guard) = self.shutdown_tx.lock() {
            if let Some(tx) = guard.take() {
                let _ = tx.send(());
            }
        }
    }

    pub async fn start_file_share(
        &self,
        app: AppHandle,
        file_path: String,
    ) -> Result<QrShareInfo, String> {
        self.stop();

        let path = Path::new(&file_path);
        if !path.exists() || !path.is_file() {
            return Err("File not found or is a folder.".to_string());
        }

        let file_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("file")
            .to_string();
        let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
        let bytes_len = meta.len();
        let size_label = if bytes_len >= 1_048_576 {
            format!("{:.1} MB", bytes_len as f64 / 1_048_576.0)
        } else {
            format!("{} KB", (bytes_len / 1024).max(1))
        };

        let lan_ip = get_local_lan_ip().ok_or("Connect both devices to the same Wi-Fi.")?;
        let mut nonce = [0u8; 16];
        getrandom::fill(&mut nonce).map_err(|e| e.to_string())?;
        let route = format!("/{route:032x}/", route = u128::from_le_bytes(nonce));
        let listener = TcpListener::bind((lan_ip.as_str(), 0))
            .await
            .map_err(|e| format!("Port bind failed: {}", e))?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let url = format!("http://{}:{}{}", lan_ip, port, route);

        let code = QrCode::new(url.as_bytes()).map_err(|e| e.to_string())?;
        let svg_str = code
            .render::<svg::Color>()
            .min_dimensions(176, 176)
            .dark_color(svg::Color("#000000"))
            .light_color(svg::Color("#ffffff"))
            .build();

        let (tx, mut rx) = oneshot::channel::<()>();
        if let Ok(mut guard) = self.shutdown_tx.lock() {
            *guard = Some(tx);
        }

        let name = file_name.clone();
        let size = size_label.clone();
        let file = tokio::fs::File::open(&file_path)
            .await
            .map_err(|e| e.to_string())?;
        let transferring = Arc::new(AtomicBool::new(false));
        let transferring_watch = Arc::clone(&transferring);
        let app_for_serve = app.clone();

        tokio::spawn(async move {
            let _ = app_for_serve.emit(
                "qr-status",
                QrStatusEvent {
                    state: "ready".into(),
                    detail: "Scan with phone camera".into(),
                },
            );
            let serving = serve(listener, file, name, size, route, app_for_serve.clone(), transferring);
            tokio::pin!(serving);
            let idle_deadline = tokio::time::sleep(Duration::from_secs(120));
            tokio::pin!(idle_deadline);

            loop {
                tokio::select! {
                    _ = &mut rx => { break; }
                    _ = &mut serving => { break; }
                    _ = &mut idle_deadline => {
                        if transferring_watch.load(Ordering::Acquire) {
                            idle_deadline.as_mut().reset(tokio::time::Instant::now() + Duration::from_secs(60));
                        } else {
                            let _ = app_for_serve.emit("qr-status", QrStatusEvent {
                                state: "expired".into(),
                                detail: "Share link expired".into(),
                            });
                            break;
                        }
                    }
                }
            }
        });

        Ok(QrShareInfo {
            url,
            svg: svg_str,
            file_name,
            size_label,
        })
    }
}

fn get_local_lan_ip() -> Option<String> {
    let sock = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("8.8.8.8:80").ok()?;
    let addr = sock.local_addr().ok()?;
    Some(addr.ip().to_string())
}

async fn serve(
    listener: TcpListener,
    mut file: tokio::fs::File,
    name: String,
    size: String,
    route: String,
    app: AppHandle,
    transferring: Arc<AtomicBool>,
) {
    use tokio::io::AsyncSeekExt;
    let label = name
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    let body = format!(
        r#"<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VEYL Drop</title>
    <style>body{{margin:0;background:#0a101a;color:white;display:grid;place-items:center;min-height:100svh;font:16px system-ui}}main{{max-width:80vw;text-align:center;overflow-wrap:anywhere}}small{{color:#9bbce4;letter-spacing:.15em}}a{{display:block;background:#abf3cf;color:#071627;padding:15px;border-radius:50px;text-decoration:none;font-weight:700;margin-top:24px}}</style>
    <main><small>VEYL &nbsp; / &nbsp; DROP</small><h2>{label}</h2>{size}<a href="download">Download file</a></main>"#
    );
    let encoded = urlencoding::encode(&name);
    let download = format!("{route}download");

    while let Ok((mut stream, _)) = listener.accept().await {
        let mut buf = [0u8; 2048];
        let Ok(Ok(n)) = timeout(Duration::from_secs(4), stream.read(&mut buf)).await else {
            continue;
        };
        let req = String::from_utf8_lossy(&buf[..n]);
        let mut parts = req.lines().next().unwrap_or("").split_ascii_whitespace();
        match (parts.next(), parts.next()) {
            (Some("GET"), Some(uri)) if uri == route => {
                let _ = app.emit(
                    "qr-status",
                    QrStatusEvent {
                        state: "connected".into(),
                        detail: "Phone connected · Tap Download".into(),
                    },
                );
                let resp = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    body.len(),
                    body
                );
                let _ = stream.write_all(resp.as_bytes()).await;
            }
            (Some("GET"), Some(uri)) if uri == download => {
                if file.rewind().await.is_err() {
                    continue;
                }
                let Ok(meta) = file.metadata().await else {
                    continue;
                };
                transferring.store(true, Ordering::Release);
                let _ = app.emit(
                    "qr-status",
                    QrStatusEvent {
                        state: "transferring".into(),
                        detail: format!("Sending {} to phone…", size),
                    },
                );
                let header = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename*=UTF-8''{}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
                    encoded,
                    meta.len()
                );
                let sent_ok = if stream.write_all(header.as_bytes()).await.is_ok() {
                    match tokio::io::copy(&mut file, &mut stream).await {
                        Ok(copied) if copied >= meta.len() => {
                            let _ = stream.flush().await;
                            true
                        }
                        _ => false,
                    }
                } else {
                    false
                };
                transferring.store(false, Ordering::Release);
                if sent_ok {
                    let _ = app.emit(
                        "qr-status",
                        QrStatusEvent {
                            state: "complete".into(),
                            detail: "Transfer complete".into(),
                        },
                    );
                    tokio::time::sleep(Duration::from_millis(1200)).await;
                    return;
                }
            }
            _ => {
                let _ = stream
                    .write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n")
                    .await;
            }
        }
    }
}
