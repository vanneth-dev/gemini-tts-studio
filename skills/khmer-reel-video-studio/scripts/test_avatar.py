import unittest
from unittest.mock import patch

import numpy as np

from avatar import jaw_pose
from lipsync_curve import generate_lipsync


class AvatarTest(unittest.TestCase):
    def test_syllables_and_closure(self):
        t = np.arange(16000) / 16000
        samples = np.sin(2 * np.pi * 440 * t) * np.where(
            (t >= .1) & (t < .32), .1, np.where((t >= .48) & (t < .72), .65, 0))
        for fps in (30, 60):
            with patch("lipsync_curve.decode_mono_16k", return_value=samples):
                frames = generate_lipsync("voice.wav", fps)["frames"]
            self.assertEqual(len(frames), fps)
            self.assertEqual(frames[round(.2*fps)]["toSprite"], "avatar_talk_soft")
            self.assertEqual(frames[round(.4*fps)]["openness"], 0)
            self.assertGreater(frames[round(.6*fps)]["openness"], .9)
            self.assertEqual(frames[round(.6*fps)]["toSprite"], "avatar_talk_mid")
            self.assertEqual(frames[round(.8*fps)]["openness"], 0)

    def test_duplicate_pose_opens_below_teeth(self):
        face = np.full((140, 160, 4), 220, dtype=np.uint8)
        face[70:72, 56:104, :3] = 15
        opened = jaw_pose(face, 80, 70, 48, 1)
        self.assertLess(opened[76, 80, 0], 110)
        np.testing.assert_array_equal(face[:66], opened[:66])
        np.testing.assert_array_equal(face[:, :45], opened[:, :45])


if __name__ == "__main__":
    unittest.main()
