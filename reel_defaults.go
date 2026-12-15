package main

import "strings"

const reelVoice = "Charon"
const reelModel = "gemini-3.8-flash-tts"
const reelStyle = "Native Cambodian male, modern Phnom Penh Khmer, playful older brother explaining code, lively comedic timing, crisp clear speech, quick pace for a 60 second reel, brief pause before the punchline, warm finish. After the funniest line, give one short, soft, natural chuckle in the same voice, then resume clearly. Skip the chuckle for serious material or when there is no joke. Never laugh over words or read stage directions aloud."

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
