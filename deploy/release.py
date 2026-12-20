import fcntl
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sys
import tarfile
from tempfile import mkdtemp


SITE = Path("/var/www/tpu-frontend")
MAX_BUILD_BYTES = 100 * 1024 * 1024


def extract_build(release):
    remaining = MAX_BUILD_BYTES
    with tarfile.open(fileobj=sys.stdin.buffer, mode="r|gz") as archive:
        for entry in archive:
            relative = PurePosixPath(entry.name)
            if relative.is_absolute() or ".." in relative.parts:
                raise ValueError(f"Invalid archive path: {entry.name}")
            target = release.joinpath(*relative.parts)
            if entry.isdir():
                target.mkdir(parents=True, exist_ok=True)
            elif entry.isfile() and entry.size <= remaining:
                remaining -= entry.size
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(entry) as source, target.open("xb") as destination:
                    shutil.copyfileobj(source, destination)
            else:
                raise ValueError(f"Invalid archive entry: {entry.name}")


def main():
    if os.environ.get("SSH_ORIGINAL_COMMAND") != "deploy":
        sys.exit("Expected the deploy command.")

    os.umask(0o022)
    with (SITE / ".release.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        releases = SITE / "releases"
        release = Path(mkdtemp(prefix="site-", dir=releases))
        pending = SITE / ".pending"
        try:
            extract_build(release)
            revision = (release / "revision.txt").read_text().strip()
            if not (release / "index.html").is_file() or not re.fullmatch(r"[a-f0-9]{40}", revision):
                raise ValueError("Missing or invalid site build")
            release.chmod(0o755)
            pending.unlink(missing_ok=True)
            pending.symlink_to(release.relative_to(SITE))
            pending.replace(SITE / "current")
        except Exception:
            pending.unlink(missing_ok=True)
            shutil.rmtree(release)
            raise

        old = sorted((path for path in releases.glob("site-*") if path != release),
                     key=lambda path: path.stat().st_mtime, reverse=True)
        for path in old[4:]:
            shutil.rmtree(path)
        print(f"Published {revision}")


if __name__ == "__main__":
    main()
