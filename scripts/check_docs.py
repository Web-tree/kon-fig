"""Check the documentation navigation, relative Markdown links and JSON syntax."""
import json
import re
import sys
from pathlib import Path

FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,}).*?^ {0,3}\1[`~]*[ \t]*$", re.S | re.M)
INLINE_CODE = re.compile(r"(?<!`)(`+)(?!`).+?(?<!`)\1(?!`)", re.S)
LINK = re.compile(r"\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")


def relative_links(markdown):
    """Return link targets outside code that point at repository files."""
    text = INLINE_CODE.sub("", FENCE.sub("", markdown))
    targets = []
    for link in LINK.findall(text):
        if "://" in link or link.startswith(("#", "mailto:")):
            continue
        target = link.split("#", 1)[0]
        if target:
            targets.append(target)
    return targets


def visible_files(root, pattern):
    """Files under root, skipping hidden directories such as .git and .orca."""
    return [
        p for p in root.rglob(pattern)
        if not any(part.startswith(".") for part in p.relative_to(root).parts)
    ]


def main(root):
    docs = root / "docs"
    nav = json.loads((docs / "navigation.json").read_text())
    pages = [p for section in nav for p in section["pages"]]
    assert len(pages) == len(set(pages)), "Duplicate navigation entry"
    actual = {str(p.relative_to(docs)) for p in docs.rglob("*.md") if p != docs / "README.md"}
    assert set(pages) == actual, f"Navigation mismatch: {set(pages) ^ actual}"
    for page in pages:
        front = (docs / page).read_text().split("---", 2)
        assert front[0] == "" and "title:" in front[1], f"{page}: missing title frontmatter"
        assert "description:" in front[1], f"{page}: missing description frontmatter"
    for path in visible_files(root, "*.json"):
        json.loads(path.read_text())
    missing = [
        f"{path.relative_to(root)}: missing {target}"
        for path in visible_files(root, "*.md")
        for target in relative_links(path.read_text())
        if not (path.parent / target).exists()
    ]
    assert not missing, "Broken relative links:\n" + "\n".join(missing)
    print("Documentation navigation, relative links and JSON syntax OK")


if __name__ == "__main__":
    try:
        main(Path(__file__).resolve().parents[1])
    except AssertionError as error:
        sys.exit(f"check_docs: {error}")
