package captionfmt

import (
	"strings"
	"testing"
)

const sampleKhmerCaption = `គេងគ្រប់ ៨-៩ ម៉ោងរាល់យប់ តែភ្ញាក់ឡើងនៅតែធ្ងន់ខ្លួន ស្ពឹកខួរក្បាល និងអស់កម្លាំងមែនទេ? តាមពិត ការគេង និងការសម្រាក មិនមែនជារឿងតែមួយនោះទេ។
ក្នុងវីដេអូនេះ យើងនឹងបកស្រាយពីមូលហេតុវិទ្យាសាស្ត្រដែលបូមយកថាមពលខួរក្បាលរបស់អ្នកជារៀងរាល់ថ្ងៃ រួមទាំង ៤ ជំហានងាយៗដើម្បីស្ដារថាមពលពិតប្រាកដត្រឡប់មកវិញ។

ជំពូកក្នុងវីដេអូ (Chapters):
00:00 សេចក្ដីផ្ដើម — ហេតុអ្វីអ្នកតែងតែអស់កម្លាំង?
00:58 ជំពូកទី ១: ការគេង ទល់នឹង ការសម្រាក
02:14 ជំពូកទី ២: ការងារមិនទាន់រួច ដែលបូមថាមពលស្ងាត់ៗ (Zeigarnik Effect)
03:30 ជំពូកទី ៣: ការអូសទូរស័ព្ទ និងដូប៉ាមីនដែលបានដោយងាយ
04:52 ជំពូកទី ៤: នាឡិកាជីវសាស្ត្រ និងអ័រម៉ូនក័រទីសុលច្រាសទិស
06:14 ជំពូកទី ៥: ៤ ជំហាន ដើម្បីស្ដារថាមពលឡើងវិញ
07:48 សេចក្ដីសន្និដ្ឋាន — ការសម្រាកពិតប្រាកដ

#Khmer #SelfImprovement #Psychology #Productivity #RealRest`

const expectedCleanKhmerCaption = `គេងគ្រប់ ៨-៩ ម៉ោងរាល់យប់ តែភ្ញាក់ឡើងនៅតែធ្ងន់ខ្លួន ស្ពឹកខួរក្បាល និងអស់កម្លាំងមែនទេ? តាមពិត ការគេង និងការសម្រាក មិនមែនជារឿងតែមួយនោះទេ។
ក្នុងវីដេអូនេះ យើងនឹងបកស្រាយពីមូលហេតុវិទ្យាសាស្ត្រដែលបូមយកថាមពលខួរក្បាលរបស់អ្នកជារៀងរាល់ថ្ងៃ រួមទាំង ៤ ជំហានងាយៗដើម្បីស្ដារថាមពលពិតប្រាកដត្រឡប់មកវិញ។

#Khmer #SelfImprovement #Psychology #Productivity #RealRest`

func TestFormatForPlatform_YouTubeKeepsChapters(t *testing.T) {
	got := FormatForPlatform(sampleKhmerCaption, "youtube")
	if got != strings.TrimSpace(sampleKhmerCaption) {
		t.Fatalf("expected YouTube caption to keep chapters verbatim.\ngot:\n%s", got)
	}
}

func TestFormatForPlatform_NonYouTubeStripsChapters(t *testing.T) {
	for _, platform := range []string{"facebook", "tiktok", "instagram", "telegram"} {
		got := FormatForPlatform(sampleKhmerCaption, platform)
		if got != expectedCleanKhmerCaption {
			t.Fatalf("platform %s mismatch.\ngot:\n%s\nwant:\n%s", platform, got, expectedCleanKhmerCaption)
		}
	}
}

func TestStripVideoChapters_Variants(t *testing.T) {
	input := "Short hook line.\n\nចំណុចសំខាន់ៗ:\n- 00:00 Intro\n• [01:15] Part 1\n1:02:30 Final\n\nLive every day at 19:30 ICT!\n#KhmerTech"
	want := "Short hook line.\n\nLive every day at 19:30 ICT!\n#KhmerTech"
	got := StripVideoChapters(input)
	if got != want {
		t.Fatalf("variant mismatch.\ngot:\n%q\nwant:\n%q", got, want)
	}
}

