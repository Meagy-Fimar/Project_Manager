/// 窗口失焦或最小化进入后台时，降低进程优先级并修剪工作集内存，避免影响其他软件流畅度
pub fn enter_low_power_mode() {
    #[cfg(target_os = "windows")]
    unsafe {
        use windows_sys::Win32::System::Memory::SetProcessWorkingSetSizeEx;
        use windows_sys::Win32::System::Threading::{
            GetCurrentProcess, SetPriorityClass, BELOW_NORMAL_PRIORITY_CLASS,
        };
        let handle = GetCurrentProcess();
        let _ = SetPriorityClass(handle, BELOW_NORMAL_PRIORITY_CLASS);
        let _ = SetProcessWorkingSetSizeEx(handle, usize::MAX, usize::MAX, 0);
    }
}

/// 窗口恢复前台时，立即恢复标准优先级
pub fn restore_normal_power_mode() {
    #[cfg(target_os = "windows")]
    unsafe {
        use windows_sys::Win32::System::Threading::{
            GetCurrentProcess, SetPriorityClass, NORMAL_PRIORITY_CLASS,
        };
        let handle = GetCurrentProcess();
        let _ = SetPriorityClass(handle, NORMAL_PRIORITY_CLASS);
    }
}
