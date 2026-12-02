import unittest

from check_docs import relative_links


class RelativeLinksTest(unittest.TestCase):
    def test_regex_in_inline_code_is_not_a_link(self):
        # Regression: identity.md's component-ID pattern was read as a link.
        text = "each matching `[a-z0-9](?:[a-z0-9-]*[a-z0-9])?`. Max 253."
        self.assertEqual(relative_links(text), [])

    def test_double_backtick_code_span(self):
        self.assertEqual(relative_links("``a `[x](y)` b``"), [])

    def test_fenced_blocks_are_ignored(self):
        for fence in ("```", "~~~"):
            text = f"{fence}json\n[x](missing.md)\n{fence}\n"
            self.assertEqual(relative_links(text), [])

    def test_real_links_are_reported(self):
        text = "See [core](core.md#data-model) and `code` then [s](../../schemas/a.json)."
        self.assertEqual(relative_links(text), ["core.md", "../../schemas/a.json"])

    def test_link_after_code_span_on_same_line(self):
        self.assertEqual(relative_links("`[a-z](b)` see [x](broken.md)"), ["broken.md"])

    def test_external_and_anchor_links_are_skipped(self):
        text = "[a](https://x.y) [b](#top) [c](mailto:a@b.c)"
        self.assertEqual(relative_links(text), [])


if __name__ == "__main__":
    unittest.main()
