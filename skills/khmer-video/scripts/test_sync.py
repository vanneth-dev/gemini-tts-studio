"""macOS integration check for the bundled renderer. Run with python3 scripts/test_sync.py."""
from contextlib import chdir
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import numpy as np

from shots import commands



class SyncTest(unittest.TestCase):
    def test_story_cut_keeps_absolute_frame(self):
        with tempfile.TemporaryDirectory() as folder, chdir(folder):
            Path("assets").mkdir()
            Path("assets/world.scn").touch()
            shot = {"file": "assets/world.scn", "camera": "close"}
            scene = {"startSec": 0.34, "endSec": 1, "shot": shot}
            command, = commands({"scenes": [scene]}, "camera")
            self.assertEqual(command[-3:], ["close", "19", "11"])

    def test_live_words_and_pause(self):
        scripts = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "assets/audio").mkdir(parents=True)
            (root / "assets/cues").write_text("0|One~First|one\n0.5|Two~Second|two\n")
            output = root / "output"
            output.mkdir()
            cover = output / "thumbnail.png"
            cover.write_bytes(b"custom cover")
            captions = output / "captions.srt"
            captions.write_text("previous captions")
            audio = "assets/audio/voice.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                            "sine=frequency=440:duration=1:sample_rate=48000",
                            "-af", "volume='between(t,0.1,0.4)+between(t,0.6,0.9)':eval=frame",
                            audio], cwd=root, check=True)
            render = [sys.executable, scripts / "render.py"]
            (root / "assets/audio/bgm.wav").write_bytes(b"unused track")
            subprocess.run(render + ["--draft", "--no-sfx", "--no-bgm"], cwd=root, check=True)
            draft = subprocess.check_output(["ffmpeg", "-v", "error", "-i", "output/draft.mp4",
                                             "-t", "0.06", "-f", "s16le", "-"], cwd=root)
            self.assertLess(np.max(np.abs(np.frombuffer(draft, np.int16))), 50)
            (root / "assets/audio/bgm.wav").unlink()
            self.assertEqual(captions.read_text(), "previous captions")
            self.assertTrue((output / "draft.srt").is_file())
            words = [dict(text="one", startSec=0.1, endSec=0.4),
                     dict(text="two", startSec=0.6, endSec=0.9)]
            timeline = dict(fps=30, durationSec=1, totalFrames=30,
                            scenes=[dict(startSec=0, endSec=0.5), dict(startSec=0.5, endSec=1)],
                            animations=[dict(triggerWord=w["text"], startSec=w["startSec"], endSec=w["endSec"],
                                             target=f"scene:{i}/card:1") for i, w in enumerate(words, 1)],
                            captions=[dict(text="one two", startSec=0.1, endSec=0.9, words=words)])
            path = root / "timings.json"
            path.write_text(json.dumps(timeline))
            subprocess.run(render, cwd=root, check=True)
            self.assertEqual(cover.read_bytes(), b"custom cover")
            self.assertIn("00:00:00,100 --> 00:00:00,900\none two", (root / "output/captions.srt").read_text())
            raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", "output/reel.mp4",
                                           "-vf", "crop=914:120:82:1470", "-pix_fmt", "rgb24",
                                           "-f", "rawvideo", "-"], cwd=root)
            pixels = np.frombuffer(raw, np.uint8).reshape(30, 120, 2, 457, 3)
            green = (pixels[..., 1] > 175) & (pixels[..., 0] < 155)
            active = green.sum(axis=(1, 3)) > 100
            self.assertEqual(np.flatnonzero(active[:, 0]).tolist(), list(range(3, 12)))
            self.assertEqual(np.flatnonzero(active[:, 1]).tolist(), list(range(18, 27)))

            cards = subprocess.check_output(["ffmpeg", "-v", "error", "-i", "output/reel.mp4",
                                             "-vf", "crop=100:40:220:660", "-pix_fmt", "rgb24",
                                             "-f", "rawvideo", "-"], cwd=root)
            visible = np.frombuffer(cards, np.uint8).reshape(30, 40, 100, 3)[..., 1].mean(axis=(1, 2)) > 45
            np.testing.assert_array_equal(visible, active.any(axis=1))

            verify = [sys.executable, scripts / "verify_sync.py", "--audio", audio,
                      "--timings", path, "--srt", captions]
            subprocess.run(["ffmpeg", "-v", "error", "-i", "output/reel.mp4", "-c:v", "copy",
                            "-af", "volume=0:enable='gte(t,0.5)'", "muted.mp4"], cwd=root, check=True)
            result = subprocess.run(verify + ["--video", "muted.mp4"], cwd=root, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("(two) missing or masked", result.stderr)

            event = timeline["animations"][1]
            event["startSec"] = 0.55
            path.write_text(json.dumps(timeline))
            result = subprocess.run(verify, cwd=root, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("triggerWord", result.stderr)
            event["startSec"] = 0.6
            path.write_text(json.dumps(timeline))

            captions.write_text("approved captions")
            previous = captions.read_bytes()
            timeline["animations"].pop()
            path.write_text(json.dumps(timeline))
            failed = subprocess.run(render + ["--scene", scripts / "scene.m"], cwd=root, capture_output=True)
            self.assertIn(b"Missing trigger for scene:2/card:1", failed.stderr)
            self.assertNotEqual(failed.returncode, 0)
            self.assertEqual(captions.read_bytes(), previous)

            (root / "assets/cues").write_text("0|Host|one\n0.5|Demo|two\n")
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                            "color=red:size=320x180:rate=30:duration=0.5", "-f", "lavfi", "-i",
                            "color=blue:size=320x180:rate=30:duration=0.5",
                            "-filter_complex", "concat=n=2:v=1:a=0", "assets/cut.mp4"], cwd=root, check=True)
            timeline["animations"] = []
            timeline["scenes"][0]["shot"] = {"file": "assets/cut.mp4"}
            timeline["scenes"][1]["shot"] = {"file": "assets/cut.mp4", "inSec": 0.5, "fit": "contain"}
            path.write_text(json.dumps(timeline))
            subprocess.run(render, cwd=root, check=True)
            frames = subprocess.check_output(["ffmpeg", "-v", "error", "-i", "output/reel.mp4",
                                              "-vf", "scale=54:96", "-pix_fmt", "rgb24",
                                              "-f", "rawvideo", "-"], cwd=root)
            images = np.frombuffer(frames, np.uint8).reshape(30, 96, 54, 3)
            self.assertTrue((images[:15, 2, 2, 0] > 200).all())
            self.assertTrue((images[15:, 48, 27, 2] > 200).all())
            self.assertTrue((images[15:, 2, 2, 2] < 50).all())

            for end, reason in [(0.59, "spans silence"), (0.61, "overlaps"), (0.09, "no frame")]:
                words[0]["endSec"] = end
                path.write_text(json.dumps(timeline))
                result = subprocess.run([sys.executable, scripts / "verify_sync.py", "--audio", audio,
                                         "--timings", path], cwd=root, capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(reason, result.stderr)


if __name__ == "__main__":
    unittest.main()
