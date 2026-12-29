use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

use serde::Serialize;

use crate::archive_writer::ProgressUpdate;

#[derive(Clone, Serialize)]
pub(crate) struct LiveProgress {
    pub stage: String,
    pub current_item: String,
    pub processed_bytes: u64,
    pub total_bytes: u64,
    pub stored_bytes: u64,
    pub speed_bytes_per_sec: u64,
    pub percent: u8,
}

fn progress_registry() -> &'static Mutex<HashMap<String, LiveProgress>> {
    static REG: OnceLock<Mutex<HashMap<String, LiveProgress>>> = OnceLock::new();
    REG.get_or_init(|| Mutex::new(HashMap::new()))
}

pub(crate) fn update_progress(job_id: &str, snap: LiveProgress) {
    if let Ok(mut guard) = progress_registry().lock() {
        guard.insert(job_id.to_string(), snap);
    }
}

pub(crate) fn get_progress(job_id: &str) -> Option<LiveProgress> {
    progress_registry()
        .lock()
        .ok()
        .and_then(|g| g.get(job_id).cloned())
}

pub(crate) fn remove_progress(job_id: &str) {
    if let Ok(mut guard) = progress_registry().lock() {
        guard.remove(job_id);
    }
}

pub(crate) fn make_progress_callback(
    job_id: String,
    started_at: Instant,
) -> impl FnMut(ProgressUpdate) {
    move |update: ProgressUpdate| {
        let elapsed_secs = started_at.elapsed().as_secs_f64();
        let speed_bytes_per_sec = if elapsed_secs > 0.0 {
            (update.processed_bytes as f64 / elapsed_secs) as u64
        } else {
            0
        };
        let percent = if update.total_bytes > 0 {
            ((update.processed_bytes.saturating_mul(100)) / update.total_bytes).min(99) as u8
        } else {
            0
        };
        update_progress(
            &job_id,
            LiveProgress {
                stage: update.stage,
                current_item: update.current_item,
                processed_bytes: update.processed_bytes,
                total_bytes: update.total_bytes,
                stored_bytes: update.stored_bytes,
                speed_bytes_per_sec,
                percent,
            },
        );
    }
}
