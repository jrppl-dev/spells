import json
import unittest
from pathlib import Path

import harness_tokens as tokens


class UsageParsingTest(unittest.TestCase):
    def test_claude_usage_counts_cache_reads_as_context_but_not_as_fresh(self):
        usage = tokens.claude_usage({"usage": {"input_tokens": 2, "cache_creation_input_tokens": 18155, "cache_read_input_tokens": 9074, "output_tokens": 60}})
        self.assertEqual(usage, tokens.Usage(context=27231, fresh=18157, output=60))

    def test_claude_usage_without_usage_block_fails(self):
        with self.assertRaises(tokens.ProbeError):
            tokens.claude_usage({"result": "ok"})

    def test_codex_reads_the_last_call_not_the_thread_total(self):
        def token_count(last, total):
            return json.dumps({"payload": {"type": "token_count", "info": {"last_token_usage": last, "total_token_usage": total}}})
        rollout = "\n".join([
            json.dumps({"payload": {"type": "user_message"}}),
            token_count({"input_tokens": 20712, "cached_input_tokens": 11520, "output_tokens": 5}, {"input_tokens": 20712}),
            json.dumps({"payload": {"type": "token_count", "info": None}}),
            token_count({"input_tokens": 22235, "cached_input_tokens": 20480, "output_tokens": 1203}, {"input_tokens": 42947}),
        ])
        self.assertEqual(tokens.codex_last_call(rollout), tokens.Usage(context=22235, fresh=1755, output=1203))

    def test_codex_rollout_without_token_count_fails(self):
        with self.assertRaises(tokens.ProbeError):
            tokens.codex_last_call(json.dumps({"payload": {"type": "user_message"}}))

    def test_codex_events_skip_non_json_lines(self):
        events = tokens.codex_events("Reading additional input from stdin...\n" + json.dumps({"type": "thread.started", "thread_id": "t"}))
        self.assertEqual(events, [{"type": "thread.started", "thread_id": "t"}])


class HelpersTest(unittest.TestCase):
    def test_slope_is_mean_step(self):
        self.assertEqual(tokens.slope([100, 200, 400]), 150)
        self.assertEqual(tokens.slope([100]), 0)

    def test_context_table_keeps_category_rows_only(self):
        table = "| Category | Tokens | Percentage |\n|---|---|---|\n| Skills | 8.7k | 0.9% |\n| MCP server instructions | 995 | 0.1% |\n| Messages | 2.3k | 0.2% |\n| Free space | 951.1k | 95% |\n"
        self.assertEqual(tokens.parse_context_table(table), [("Skills", "8.7k"), ("MCP server instructions", "995")])

    def test_context_total_is_read_from_the_tokens_line(self):
        self.assertEqual(tokens.parse_context_total("**Model:** m\n**Tokens:** 15.9k / 1m (2%)"), "15.9k")
        self.assertIsNone(tokens.parse_context_total("no total here"))


class RenderTest(unittest.TestCase):
    def test_report_shows_overhead_and_growth(self):
        harness = [tokens.Usage(27000, 18000, 4), tokens.Usage(28000, 1000, 900)]
        native = [tokens.Usage(13000, 5000, 4), tokens.Usage(14000, 1000, 900)]
        meta = {"client": "claude", "model": "haiku", "date": "2026-11-10", "cwd": "new empty directory", "grow": 600}
        report = tokens.render(meta, harness, native, [("Skills", "8.7k")], "15.9k", 150000)
        self.assertIn("| context tokens read | 27,000 | 13,000 | +14,000 (+108%) |", report)
        self.assertIn("| 2 | 28,000 | 14,000 | +14,000 |", report)
        self.assertIn("| Skills | 8.7k |", report)
        self.assertIn("harness +1,000", report)
        self.assertIn("`/context` itemises 15.9k in total; the measured boot read is 27,000", report)


if __name__ == "__main__":
    unittest.main()
