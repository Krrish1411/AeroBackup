use std::collections::HashMap;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

use jni::objects::{JClass, JString};
use jni::sys::jstring;
use jni::JNIEnv;
use serde::Serialize;

use crate::archive_reader::{extract_entries, inspect_archive, verify_archive};
use crate::archive_writer::{create_archive, InputEntry, WriteOptions};
use crate::error::AeroError;
use crate::jni_progress::{get_progress, make_progress_callback, remove_progress};
use crate::scanner::{find_exact_duplicates, scan_storage};
use crate::ENGINE_VERSION;

fn cancel_registry() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    static REG: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
    REG.get_or_init(|| Mutex::new(HashMap::new()))
}

fn register_job(job_id: &str) -> Arc<AtomicBool> {
    let flag = Arc::new(AtomicBool::new(false));
    if let Ok(mut guard) = cancel_registry().lock() {
        guard.insert(job_id.to_string(), Arc::clone(&flag));
    }
    flag
}

fn unregister_job(job_id: &str) {
    if let Ok(mut guard) = cancel_registry().lock() {
        guard.remove(job_id);
    }
    remove_progress(job_id);
}

fn json_ok<T: Serialize>(data: &T) -> String {
    serde_json::json!({ "ok": true, "data": data }).to_string()
}

fn json_err(code: i32, msg: &str) -> String {
    serde_json::json!({ "ok": false, "code": code, "error": msg }).to_string()
}

fn aero_err_json(err: &AeroError) -> String {
    json_err(err.code(), &err.to_string())
}

fn read_jstring(env: &mut JNIEnv, input: &JString) -> Result<String, String> {
    env.get_string(input)
        .map(|s| s.into())
        .map_err(|e| format!("invalid jstring: {e}"))
}

fn read_opt_jstring(env: &mut JNIEnv, input: &JString) -> Option<String> {
    if input.is_null() {
        return None;
    }
    env.get_string(input)
        .ok()
        .map(|s| String::from(s))
        .filter(|s| !s.is_empty())
}

fn to_jstring(env: &mut JNIEnv, value: String) -> jstring {
    match env.new_string(value) {
        Ok(s) => s.into_raw(),
        Err(_) => std::ptr::null_mut(),
    }
}

