//! Windows GPU Engine fallback. Collection only runs in the Activity worker.
//! Group process counters for the same physical engine across processes.
pub fn busiest<'a>(samples: impl IntoIterator<Item = (&'a str, f64)>) -> Option<u32> {
    use std::collections::HashMap;
    let mut busy = HashMap::new();
    for (name, value) in samples {
        if !value.is_finite() || value < 0.0 {
            continue;
        }
        let Some((_, key)) = name.split_once("_luid_") else {
            continue;
        };
        *busy
            .entry(key.split('#').next().unwrap_or(key))
            .or_insert(0.) += value;
    }
    busy.values().map(|v| v.round().min(100.) as u32).max()
}

#[cfg(windows)]
pub fn read() -> Option<u32> {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::System::Performance::*;
    struct Query(PDH_HQUERY);
    impl Drop for Query {
        fn drop(&mut self) {
            unsafe {
                PdhCloseQuery(self.0);
            }
        }
    }
    // The typed buffer gives PDH the alignment it requires. Strings are stored
    // inside this same allocation. Copy each name while the allocation is live.
    unsafe {
        let mut handle = null_mut();
        if PdhOpenQueryW(null(), 0, &mut handle) != 0 {
            return None;
        }
        let query = Query(handle);
        let path: Vec<u16> = r"\GPU Engine(*)\Utilization Percentage"
            .encode_utf16()
            .chain([0])
            .collect();
        let mut counter = null_mut();
        if PdhAddEnglishCounterW(query.0, path.as_ptr(), 0, &mut counter) != 0
            || PdhCollectQueryData(query.0) != 0
        {
            return None;
        }
        std::thread::sleep(std::time::Duration::from_millis(175));
        if PdhCollectQueryData(query.0) != 0 {
            return None;
        }
        let mut size = 0;
        let mut count = 0;
        if PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut size, &mut count, null_mut())
            != PDH_MORE_DATA
            || size == 0
            || size > 8 * 1024 * 1024
        {
            return None;
        }
        let mut buf = vec![0u64; (size as usize).div_ceil(8)];
        let base = buf.as_mut_ptr().cast::<PDH_FMT_COUNTERVALUE_ITEM_W>();
        if PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut size, &mut count, base) != 0
            || count as usize > buf.len() * 8 / std::mem::size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>()
        {
            return None;
        }
        let mut pairs = Vec::new();
        let lo = base as usize;
        let hi = lo + buf.len() * 8;
        for item in std::slice::from_raw_parts(base, count as usize) {
            if item.FmtValue.CStatus > 1 {
                continue;
            }
            let ptr = item.szName as usize;
            if ptr < lo || ptr >= hi || ptr % 2 != 0 {
                continue;
            }
            let text = std::slice::from_raw_parts(item.szName, ((hi - ptr) / 2).min(1024));
            let Some(end) = text.iter().position(|&c| c == 0) else {
                continue;
            };
            pairs.push((
                String::from_utf16_lossy(&text[..end]),
                item.FmtValue.Anonymous.doubleValue,
            ));
        }
        busiest(pairs.iter().map(|(name, v)| (name.as_str(), *v)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn per_engine() {
        assert_eq!(
            busiest([
                ("pid_1_luid_A_eng_0", 22.),
                ("pid_2_luid_A_eng_0", 44.),
                ("pid_3_luid_A_eng_1", 49.),
                ("pid_3_luid_B_eng_0", 19.)
            ]),
            Some(66)
        );
        assert_eq!(busiest([("pid_4_luid_B", 110.)]), Some(100));
        assert_eq!(busiest([("pid_1_luid_A", f64::NAN), ("_Total", 18.)]), None);
    }
}
