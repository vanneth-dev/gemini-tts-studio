package main

import "strings"

const reelVoice = "Charon"
const reelModel = "gemini-3.8-flash-tts"
const reelStyle = "Real native Cambodian male in his late 20s speaking modern everyday Phnom Penh Khmer directly into a close podcast mic, like a warm, witty older brother chatting with a friend across a coffee table—never like a TV newsreader, radio announcer, or AI narrator. Non-tonal authentic Phnom Penh cadence with relaxed natural breathing, subtle micro-pauses between thoughts, natural speed shifts (lighter and quicker on casual setup phrases, leaning in slightly slower on key takeaways), and smooth same-voice transitions into English tech terms without breaking accent or chest resonance. Keep a genuine friendly smile in the voice and crisp, effortless pronunciation. After the funniest line, give one short, soft, natural chuckle in the same voice, then resume clearly. Skip the chuckle for serious material or when there is no joke. Never laugh over words, never over-act, and never read stage directions aloud."

func defaultVoiceModel(voice, model string) (string, string) {
	if model == "" {
		model = reelModel
	}
	if voice == "" {
		voice = reelVoice
	}
	if model == "edge-neural-khmer" || strings.HasPrefix(voice, "km-KH-") {
		model = "edge-neural-khmer"
		if !strings.HasPrefix(voice, "km-KH-") {
			voice = "km-KH-PisethNeural"
		}
	}
	return voice, model
}
