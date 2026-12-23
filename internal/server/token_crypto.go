package server

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// TokenCipher provides AES-256-GCM authenticated encryption for OAuth and API tokens stored in SQLite.
type TokenCipher struct {
	key []byte
}

func newTokenCipher(studioRoot string) *TokenCipher {
	if envKey := strings.TrimSpace(os.Getenv("STUDIO_ENCRYPTION_KEY")); envKey != "" {
		sum := sha256.Sum256([]byte(envKey))
		return &TokenCipher{key: sum[:]}
	}

	keyPath := filepath.Join(studioRoot, "studio", ".secret.key")
	if raw, err := os.ReadFile(keyPath); err == nil && len(bytesTrimSpace(raw)) >= 32 {
		sum := sha256.Sum256(bytesTrimSpace(raw))
		return &TokenCipher{key: sum[:]}
	}

	randomBytes := make([]byte, 32)
	if _, err := io.ReadFull(rand.Reader, randomBytes); err == nil {
		_ = os.MkdirAll(filepath.Dir(keyPath), 0o700)
		encoded := base64.StdEncoding.EncodeToString(randomBytes)
		_ = os.WriteFile(keyPath, []byte(encoded+"\n"), 0o600)
		sum := sha256.Sum256([]byte(encoded))
		return &TokenCipher{key: sum[:]}
	}

	// Deterministic fallback only if rand.Reader fails
	sum := sha256.Sum256([]byte("gemini-tts-studio-local-fallback-key"))
	return &TokenCipher{key: sum[:]}
}

func bytesTrimSpace(b []byte) []byte {
	return []byte(strings.TrimSpace(string(b)))
}

func (c *TokenCipher) EncryptMap(creds map[string]string) (string, error) {
	raw, err := json.Marshal(creds)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(c.key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, raw, nil)
	return "enc:v1:" + base64.StdEncoding.EncodeToString(sealed), nil
}

func (c *TokenCipher) DecryptMap(encoded string) (map[string]string, error) {
	encoded = strings.TrimSpace(encoded)
	if encoded == "" {
		return map[string]string{}, nil
	}
	payload := strings.TrimPrefix(encoded, "enc:v1:")
	data, err := base64.StdEncoding.DecodeString(payload)
	if err != nil {
		return nil, fmt.Errorf("invalid encrypted credentials encoding: %w", err)
	}
	block, err := aes.NewCipher(c.key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	if len(data) < gcm.NonceSize() {
		return nil, fmt.Errorf("ciphertext too short")
	}
	nonce, ciphertext := data[:gcm.NonceSize()], data[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to decrypt credentials: %w", err)
	}
	var out map[string]string
	if err := json.Unmarshal(plain, &out); err != nil {
		return nil, err
	}
	if out == nil {
		out = map[string]string{}
	}
	return out, nil
}

func maskSecret(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	if len(s) <= 8 {
		return "****"
	}
	return s[:4] + "..." + s[len(s)-4:]
}
