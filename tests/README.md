# Performance & Availability Tests

This folder contains k6 load testing scripts and mock servers for testing the IMDTravel `/buyTicket` endpoint with and without fault tolerance.

## Structure

- **k6/** — k6 load test scripts
  - `buyTicket_ft_on.js` — FT enabled (retries, fallbacks, pending bonus queue)
  - `buyTicket_ft_off.js` — FT disabled (fail-fast)
  - `buyTicket_stress.js` — Stress/spike test
  - `0*.js`, `login_and_list.js` — Example k6 scripts

- **mocks/api/** — Mock servers simulating dependent services
  - `main.go` — Go mock server (airlines, exchange, fidelity)
  - `go.mod` — Go module definition

- **reports/** — Test execution results and analysis
  - `perf_report.md` — Performance analysis report
  - `*.json` — k6 summary exports (generated during test runs)

## Quick Start

### 1. Start the Mock Server
```bash
cd tests/mocks/api
go run main.go
```
Default ports: `:8081` (airlines), `:8082` (exchange), `:8083` (fidelity)

### 2. Start IMDTravel Service
```bash
cd imdtravel
go run main.go
```
Default port: `:8080`

### 3. Run a k6 Test
```bash
# With Fault Tolerance enabled
k6 run tests/k6/buyTicket_ft_on.js

# Without Fault Tolerance
k6 run tests/k6/buyTicket_ft_off.js

# With custom RPS and duration
k6 run -e TARGET=http://localhost:8080 -e RPS=50 -e DURATION=60s tests/k6/buyTicket_ft_on.js

# Export summary to JSON
k6 run -e TARGET=http://localhost:8080 -e RPS=50 -e DURATION=60s \
  --summary-export=tests/reports/summary_ft_on_50rps.json tests/k6/buyTicket_ft_on.js
```

## Notes

- Legacy nested `tests/code` files and macOS artifacts were removed on 2025-12-05.
- All k6 scripts use environment variables for parameterization (`TARGET`, `RPS`, `DURATION`, `FT`).
- Mock server accepts delay and fail-rate injection via env vars (`MOCK_*_DELAY_MS`, `MOCK_*_FAIL_RATE`).