fn run_guarded(env: &mut JNIEnv, f: impl FnOnce(&mut JNIEnv) -> String) -> jstring {
    let json = match catch_unwind(AssertUnwindSafe(|| f(env))) {
        Ok(res) => res,
        Err(_) => json_err(-99, "internal rust panic prevented across FFI"),
    };
    to_jstring(env, json)
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeEngineVersion(
    mut env: JNIEnv,
    _class: JClass,
) -> jstring {
    run_guarded(&mut env, |_| json_ok(&ENGINE_VERSION))
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeCancelJob(
    mut env: JNIEnv,
    _class: JClass,
    job_id: JString,
) -> jstring {
    run_guarded(&mut env, |env| {
        let Ok(id) = read_jstring(env, &job_id) else {
            return json_err(-10, "invalid jobId");
        };
        if let Ok(guard) = cancel_registry().lock() {
            if let Some(flag) = guard.get(&id) {
                flag.store(true, Ordering::Relaxed);
            }
        }
        json_ok(&true)
    })
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeGetJobProgress(
    mut env: JNIEnv,
    _class: JClass,
    job_id: JString,
) -> jstring {
    run_guarded(&mut env, |env| {
        let Ok(id) = read_jstring(env, &job_id) else {
            return json_err(-10, "invalid jobId");
        };
        let snap = get_progress(&id);
        json_ok(&snap)
    })
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeCreateArchive(
    mut env: JNIEnv,
    _class: JClass,
    job_id: JString,
    entries_json: JString,
    output_path: JString,
    options_json: JString,
) -> jstring {
    run_guarded(&mut env, |env| {
        let id = match read_jstring(env, &job_id) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let entries_str = match read_jstring(env, &entries_json) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let out_path = match read_jstring(env, &output_path) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let opts_str = match read_jstring(env, &options_json) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let entries: Vec<InputEntry> = match serde_json::from_str(&entries_str) {
            Ok(v) => v,
            Err(e) => return json_err(-2, &e.to_string()),
        };
        let opts: WriteOptions = match serde_json::from_str(&opts_str) {
            Ok(v) => v,
            Err(e) => return json_err(-2, &e.to_string()),
        };
        let flag = register_job(&id);
        let on_progress = make_progress_callback(id.clone(), Instant::now());
        let result = create_archive(&entries, &out_path, &opts, &flag, on_progress);
        unregister_job(&id);
        match result {
            Ok(manifest) => json_ok(&manifest),
            Err(e) => aero_err_json(&e),
        }
    })
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeInspectArchive(
    mut env: JNIEnv,
    _class: JClass,
    archive_path: JString,
    passphrase: JString,
) -> jstring {
    run_guarded(&mut env, |env| {
        let path = match read_jstring(env, &archive_path) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let pw = read_opt_jstring(env, &passphrase);
        match inspect_archive(&path, pw.as_deref()) {
            Ok(manifest) => json_ok(&manifest),
            Err(e) => aero_err_json(&e),
        }
    })
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeVerifyArchive(
    mut env: JNIEnv,
    _class: JClass,
    job_id: JString,
    archive_path: JString,
    passphrase: JString,
) -> jstring {
    run_guarded(&mut env, |env| {
        let id = match read_jstring(env, &job_id) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let path = match read_jstring(env, &archive_path) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let pw = read_opt_jstring(env, &passphrase);
        let flag = register_job(&id);
        let on_progress = make_progress_callback(id.clone(), Instant::now());
        let result = verify_archive(&path, pw.as_deref(), &flag, on_progress);
        unregister_job(&id);
        match result {
            Ok(report) => json_ok(&report),
            Err(e) => aero_err_json(&e),
        }
    })
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeExtractEntries(
    mut env: JNIEnv,
    _class: JClass,
    job_id: JString,
    archive_path: JString,
    selected_json: JString,
    dest_dir: JString,
    passphrase: JString,
) -> jstring {
    run_guarded(&mut env, |env| {
        let id = match read_jstring(env, &job_id) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let path = match read_jstring(env, &archive_path) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let sel_str = match read_jstring(env, &selected_json) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let dest = match read_jstring(env, &dest_dir) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let selected: Vec<String> = match serde_json::from_str(&sel_str) {
            Ok(v) => v,
            Err(e) => return json_err(-2, &e.to_string()),
        };
        let pw = read_opt_jstring(env, &passphrase);
        let flag = register_job(&id);
        let on_progress = make_progress_callback(id.clone(), Instant::now());
        let result = extract_entries(&path, &selected, &dest, pw.as_deref(), &flag, on_progress);
        unregister_job(&id);
        match result {
            Ok(count) => json_ok(&count),
            Err(e) => aero_err_json(&e),
        }
    })
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeScanStorage(
    mut env: JNIEnv,
    _class: JClass,
    job_id: JString,
    roots_json: JString,
) -> jstring {
    run_guarded(&mut env, |env| {
        let id = match read_jstring(env, &job_id) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let roots_str = match read_jstring(env, &roots_json) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let roots: Vec<String> = match serde_json::from_str(&roots_str) {
            Ok(v) => v,
            Err(e) => return json_err(-2, &e.to_string()),
        };
        let flag = register_job(&id);
        let result = scan_storage(&roots, &flag);
        unregister_job(&id);
        match result {
            Ok(scan) => json_ok(&scan),
            Err(e) => aero_err_json(&e),
        }
    })
}

#[no_mangle]
pub extern "system" fn Java_io_github_krrish1411_aerobackup_AeroCoreNative_nativeFindDuplicates(
    mut env: JNIEnv,
    _class: JClass,
    job_id: JString,
    roots_json: JString,
    min_bytes: i64,
) -> jstring {
    run_guarded(&mut env, |env| {
        let id = match read_jstring(env, &job_id) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let roots_str = match read_jstring(env, &roots_json) {
            Ok(v) => v,
            Err(e) => return json_err(-10, &e),
        };
        let roots: Vec<String> = match serde_json::from_str(&roots_str) {
            Ok(v) => v,
            Err(e) => return json_err(-2, &e.to_string()),
        };
        let flag = register_job(&id);
        let result = find_exact_duplicates(&roots, min_bytes.max(0) as u64, &flag);
        unregister_job(&id);
        match result {
            Ok(groups) => json_ok(&groups),
            Err(e) => aero_err_json(&e),
        }
    })
}
