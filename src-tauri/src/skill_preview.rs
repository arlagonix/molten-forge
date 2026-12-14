//! Read-only, bounded skill metadata and directory previews.
use std::{fs, io::Read, path::{Path, PathBuf}};

const FRONTMATTER_LIMIT: u64 = 16 * 1024;
const MAX_DEPTH: usize = 3;
const MAX_ENTRIES: usize = 50;
const MAX_SCANNED: usize = 256;

fn parse_frontmatter(text: &str) -> (String, String) {
    let mut lines = text.trim_start_matches('\u{feff}').lines();
    if lines.next().map(str::trim_end) != Some("---") {
        return (String::new(), String::new());
    }
    let mut yaml = String::new();
    let mut closed = false;
    for line in lines {
        // An indented `---` inside a block scalar is content, not a delimiter.
        if line.trim_end() == "---" {
            closed = true;
            break;
        }
        yaml.push_str(line);
        yaml.push('\n');
    }
    if !closed { return (String::new(), String::new()); }
    let Ok(value) = serde_yaml_ng::from_str::<serde_yaml_ng::Value>(&yaml) else {
        return (String::new(), String::new());
    };
    let field = |key: &str| value.get(key).and_then(serde_yaml_ng::Value::as_str).unwrap_or_default().to_owned();
    (field("name"), field("description"))
}

pub(crate) fn read_frontmatter(path: &Path) -> (String, String) {
    let mut bytes = Vec::new();
    if fs::File::open(path).and_then(|file| file.take(FRONTMATTER_LIMIT).read_to_end(&mut bytes)).is_err() {
        return (String::new(), String::new());
    }
    parse_frontmatter(&String::from_utf8_lossy(&bytes))
}

fn ignored_name(name: &str) -> bool {
    matches!(name.to_ascii_lowercase().as_str(),
        "node_modules" | ".git" | "__pycache__" | ".venv" | "venv" | "target" |
        "dist" | "build" | "out" | ".cache" | "cache" | ".pytest_cache" |
        ".mypy_cache" | ".ruff_cache" | ".tox" | ".next" | ".turbo" | ".pnpm-store")
}

fn is_link(metadata: &fs::Metadata) -> bool {
    if metadata.file_type().is_symlink() { return true; }
    // On Windows, directory junctions and other reparse points must not be traversed either.
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 { return true; }
    }
    false
}

fn display_name(path: &Path) -> String {
    path.file_name().unwrap_or(path.as_os_str()).to_string_lossy()
        .chars().map(|c| if c.is_control() { '�' } else { c }).collect()
}

struct PreviewBudget { entries: usize, scanned: usize, omitted: bool }
struct TreeEntry { name: String, directory: bool, children: Vec<TreeEntry> }

fn read_children(directory: &Path, depth: usize, budget: &mut PreviewBudget) -> Vec<TreeEntry> {
    if depth > MAX_DEPTH || budget.entries == 0 || budget.scanned == 0 {
        budget.omitted = true;
        return Vec::new();
    }
    let Ok(metadata) = fs::symlink_metadata(directory) else {
        budget.omitted = true;
        return Vec::new();
    };
    if is_link(&metadata) || !metadata.is_dir() {
        budget.omitted = true;
        return Vec::new();
    }
    let Ok(iter) = fs::read_dir(directory) else {
        budget.omitted = true;
        return Vec::new();
    };
    let mut candidates: Vec<(PathBuf, String, bool)> = Vec::new();
    // Never collect an unbounded directory before sorting. Limit inspection as
    // well as rendering, including ignored entries and filesystem errors.
    for entry in iter {
        if budget.scanned == 0 { budget.omitted = true; break; }
        budget.scanned -= 1;
        let Ok(entry) = entry else { budget.omitted = true; continue; };
        let path = entry.path();
        let name = display_name(&path);
        if ignored_name(&name) { budget.omitted = true; continue; }
        let Ok(metadata) = fs::symlink_metadata(&path) else { budget.omitted = true; continue; };
        // The selected SKILL.md has already been validated as a readable file.
        // Show its name even if installed as a file link; never traverse it.
        if depth == 1 && name == "SKILL.md" {
            candidates.push((path, name, false));
            continue;
        }
        if is_link(&metadata) || !(metadata.is_dir() || metadata.is_file()) {
            budget.omitted = true;
            continue;
        }
        candidates.push((path, name, metadata.is_dir()));
    }
    // Keep the known manifest visible even if directory enumeration was capped
    // before it appeared in the filesystem's iteration order.
    if depth == 1 && !candidates.iter().any(|(_, name, _)| name == "SKILL.md") {
        let manifest = directory.join("SKILL.md");
        // The manifest is validated once by folder_tree before enumeration.
        candidates.push((manifest, "SKILL.md".into(), false));
    }
    candidates.sort_by(|a, b| {
        // Keep the manifest first, then directories, then files.
        let rank = |name: &str, directory: bool| if name == "SKILL.md" { 0 } else if directory { 1 } else { 2 };
        rank(&a.1, a.2).cmp(&rank(&b.1, b.2))
            .then_with(|| a.1.to_lowercase().cmp(&b.1.to_lowercase())).then_with(|| a.1.cmp(&b.1))
    });
    let mut nodes = Vec::new();
    for (path, name, directory) in candidates {
        if budget.entries == 0 { budget.omitted = true; break; }
        budget.entries -= 1;
        let children = if directory { read_children(&path, depth + 1, budget) } else { Vec::new() };
        nodes.push(TreeEntry { name, directory, children });
    }
    nodes
}

