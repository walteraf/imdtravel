package main

import (
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"net/http"
	"os"
	"strconv"
	"time"
)

type FlightResponse struct {
	Flight string  `json:"flight"`
	Day    string  `json:"day"`
	Value  float64 `json:"value"`
}

type SellResponse struct {
	ID string `json:"id"`
}

type BonusRequest struct {
	User  string `json:"user"`
	Bonus int    `json:"bonus"`
}

func getEnv(key string, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intVal, err := strconv.Atoi(value); err == nil {
			return intVal
		}
	}
	return defaultValue
}

func getEnvFloat(key string, defaultValue float64) float64 {
	if value := os.Getenv(key); value != "" {
		if floatVal, err := strconv.ParseFloat(value, 64); err == nil {
			return floatVal
		}
	}
	return defaultValue
}

// Simulate latency and failures
func simulateLatency(delayMs int, failRate float64) error {
	if delayMs > 0 {
		time.Sleep(time.Duration(delayMs) * time.Millisecond)
	}
	if failRate > 0 && rand.Float64() < failRate {
		return fmt.Errorf("simulated failure (fail rate: %.2f)", failRate)
	}
	return nil
}

func flightHandler(w http.ResponseWriter, r *http.Request) {
	flight := r.URL.Query().Get("flight")
	day := r.URL.Query().Get("day")

	delayMs := getEnvInt("MOCK_AIRLINES_DELAY_MS", 0)
	failRate := getEnvFloat("MOCK_AIRLINES_FAIL_RATE", 0.0)

	if err := simulateLatency(delayMs, failRate); err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}

	resp := FlightResponse{
		Flight: flight,
		Day:    day,
		Value:  100.0 + rand.Float64()*50, // Random USD value 100-150
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func sellHandler(w http.ResponseWriter, r *http.Request) {
	delayMs := getEnvInt("MOCK_AIRLINES_DELAY_MS", 0)
	failRate := getEnvFloat("MOCK_AIRLINES_FAIL_RATE", 0.0)

	if err := simulateLatency(delayMs, failRate); err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}

	resp := SellResponse{
		ID: fmt.Sprintf("TXN_%d", time.Now().UnixNano()),
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(resp)
}

func convertHandler(w http.ResponseWriter, r *http.Request) {
	delayMs := getEnvInt("MOCK_EXCHANGE_DELAY_MS", 0)
	failRate := getEnvFloat("MOCK_EXCHANGE_FAIL_RATE", 0.0)

	if err := simulateLatency(delayMs, failRate); err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}

	rate := 5.0 + rand.Float64()*0.5 // Random rate 5.0-5.5 BRL/USD
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(rate)
}

func bonusHandler(w http.ResponseWriter, r *http.Request) {
	var req BonusRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	delayMs := getEnvInt("MOCK_FIDELITY_DELAY_MS", 0)
	failRate := getEnvFloat("MOCK_FIDELITY_FAIL_RATE", 0.0)

	if err := simulateLatency(delayMs, failRate); err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}

	resp := map[string]interface{}{
		"user":   req.User,
		"bonus":  req.Bonus,
		"status": "processed",
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func healthHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "healthy"})
}

func main() {
	rand.Seed(time.Now().UnixNano())

	airlinesPort := getEnv("AIRLINES_PORT", ":8081")
	exchangePort := getEnv("EXCHANGE_PORT", ":8082")
	fidelityPort := getEnv("FIDELITY_PORT", ":8083")

	// Airlines Hub
	go func() {
		mux := http.NewServeMux()
		mux.HandleFunc("/flight", flightHandler)
		mux.HandleFunc("/sell", sellHandler)
		mux.HandleFunc("/health", healthHandler)
		log.Printf("Airlines Hub mock starting on port %s", airlinesPort)
		log.Fatal(http.ListenAndServe(airlinesPort, mux))
	}()

	// Exchange Service
	go func() {
		mux := http.NewServeMux()
		mux.HandleFunc("/convert", convertHandler)
		mux.HandleFunc("/health", healthHandler)
		log.Printf("Exchange mock starting on port %s", exchangePort)
		log.Fatal(http.ListenAndServe(exchangePort, mux))
	}()

	// Fidelity Service
	mux := http.NewServeMux()
	mux.HandleFunc("/bonus", bonusHandler)
	mux.HandleFunc("/health", healthHandler)
	log.Printf("Fidelity mock starting on port %s", fidelityPort)
	log.Fatal(http.ListenAndServe(fidelityPort, mux))
}
