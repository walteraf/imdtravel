import http from "k6/http";
import { check, group, sleep } from "k6";

const TARGET = __ENV.TARGET || "http://localhost:8080";

export const options = {
  scenarios: {
    spike_test: {
      executor: "ramping-arrival-rate",
      startRate: 0,
      stages: [
        { duration: "10s", target: 50 },  // Ramp up to 50 RPS
        { duration: "30s", target: 100 }, // Spike to 100 RPS
        { duration: "10s", target: 0 },   // Ramp down
      ],
      preAllocatedVUs: 50,
      maxVUs: 200,
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<1000", "p(99)<2000"],
    http_req_failed: ["rate<0.10"],
  },
};

export default function () {
  group("buyTicket stress test", () => {
    const payload = JSON.stringify({
      flight: "UA789",
      day: "2025-12-22",
      user: "stress_user_" + Math.floor(Math.random() * 10000),
      ft: true, // Test with FT enabled under high load
    });

    const params = {
      headers: {
        "Content-Type": "application/json",
      },
    };

    const res = http.post(`${TARGET}/buyTicket`, payload, params);

    check(res, {
      "status is 200 or 503": (r) => r.status === 200 || r.status === 503,
      "response time < 2000ms": (r) => r.timings.duration < 2000,
    });
  });

  sleep(0.5);
}
