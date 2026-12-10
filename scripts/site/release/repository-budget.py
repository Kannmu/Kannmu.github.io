#!/usr/bin/env python3
"""Check the Git tree and optional built Pages output using file metadata only."""

import argparse
import os
from pathlib import Path, PurePosixPath
import subprocess
import tarfile


REPO = Path(__file__).resolve().parents[3]
MIB = 1024**2
# GitHub Pages publishes sites up to 1 GB. Cloudflare Pages caps static files at 25 MiB.
PAGES_MAX_BYTES = 1_000_000_000
CLOUDFLARE_MAX_FILE_BYTES = 25 * MIB
CLOUDFLARE_FREE_MAX_FILES = 20_000
GIT_MAX_FILE_BYTES = 100 * MIB
LOCAL_DIRS = {
    ".cloudflare", ".wrangler", ".tooling", "node_modules", "__pycache__",
    ".pytest_cache", ".jekyll-cache", "_xiaohongshu",
}
PORTFOLIO_DEV = {
    'portfolio/index.html', 'portfolio/package.json', 'portfolio/package-lock.json',
    'portfolio/vite.config.js',
}
DEPLOY_EXCLUDES = {
    "Gemfile", "Gemfile.lock", "Rakefile", "Gruntfile.js", "package.json", "package-lock.json",
    *(PORTFOLIO_DEV - {'portfolio/index.html'}),  # May be the lowercase /Portfolio/ entry on Windows.
}
DEPLOY_EXCLUDED_ROOTS = {"_doc", "_preview", "_scripts", "_site", "functions", "less"}


def format_size(size):
    return f"{size:,} B / {size / 1024:,.1f} KiB / {size / MIB:,.2f} MiB"


def git_inventory(ref):
    data = subprocess.check_output(
        ["git", "ls-tree", "-rlz", "--full-tree", ref], cwd=REPO,
    )
    files, blobs = {}, {}
    for entry in data.split(b"\0"):
        if not entry:
            continue
        metadata, path = entry.split(b"\t", 1)
        _, kind, oid, size = metadata.split()
        if kind == b"blob":
            files[os.fsdecode(path)] = int(size)
            blobs[oid] = int(size)
    return files, blobs


def site_inventory(directory, artifact):
    if directory:
        if not directory.is_dir():
            raise ValueError(f"Site directory not found: {directory}")
        return {
            path.relative_to(directory).as_posix(): path.stat().st_size
            for path in directory.rglob("*") if path.is_file()
        }
    with tarfile.open(artifact) as archive:
        return {
            PurePosixPath(member.name).as_posix(): member.size
            for member in archive if member.isfile()
        }


def summarize(label, files, top):
    print(f"{label}: {len(files):,} files, {format_size(sum(files.values()))}")
    for path in sorted(files, key=lambda path: (-files[path], path))[:top]:
        print(f"  {format_size(files[path])}  {path}")


def deploy_leak(path):
    parts = PurePosixPath(path).parts
    return (path in DEPLOY_EXCLUDES or parts[0] in DEPLOY_EXCLUDED_ROOTS
            or (len(parts) == 3 and parts[0] in {"tools", "games", "gyms"} and parts[-1] == "README.md")
            or parts[:2] == ("portfolio", "src") or bool(LOCAL_DIRS.intersection(parts[:-1])))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", default="HEAD", help="Git tree to inspect (default: HEAD)")
    site = parser.add_mutually_exclusive_group()
    site.add_argument("--site", type=Path, help="built site directory")
    site.add_argument("--pages-tar", type=Path, help="artifact.tar from a GitHub Pages build")
    parser.add_argument("--top", type=int, default=5, help="number of largest files to list")
    parser.add_argument("--report-only", action="store_true", help="report size and path violations without failing")
    args = parser.parse_args()
    if args.top < 0:
        parser.error("--top must be nonnegative")
    if args.ref.startswith("-"):
        parser.error("--ref must be a Git tree name or object ID")

    issues = []
    try:
        files, blobs = git_inventory(args.ref)
        summarize(f"Git {args.ref}", files, args.top)
        print(f"Unique Git blobs: {len(blobs):,}, {format_size(sum(blobs.values()))}")
        for path, size in sorted(files.items()):
            if size > GIT_MAX_FILE_BYTES:
                issues.append(f"GitHub Git file exceeds 100 MiB: {path} ({format_size(size)})")
            if (path.startswith(("local/", "tool-workspace/"))
                    or LOCAL_DIRS.intersection(path.split("/")[:-1])
                    or path.startswith('public/portfolio/src/')
                    or path.removeprefix('docs/') in PORTFOLIO_DEV
                    or path.startswith("docs/_preview/out/")
                    or (path.startswith("public/img/Tch/GenPlant/") and path.endswith(".png"))):
                issues.append(f"Local-only file is tracked: {path}")

        if args.site or args.pages_tar:
            deployed = site_inventory(args.site, args.pages_tar)
            summarize("Pages output", deployed, args.top)
            if "index.html" not in deployed:
                issues.append("Pages output has no root index.html")
            if len(deployed) > CLOUDFLARE_FREE_MAX_FILES:
                issues.append("Pages output exceeds the Cloudflare Free 20,000-file limit")
            if sum(deployed.values()) > PAGES_MAX_BYTES:
                issues.append("Pages output exceeds the GitHub Pages 1 GB limit")
            for path, size in sorted(deployed.items()):
                if size > CLOUDFLARE_MAX_FILE_BYTES:
                    issues.append(f"Cloudflare Pages file exceeds 25 MiB: {path} ({format_size(size)})")
                if deploy_leak(path):
                    issues.append(f"Development output is published: {path} ({format_size(size)})")
    except (OSError, subprocess.CalledProcessError, tarfile.TarError, ValueError) as exc:
        parser.exit(2, f"Repository budget check failed: {exc}\n")
    if issues:
        print("\n".join(issues))
    return int(bool(issues) and not args.report_only)


if __name__ == "__main__":
    raise SystemExit(main())
