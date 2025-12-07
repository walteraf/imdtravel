import http from "k6/http";
import { check, group, sleep } from "k6";

const TARGET = __ENV.TARGET || "http://localhost:8080";
const RPS = parseInt(__ENV.RPS || "10");
const DURATION = __ENV.DURATION || "30s";

export const options = {
  scenarios: {
    constant_rps: {
      executor: "constant-arrival-rate",
      rate: RPS,
      timeUnit: "1s",
      duration: DURATION,
      preAllocatedVUs: 10,
      maxVUs: 50,
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<500", "p(99)<1000"],
    http_req_failed: ["rate<0.05"],
  },
};

export default function () {
  group("buyTicket with FT=OFF", () => {
    const payload = JSON.stringify({
      flight: "UA456",
      day: "2025-12-21",
      user: "user_" + Math.floor(Math.random() * 1000),
      ft: false, // Fault Tolerance disabled
    });

    const params = {
      headers: {
        "Content-Type": "application/json",
      },
    };

    const res = http.post(`${TARGET}/buyTicket`, payload, params);

    check(res, {
      "status is 200": (r) => r.status === 200,
      "success flag is true": (r) => r.json("success") === true,
      "has transaction_id": (r) => r.json("transaction_id") !== null,
      "response time < 500ms": (r) => r.timings.duration < 500,
    });
  });

  sleep(1);
}
