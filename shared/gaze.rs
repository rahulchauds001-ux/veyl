// Screen coordinates and WebView fractions share the same physical window origin.
// Saturate gently so wide monitors do not pin the eyes at the edge.
pub fn direction(
    x: i32,
    y: i32,
    left: i32,
    top: i32,
    width: i32,
    height: i32,
    anchor: [f64; 2],
) -> (i8, i8) {
    let w = f64::from(width.max(1));
    let h = f64::from(height.max(1));
    let dx = (x as f64 - left as f64 - w * anchor[0].clamp(0., 1.)) / w;
    let dy = (y as f64 - top as f64 - h * anchor[1].clamp(0., 1.)) / w;
    let project = |v: f64, k: f64| (14.0 * v / (v.abs() + k)).round() as i8;
    (project(dx, 0.22), project(dy, 0.34))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn compact_and_open_land_on_actual_eye_center() {
        for scale in [1, 2, 3] {
            for x in [98, 320] {
                let aim = |cx, cy| {
                    direction(
                        -1920 + cx * scale,
                        cy * scale,
                        -1920,
                        0,
                        800 * scale,
                        400 * scale,
                        [x as f64 / 800., 0.05],
                    )
                };
                assert_eq!(aim(x, 20), (0, 0));
                assert!(aim(x - 120, 10).0 < 0 && aim(x + 110, 280).0 > 0 && aim(x, 340).1 > 0);
            }
        }
    }
    #[test]
    fn wide_display_motion_is_visible() {
        let a = |x| direction(x, 740, 600, 0, 740, 320, [0.35, 0.05]).0;
        assert!(a(0) < a(440) && a(440) < a(870) && a(870) < a(1440) && a(1440) < a(2200));
    }
}
