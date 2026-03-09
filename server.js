const http = require("http");
const https = require("https");

const SUPABASE_URL = "https://tegdcvbfpymmlidvuian.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRlZ2RjdmJmcHltbWxpZHZ1aWFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI0OTY0NDYsImV4cCI6MjA4ODA3MjQ0Nn0.pbEaTGdWOp2o43bn8pPcyuq9oEwmaE1Jot1rO3mhi9M";
const TABLE = "telemetry";

const server = http.createServer((req, res) => {

  // Health check
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200);
    res.end("eve mobility middleware running");
    return;
  }

  // Only accept POST /telemetry
  if (req.method !== "POST" || req.url !== "/telemetry") {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  let body = "";
  req.on("data", chunk => body += chunk);
  req.on("end", () => {
    console.log("Received:", body);

    // Parse key=value format from SIM800L
    // Example: scooter_id=abc&battery=80&charging=false&speed=12.5&...
    const params = new URLSearchParams(body);
    const payload = {};

    const fields = [
      "scooter_id", "battery", "charging", "speed",
      "range", "temp", "latitude", "longitude",
      "address", "alarm", "starter", "status"
    ];

    fields.forEach(field => {
      if (params.has(field)) {
        const val = params.get(field);
        // Convert types
        if (["battery"].includes(field)) {
          payload[field] = parseInt(val);
        } else if (["speed", "range", "temp", "latitude", "longitude"].includes(field)) {
          payload[field] = parseFloat(val);
        } else if (["charging", "alarm", "starter"].includes(field)) {
          payload[field] = val === "true" || val === "1";
        } else {
          payload[field] = val;
        }
      }
    });

    // Add timestamp
    payload["recorded_at"] = new Date().toISOString();

    console.log("Forwarding to Supabase:", JSON.stringify(payload));

    // Forward to Supabase via HTTPS
    const postData = JSON.stringify(payload);
    const options = {
      hostname: "tegdcvbfpymmlidvuian.supabase.co",
      path: `/rest/v1/${TABLE}`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_KEY,
        "Authorization": `Bearer ${SUPABASE_KEY}`,
        "Prefer": "return=minimal",
        "Content-Length": Buffer.byteLength(postData)
      }
    };

    const supaReq = https.request(options, supaRes => {
      let data = "";
      supaRes.on("data", chunk => data += chunk);
      supaRes.on("end", () => {
        console.log("Supabase response:", supaRes.statusCode, data);
        if (supaRes.statusCode === 201 || supaRes.statusCode === 200) {
          res.writeHead(200);
          res.end("OK");
        } else {
          res.writeHead(500);
          res.end("Supabase error: " + data);
        }
      });
    });

    supaReq.on("error", err => {
      console.error("Supabase request error:", err);
      res.writeHead(500);
      res.end("Error: " + err.message);
    });

    supaReq.write(postData);
    supaReq.end();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`eve mobility middleware listening on port ${PORT}`);
});
