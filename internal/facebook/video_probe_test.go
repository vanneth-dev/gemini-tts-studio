package facebook

import "testing"

func TestShouldPublishAsPageVideo(t *testing.T) {
	cases := []struct {
		name string
		meta VideoMeta
		want bool
	}{
		{
			name: "short vertical reel",
			meta: VideoMeta{Width: 1080, Height: 1920, DurationSeconds: 45},
			want: false,
		},
		{
			name: "boundary 90s vertical reel",
			meta: VideoMeta{Width: 1080, Height: 1920, DurationSeconds: 90},
			want: false,
		},
		{
			name: "long vertical video over 90s",
			meta: VideoMeta{Width: 1080, Height: 1920, DurationSeconds: 185},
			want: true,
		},
		{
			name: "short 16:9 landscape video",
			meta: VideoMeta{Width: 1920, Height: 1080, DurationSeconds: 40},
			want: true,
		},
		{
			name: "long 16:9 landscape video",
			meta: VideoMeta{Width: 1920, Height: 1080, DurationSeconds: 510},
			want: true,
		},
		{
			name: "short square video stays reel",
			meta: VideoMeta{Width: 1080, Height: 1080, DurationSeconds: 30},
			want: false,
		},
	}

	for _, tc := range cases {
		if got := ShouldPublishAsPageVideo(tc.meta); got != tc.want {
			t.Errorf("%s: got %v, want %v", tc.name, got, tc.want)
		}
	}
}
