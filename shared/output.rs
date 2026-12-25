use std::path::PathBuf;
// Collision-free names for automatic outputs, including same-stem batch inputs.
pub fn unused_output(p: PathBuf) -> PathBuf {
    if !p.exists() {
        return p;
    }
    let stem = p.file_stem().unwrap_or_default().to_string_lossy();
    let ext = p.extension().unwrap_or_default().to_string_lossy();
    for n in 2u64.. {
        let next = p.with_file_name(format!("{stem} ({n}).{ext}"));
        if !next.exists() {
            return next;
        }
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn existing_auto_outputs_are_preserved() {
        let d = std::env::temp_dir().join(format!("veyl-path-test-{}", std::process::id()));
        std::fs::create_dir(&d).unwrap();
        let p = d.join("track_converted.webp");
        assert_eq!(unused_output(p.clone()), p);
        std::fs::write(&p, b"first").unwrap();
        let p2 = unused_output(p.clone());
        assert_eq!(p2, d.join("track_converted (2).webp"));
        std::fs::write(&p2, b"second").unwrap();
        assert_eq!(unused_output(p.clone()), d.join("track_converted (3).webp"));
        assert_eq!(std::fs::read(&p).unwrap(), b"first");
        std::fs::remove_file(&p).unwrap();
        std::fs::remove_file(p2).unwrap();
        std::fs::remove_dir(d).unwrap();
    }
}
