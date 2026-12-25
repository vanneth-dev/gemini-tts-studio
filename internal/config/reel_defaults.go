package config

import "strings"

const ReelVoice = "Charon"
const ReelModel = "gemini-3.8-flash-tts"
const ReelStyle = "Read ONLY the exact Khmer script below word-for-word without adding, improvising, or repeating any extra lines. Real native Cambodian speaker from Phnom Penh speaking modern everyday Phnom Penh Khmer directly into a close podcast mic, like a warm, witty older brother/friend chatting across a coffee table—never like a TV newsreader, radio announcer, or AI narrator. STRICTLY 100% native non-tonal Phnom Penh Cambodian Khmer pronunciation, flat-syllable stress, and authentic Cambodian chest resonance. Preserve natural Khmer vowel lengths and sentence endings. Use pitch for expression only, never to assign tones to syllables. Relaxed natural breathing, subtle micro-pauses between thoughts, natural speed shifts (lighter and quicker on casual setup phrases, leaning in slightly slower on key takeaways), and smooth same-voice transitions into English tech terms without breaking Cambodian chest resonance. Keep a genuine friendly smile in the voice and crisp, effortless pronunciation. After the funniest line, give one short, soft, natural chuckle (សើចតិចៗ) in the same voice, then resume clearly. Skip the chuckle for serious material or when there is no joke. Never laugh over words, never over-act, and never read stage directions aloud."

func DefaultVoiceModel(voice, model string) (string, string) {
	if model == "" {
		model = ReelModel
	}
	if voice == "" {
		voice = ReelVoice
	}
	if model == "edge-neural-khmer" || strings.HasPrefix(voice, "km-KH-") {
		model = "edge-neural-khmer"
		if !strings.HasPrefix(voice, "km-KH-") {
			voice = "km-KH-PisethNeural"
		}
	}
	return voice, model
}