fn render_children(entries: &[TreeEntry], prefix: &str, output: &mut String) {
    for (index, entry) in entries.iter().enumerate() {
        let last = index + 1 == entries.len();
        output.push_str(prefix);
        output.push_str(if last { "└── " } else { "├── " });
        output.push_str(&entry.name);
        if entry.directory { output.push('/'); }
        output.push('\n');
        if !entry.children.is_empty() {
            let child_prefix = format!("{prefix}{}", if last { "    " } else { "│   " });
            render_children(&entry.children, &child_prefix, output);
        }
    }
}

pub(crate) fn folder_tree(path: &Path) -> Result<String, String> {
    let manifest = if path.is_dir() { path.join("SKILL.md") } else { path.to_path_buf() };
    if manifest.file_name().and_then(|name| name.to_str()) != Some("SKILL.md") {
        return Err("Only skill directories containing SKILL.md can be previewed".into());
    }
    let root = manifest.parent().filter(|dir| !dir.as_os_str().is_empty()).ok_or("Skill folder unavailable")?;
    // Skills can be installed as symlinks or Windows junctions. Resolve only
    // the explicitly selected root; recursive enumeration still skips links.
    // Keep the original installation name in the rendered tree.
    let resolved_root = fs::canonicalize(root).map_err(|error| format!("Cannot inspect skill folder: {error}"))?;
    let root_meta = fs::symlink_metadata(&resolved_root).map_err(|error| format!("Cannot inspect skill folder: {error}"))?;
    let manifest_meta = fs::metadata(resolved_root.join("SKILL.md")).map_err(|error| format!("Cannot inspect SKILL.md: {error}"))?;
    if !root_meta.is_dir() || is_link(&root_meta) || !manifest_meta.is_file() {
        return Err("Skill folder or manifest unavailable".into());
    }
    let mut budget = PreviewBudget { entries: MAX_ENTRIES, scanned: MAX_SCANNED, omitted: false };
    let entries = read_children(&resolved_root, 1, &mut budget);
    let mut output = format!("{}/\n", display_name(root));
    render_children(&entries, "", &mut output);
    if budget.omitted { output.push_str("… Some entries omitted (size, depth, ignored folders, links or access limits).\n"); }
    Ok(output.trim_end().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn parses_folded_and_literal_frontmatter() {
        assert_eq!(parse_frontmatter("---\r\nname: demo\r\ndescription: >-\r\n  first line\r\n  second line\r\n---\r\nbody"), ("demo".into(), "first line second line".into()));
        assert_eq!(parse_frontmatter("---\nname: demo\ndescription: |-\n  first line\n  ---\n  second line\n---\n"), ("demo".into(), "first line\n---\nsecond line".into()));
        assert_eq!(parse_frontmatter("---\nname: demo\ndescription: >\n  one\n  two\n---\n").1, "one two\n");
    }
    #[test]
    fn handles_quoted_and_invalid_frontmatter_without_reading_body() {
        assert_eq!(parse_frontmatter("\u{feff}---\nname: 'a: b'\ndescription: \"contains # and :\"\n---\nname: not metadata"), ("a: b".into(), "contains # and :".into()));
        assert_eq!(parse_frontmatter("---\nname: demo\n---\ndescription: not metadata"), ("demo".into(), String::new()));
        assert_eq!(parse_frontmatter("---\nname: [\n---\n"), (String::new(), String::new()));
        assert_eq!(parse_frontmatter("---\nname: missing-end\n"), (String::new(), String::new()));
        assert_eq!(parse_frontmatter("not yaml\nname: x"), (String::new(), String::new()));
    }
    fn fixture() -> PathBuf {
        let unique = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let root = std::env::temp_dir().join(format!("mf-skill-tree-{}-{unique}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("SKILL.md"), "---\nname: demo\n---\n").unwrap();
        root
    }
    #[test]
    fn shows_hierarchy_without_large_folders_or_excessive_depth() {
        let root = fixture();
        fs::create_dir_all(root.join("scripts/level2/level3/level4")).unwrap();
        fs::create_dir_all(root.join("node_modules/huge")).unwrap();
        fs::write(root.join("scripts/run.py"), "").unwrap();
        fs::write(root.join("node_modules/huge/secret"), "").unwrap();
        let tree = folder_tree(&root.join("SKILL.md")).unwrap();
        assert!(tree.contains("├── SKILL.md"));
        assert!(tree.contains("scripts/"));
        assert!(tree.contains("run.py"));
        assert!(tree.contains("level3/"));
        assert!(!tree.contains("level4"));
        assert!(!tree.contains("node_modules"));
        assert!(!tree.contains("secret"));
        assert!(tree.contains("Some entries omitted"));
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn caps_large_directory_and_rejects_non_skill_paths() {
        let root = fixture();
        for index in 0..300 { fs::write(root.join(format!("file{index:03}.txt")), "").unwrap(); }
        let tree = folder_tree(&root).unwrap();
        assert!(tree.lines().count() <= MAX_ENTRIES + 2);
        assert!(tree.contains("SKILL.md"));
        assert!(tree.contains("Some entries omitted"));
        assert!(folder_tree(&root.join("file000.txt")).is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn displays_manifest_only_skill() {
        let root = fixture();
        let expected = format!("{}/\n└── SKILL.md", display_name(&root));
        assert_eq!(folder_tree(&root.join("SKILL.md")).unwrap(), expected);
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn resolves_selected_link_but_not_nested_links() {
        let root = fixture();
        let alias = root.with_extension("linked");
        std::os::unix::fs::symlink(&root, &alias).unwrap();
        assert_eq!(folder_tree(&alias.join("SKILL.md")).unwrap(), format!("{}/\n└── SKILL.md", display_name(&alias)));
        fs::create_dir(root.join("scripts")).unwrap();
        std::os::unix::fs::symlink(&root, root.join("scripts/cycle")).unwrap();
        let tree = folder_tree(&alias).unwrap();
        assert!(tree.contains("scripts/"));
        assert!(!tree.contains("cycle"));
        fs::remove_file(alias).unwrap();
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn lists_linked_manifest_without_traversing_target_folder() {
        let root = fixture();
        let target = fixture();
        fs::write(target.join("unrelated.txt"), "").unwrap();
        fs::remove_file(root.join("SKILL.md")).unwrap();
        std::os::unix::fs::symlink(target.join("SKILL.md"), root.join("SKILL.md")).unwrap();
        assert_eq!(folder_tree(&root).unwrap(), format!("{}/\n└── SKILL.md", display_name(&root)));
        fs::remove_dir_all(root).unwrap();
        fs::remove_dir_all(target).unwrap();
    }
    #[cfg(windows)]
    #[test]
    fn resolves_selected_windows_junction() {
        let root = fixture();
        let alias = root.with_extension("junction");
        let status = std::process::Command::new("cmd.exe")
            .args(["/C", "mklink", "/J"])
            .arg(&alias).arg(&root).status().unwrap();
        assert!(status.success(), "could not create test junction");
        assert_eq!(folder_tree(&alias.join("SKILL.md")).unwrap(), format!("{}/\n└── SKILL.md", display_name(&alias)));
        fs::remove_dir(alias).unwrap();
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn does_not_follow_symlink_cycles() {
        let root = fixture();
        std::os::unix::fs::symlink(&root, root.join("cycle")).unwrap();
        let tree = folder_tree(&root).unwrap();
        assert!(!tree.contains("cycle"));
        assert!(tree.contains("Some entries omitted"));
        fs::remove_dir_all(root).unwrap();
    }
}
