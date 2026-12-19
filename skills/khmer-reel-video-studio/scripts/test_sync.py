"""macOS integration check for the bundled renderer. Run with python3 scripts/test_sync.py."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import numpy as np


class SyncTest(unittest.TestCase):
    def test_live_words_and_pause(self):
        scripts = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "assets/audio").mkdir(parents=True)
            (root / "assets/cues").write_text("0|One|one\n0.5|Two|two\n")
            audio = "assets/audio/voice.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                            "sine=frequency=440:duration=1:sample_rate=48000",
                            "-af", "volume='between(t,0.1,0.4)+between(t,0.6,0.9)':eval=frame",
                            audio], cwd=root, check=True)
            words = [dict(text="one", startSec=0.1, endSec=0.4),
                     dict(text="two", startSec=0.6, endSec=0.9)]
            timeline = dict(fps=30, durationSec=1, totalFrames=30,
                            scenes=[dict(startSec=0, endSec=0.5), dict(startSec=0.5, endSec=1)],
                            captions=[dict(text="one two", startSec=0.1, endSec=0.9, words=words)])
            path = root / "timings.json"
            path.write_text(json.dumps(timeline))
            subprocess.run([sys.executable, scripts / "render.py"], cwd=root, check=True)
            self.assertIn("00:00:00,100 --> 00:00:00,900\none two", (root / "output/captions.srt").read_text())
            raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", "output/reel.mp4",
                                           "-vf", "crop=914:120:82:1470", "-pix_fmt", "rgb24",
                                           "-f", "rawvideo", "-"], cwd=root)
            pixels = np.frombuffer(raw, np.uint8).reshape(30, 120, 2, 457, 3)
            green = (pixels[..., 1] > 175) & (pixels[..., 0] < 155)
            active = green.sum(axis=(1, 3)) > 100
            self.assertEqual(np.flatnonzero(active[:, 0]).tolist(), list(range(3, 12)))
            self.assertEqual(np.flatnonzero(active[:, 1]).tolist(), list(range(18, 27)))

            for end, reason in [(0.59, "spans silence"), (0.61, "overlaps"), (0.09, "no frame")]:
                words[0]["endSec"] = end
                path.write_text(json.dumps(timeline))
                result = subprocess.run([sys.executable, scripts / "verify_sync.py", "--audio", audio,
                                         "--timings", path], cwd=root, capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(reason, result.stderr)


if __name__ == "__main__":
    unittest.main()
