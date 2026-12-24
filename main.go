package main

import (
	"embed"

	"gemini-tts-studio/go/internal/server"
)

//go:embed web/*
var webFS embed.FS

func main() {
	server.Run(webFS)
}