func TestStripVideoChapters_PlainCaptionUnchanged(t *testing.T) {
	input := "ជួបគ្នាម៉ោង 19:30 ល្ងាចនេះ!\n\n#Khmer #Dev"
	got := StripVideoChapters(input)
	if got != input {
		t.Fatalf("plain caption should not be modified.\ngot:\n%q\nwant:\n%q", got, input)
	}
}

func TestFormatForPlatform_FacebookStripsChaptersCTAAndTitle(t *testing.T) {
	title := "គេង ៨ ម៉ោង តែនៅតែហត់? ៥ មូលហេតុលាក់កំបាំង និង ៤ ជំហានស្ដារថាមពលឡើងវិញ"
	input := title + `

គេងគ្រប់ ៨-៩ ម៉ោងរាល់យប់ តែភ្ញាក់ឡើងនៅតែធ្ងន់ខ្លួន ស្ពឹកខួរក្បាល និងអស់កម្លាំងមែនទេ? តាមពិត «ការគេង» និង «ការសម្រាក» មិនមែនជារឿងតែមួយនោះទេ។

ក្នុងវីដេអូនេះ យើងនឹងបកស្រាយពីមូលហេតុវិទ្យាសាស្ត្រទាំង ៥ ដែលកំពុងបូមយកថាមពលខួរក្បាលរបស់អ្នកស្ងាត់ៗជារៀងរាល់ថ្ងៃ រួមទាំង ៤ ជំហានងាយៗដែលអ្នកអាចអនុវត្តបានភ្លាម ដើម្បីស្ដារថាមពលពិតប្រាកដត្រឡប់មកវិញ។

ជំពូកក្នុងវីដេអូ (Chapters):
00:00 សេចក្ដីផ្ដើម — ហេតុអ្វីអ្នកតែងតែអស់កម្លាំង?
00:58 ជំពូកទី ១: ការគេង ទល់នឹង ការសម្រាក
07:48 សេចក្ដីសន្និដ្ឋាន — ការសម្រាកពិតប្រាកដ

តើចំណុចមួយណាដែលត្រូវនឹងអ្នកជាងគេ? ខមិនចែករំលែកខាងក្រោមផង!

#Khmer #SelfImprovement #Psychology #Productivity #RealRest`

	want := `គេងគ្រប់ ៨-៩ ម៉ោងរាល់យប់ តែភ្ញាក់ឡើងនៅតែធ្ងន់ខ្លួន ស្ពឹកខួរក្បាល និងអស់កម្លាំងមែនទេ? តាមពិត «ការគេង» និង «ការសម្រាក» មិនមែនជារឿងតែមួយនោះទេ។

ក្នុងវីដេអូនេះ យើងនឹងបកស្រាយពីមូលហេតុវិទ្យាសាស្ត្រទាំង ៥ ដែលកំពុងបូមយកថាមពលខួរក្បាលរបស់អ្នកស្ងាត់ៗជារៀងរាល់ថ្ងៃ រួមទាំង ៤ ជំហានងាយៗដែលអ្នកអាចអនុវត្តបានភ្លាម ដើម្បីស្ដារថាមពលពិតប្រាកដត្រឡប់មកវិញ។

#Khmer #SelfImprovement #Psychology #Productivity #RealRest`

	got := StripLeadingTitle(FormatForPlatform(input, "facebook"), title)
	if got != want {
		t.Fatalf("facebook clean caption mismatch.\ngot:\n%s\nwant:\n%s", got, want)
	}

	gotYT := FormatForPlatform(input, "youtube")
	if !strings.Contains(gotYT, "00:00") || !strings.Contains(gotYT, "ខមិនចែករំលែកខាងក្រោមផង") {
		t.Fatalf("youtube caption should keep chapters and CTA.\ngot:\n%s", gotYT)
	}
}
