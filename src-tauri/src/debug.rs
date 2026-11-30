/// Prints only in debug builds. Expands to a block so it can be used where an
/// expression is expected, e.g. as a match arm.
#[macro_export]
macro_rules! println {
    ($($rest:tt)*) => {{
        #[cfg(debug_assertions)]
        std::println!($($rest)*);
    }};
}
