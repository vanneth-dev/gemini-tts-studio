package main

import (
	"embed"

	"gemini-tts-studio/internal/server"
)

//go:embed web/*
var webFS embed.FS

func main() {
	server.Run(webFS)
}
