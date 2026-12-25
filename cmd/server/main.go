package main

import (
	"gemini-tts-studio/go/internal/server"
	"gemini-tts-studio/go/web"
)

func main() {
	server.Run(web.FS)
}
